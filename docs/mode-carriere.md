# Mode carrière EuroTwingo : proposition

Version du 1er décembre 2026, à discuter avant développement.

## L'idée

Tu incarnes un jeune pilote qui hérite d'une Twingo 1 fatiguée et part à la conquête de l'Europe, de l'Espagne à la Russie. La carrière enchaîne des **épreuves** en solo contre des pilotes IA qui ont un nom et un caractère. Chaque épreuve est une partie courte sur une **région** de la carte, avec un objectif et une règle spéciale. Les gains servent à **restaurer et améliorer la Twingo** au garage, puis à débloquer la région suivante.

La Twingo 1 reste la star : on la retape au fil de la carrière. Les Twingo 2, 3 et 4 n'arrivent que comme récompenses rares, au même rythme que dans les skins (environ 80 % de Twingo 1).

## Structure : cinq saisons, une par grande région

| Saison | Région | Capitales | Ce qui est nouveau |
|---|---|---|---|
| 1. Permis en poche | France, Benelux | Paris, Bruxelles, Amsterdam, Luxembourg | Les bases : dé, trajets, plein |
| 2. Les Alpes | Suisse, Italie du Nord, Autriche | Berne, Vienne, Rome | Départementales de montagne, météo, usure |
| 3. Grand Nord | Allemagne, Scandinavie, Baltes | Berlin, Copenhague, Oslo, Stockholm, Riga | Longues distances, réserve de carburant |
| 4. Les Balkans | Hongrie, Balkans, Grèce, Turquie | Budapest, Belgrade, Athènes, Istanbul | Péages, contrats publics, rivaux agressifs |
| 5. La grande traversée | Europe entière, jusqu'à Moscou | Toutes | Tour d'Europe final contre les champions |

Chaque saison compte quatre à six épreuves et se termine par une **finale** contre le champion régional.

## Les épreuves

Une épreuve fixe la région jouée, les adversaires, l'objectif et une règle spéciale. Trois étoiles sont à gagner selon le résultat, comme dans un jeu de mobile : elles motivent à rejouer sans bloquer la progression.

Exemples :

- **Livraison express** : boucler trois trajets courts avant la manche 12. Une étoile par tranche de manches d'avance.
- **Sobriété** : finir premier sans jamais être remorqué.
- **Covoiturage du dimanche** : déposer deux passagers avant les rivaux.
- **Panne de réveil** : départ avec 8 L et 40 pièces.
- **Brouillard sur les Alpes** : météo défavorable permanente, il faut gérer l'usure.
- **Tour des capitales** : visiter les capitales de la saison, sur le modèle du mode Tour d'Europe mais en région.

## Les rivaux

Les IA ont déjà des noms (Gégé, Mamie Rallye, Jojo Diesel…). En carrière, chacune reçoit un style de jeu fondé sur les niveaux existants :

- **Mamie Rallye**, prudente : fait le plein tôt et ne prend jamais de risque. Basée sur « normal ».
- **Jojo Diesel**, fonceur : préfère les autoroutes et tombe souvent en panne. Basé sur « facile » avec plus d'audace.
- **Titi Turbo**, stratège : chasse les covoitureurs et choisit ses trajets au plus rentable. Basé sur « expert ».
- **Un champion par saison**, avec une Twingo rare reconnaissable.

Les rivaux se souviennent de toi : une petite ligne d'avant-course rappelle le dernier duel. Les rencontres sur la carte (klaxon, défi Twingo) prennent alors tout leur sens.

## La Twingo et le garage

L'argent gagné en carrière (séparé des pièces de partie) sert à :

- **restaurer** la Twingo 1 : carrosserie, phares grenouille, toile de toit, purement visuel ;
- **améliorer** dans des limites qui gardent l'équilibre :
  - réservoir +3 L par niveau, jusqu'à +9 L ;
  - carrosserie : −10 % d'usure par niveau ;
  - pneus : relance d'un dé par partie ;
  - GPS : affiche la réserve plus tôt.
- **débloquer** des skins.

Le simulateur d'équilibrage servira à calibrer chaque épreuve avec et sans améliorations, pour qu'aucune ne devienne indispensable.

## Ce qui existe déjà et ce qu'il faut ajouter

Déjà en place : moteur de partie, pilotes IA à trois niveaux, mode Tour d'Europe, progression (XP, niveaux, km), skins et succès, simulateur pour calibrer la difficulté.

À développer :

1. **Régions** : limiter une partie à un sous-ensemble de villes et de routes (filtre sur `map_nodes` et `roads`, trajets tirés dans la région).
2. **Épreuves** : une table `career_events` (région, adversaires, objectif, règle spéciale, seuils des étoiles), et un mode de partie `career` qui applique ces paramètres.
3. **Profil de carrière** : table `career_progress` (épreuves réussies, étoiles, argent de carrière, améliorations achetées).
4. **Écrans** : carte des saisons avec épreuves à débloquer, briefing d'avant-course, bilan avec étoiles, garage des améliorations.
5. **Rivaux** : personnalités par-dessus `bot_service` (seuils de plein, goût pour l'autoroute, priorité au covoiturage).

## Découpage proposé

| Étape | Contenu | Taille |
|---|---|---|
| 1 | Régions jouables et mode `career` avec une épreuve codée en dur | Moyenne |
| 2 | Saison 1 complète (5 épreuves), étoiles, écran de carte des saisons | Moyenne |
| 3 | Argent de carrière et garage d'améliorations, calibrage au simulateur | Moyenne |
| 4 | Rivaux à personnalité, briefings et bilans | Petite |
| 5 | Saisons 2 à 5, finales et récompenses rares | Grande, surtout du contenu |

## Questions à trancher

- La carrière est-elle uniquement solo, ou peut-on inviter un ami en coopération contre les IA ?
- Les améliorations de carrière doivent-elles rester **uniquement** en carrière ? Je le recommande, pour garder les parties entre amis équitables.
- Faut-il un fil narratif (dialogues courts entre épreuves), ou seulement des défis ?

## Avancement

**Étape 1 faite (1er décembre 2026)** : la région France et Benelux (12 villes, 66 trajets propres à la carrière) et l'épreuve « Première course », contre Mamie Rallye (normale) et Jojo Diesel (facile), départ à Paris. L'objectif est de 50 PV. Les trois étoiles : gagner, gagner en 16 manches ou moins, gagner sans être remorqué. Décisions retenues : carrière en solo, améliorations réservées à la carrière.

Calibrage au simulateur : 8 à 24 manches, 15 en moyenne. Avec 25 PV, la course ne durait que 6 manches.

Règle propre à la carrière : un trajet ne compte que les villes atteintes après la prise de la carte. Sans elle, on visite vite les 12 villes de la région, et chaque nouveau trajet serait validé aussitôt.

**Étape 2 faite (1er décembre 2026)** : la saison 1 compte 5 épreuves, débloquées dans l'ordre (une étoile suffit pour passer à la suivante). Elles sont présentées sur une carte de la saison : la région, ses routes, les épreuves reliées dans l'ordre, et un panneau de détail avec la règle, le briefing, les rivaux et les trois objectifs.

| N° | Épreuve | Départ | Règle | Rivaux |
|---|---|---|---|---|
| 1 | Première course | Paris | Course à 50 PV | Mamie Rallye (normale), Jojo Diesel (facile) |
| 2 | Panne de réveil | Bordeaux | Départ avec 8 L et 80 pièces, 45 PV | Jojo Diesel (facile), Lulu Clignotant (normal) |
| 3 | Tour de France | Lyon | Premier à visiter 11 des 12 villes | Mamie Rallye, Riri Rétro (normaux) |
| 4 | Grève des péages | Lille | Péages ×3, 45 PV | Bébert Bouchon (normal), Jojo Diesel (facile) |
| 5 | Finale : le champion du Nord | Amsterdam | 60 PV | Titi Turbo (expert), Mamie Rallye (normale) |

Le seuil de la 2e étoile est réglé sur la médiane des victoires simulées. Les chiffres sont dans [career-calibration.md](career-calibration.md).

Ce que le calibrage a corrigé :

- « Nationales seulement » (autoroutes interdites) était injouable : sans autoroutes, la région se coupe en trois. L'épreuve est remplacée par « Grève des péages ».
- Avec 40 pièces au départ, Panne de réveil bloquait dans 21 % des courses, à cause de la spirale de la dépanneuse à crédit. En carrière, la dépanneuse fait maintenant toujours le plein (−2 PV restent dus), et le départ se fait avec 80 pièces.
- Marseille et Nice ne sont reliées au reste de la région que par des autoroutes. Un joueur fauché y restait bloqué. Désormais, si une destination n'est accessible que par une route à péage, on peut l'emprunter en payant ce qu'on a (règle valable dans tous les modes).
- Le Tour de France dépendait surtout du point de départ : le joueur ne gagnait qu'une course sur 24 en partant de Bordeaux ou de Paris. Il part maintenant de Lyon, et l'objectif passe de 9 à 11 villes.
- En course aux villes, l'IA piochait des trajets inutiles et perdait des tours : corrigé.

**Étape 3 faite (1er décembre 2026)** : argent de carrière et garage d'améliorations, réservés à la carrière.

- **Primes** : chaque course rapporte 15 pièces de carrière, plus 40 pour une victoire et 30 par nouvelle étoile. Rejouer une épreuve déjà étoilée ne rapporte que la participation et la victoire. Cet argent est séparé des pièces de partie.
- **Garage** : quatre améliorations, 920 pièces pour tout acheter.

| Amélioration | Effet par niveau | Niveaux | Prix |
|---|---|---|---|
| Réservoir agrandi | +3 L de capacité | 3 | 60, 100, 150 |
| Carrosserie renforcée | −15 % d'usure | 2 | 80, 140 |
| Moteur économe | −10 % de carburant | 2 | 90, 160 |
| Tirelire de départ | +20 pièces au départ | 2 | 50, 90 |

- **Portée** : les effets ne s'appliquent qu'au joueur et qu'en épreuve de carrière. Les IA et les parties classiques restent à 35 L et à 100 % de consommation et d'usure, ce que les tests vérifient.
- **Calibrage** : le garage complet ajoute environ 12 points de victoire (de 40 % à 52 %). Boucler la saison finance environ 70 % du garage, et les 15 étoiles le complètent. Détails dans [career-calibration.md](career-calibration.md).

**Étape 4 faite (1er décembre 2026)** : rivaux à personnalité, briefing d'avant-course et bilan de course.

- **Personnalités** : chaque rival ajoute ses propres réglages de conduite à son niveau (facile, normal, expert). Ces réglages ne s'appliquent qu'en carrière : dans une partie classique, un bot nommé Mamie Rallye conduit comme un bot normal, ce que les tests vérifient.

| Rival | Style | Ce qui change dans sa conduite |
|---|---|---|
| Mamie Rallye | La prudente | Évite l'autoroute, va faire le plein sous 16 L, répare dès 55 % de durabilité |
| Jojo Diesel | La tête brûlée | Préfère l'autoroute, roule jusqu'à 6 L, ne répare qu'à 15 % |
| Lulu Clignotant | L'indécise | Itinéraires très variables (bruit de 0,35 au lieu de 0,1) |
| Riri Rétro | Le nostalgique | Fuit l'autoroute, apprécie les départementales |
| Bébert Bouchon | Le roi de la nationale | Préfère les nationales, ne répare qu'à 25 % pour garder ses pièces |
| Titi Turbo | Le stratège | Aime l'autoroute, prend deux longs trajets au départ |

- **Briefing** : « Prendre le départ » ouvre une fiche avec la règle, les objectifs, chaque rival (style, caractère, réplique d'avant-course) et l'historique des duels contre lui. « C'est parti ! » lance la course.
- **Mémoire des duels** : la table `career_rivals` compte, par rival, les courses où le joueur a fini devant lui ou derrière lui, et garde le résultat du dernier duel.
- **Bilan** : place obtenue, étoiles, manches, trajets bouclés, remorquages, durabilité, réaction de chaque rival (réplique de victoire ou de défaite, score des duels), argent gagné, nouvelle épreuve débloquée, saison bouclée.
- **Calibrage** : en comparant les mêmes tirages avec des rivaux standards et avec leurs personnalités, la première version déplaçait la difficulté (Grève des péages trop dure, car Bébert y est dans son élément). Après réglage, sur 128 courses par épreuve et sans garage, le joueur gagne 46 %, 37 %, 47 %, 44 % et 34 % des épreuves 1 à 5, soit 41 % en moyenne, contre environ 40 % avant les personnalités. La Finale reste la plus difficile.

**Étape 5 faite (2 décembre 2026)** : saisons 2 à 5, leurs finales et les récompenses rares. La carrière compte maintenant 21 épreuves et 63 étoiles, de Lisbonne à Moscou.

| Saison | Région | Villes | Épreuves | Finale et champion | Récompense de finale |
|---|---|---|---|---|---|
| 1. Permis en poche | France et Benelux | 12 | 5 | Titi Turbo, à Amsterdam | Twingo Gordini (Twingo 1, légendaire) |
| 2. Les Alpes | Suisse, Italie et Autriche | 14 | 4 | Heidi Lacets, à Zurich | Twingo Alpine Tribute (Twingo 1, mythique) |
| 3. Grand Nord | Allemagne du Nord, Scandinavie, pays baltes | 13 | 4 | Olaf Verglas, à Oslo | Twingo Ghost (Twingo 1, légendaire) |
| 4. Les Balkans | Hongrie, Balkans, Grèce, Turquie | 14 | 4 | Dragan Nitro, à Belgrade | Twingo Gold Edition (Twingo 1, légendaire) |
| 5. La grande traversée | Toute l'Europe jusqu'à Moscou, sans l'Oural | 72 | 4 | Baronne Bitume, Dragan Nitro et Titi Turbo, Paris-Moscou | Twingo 4 Prototype (mythique) |

- **Récompenses rares** : chaque finale offre son skin à la première victoire seulement. Quatre récompenses sur cinq sont des Twingo 1, ce qui respecte la règle des 80 %. La Twingo 4 récompense le titre de champion d'Europe.
- **Enchaînement** : une étoile débloque l'épreuve suivante. La première épreuve d'une saison s'ouvre quand la finale de la saison précédente est gagnée.
- **Nouvelles règles d'épreuve** : usure de montagne (+20 % ou +40 %) et grand froid (consommation +20 % ou +25 %), appliqués à tous les pilotes. Le garage du joueur s'y ajoute, par exemple une carrosserie niveau 2 sur une épreuve à +40 % d'usure donne 98 %. Les péages ×2, les départs à sec et les courses aux villes reviennent dans de nouveaux décors.
- **Huit nouveaux rivaux** : Gégé (le routier), Nanou Nationale (la flâneuse), Coco Capot (la mécano), Dédé Démarreur (le diesel froid), et les champions Heidi Lacets, Olaf Verglas, Dragan Nitro et la Baronne Bitume.
- **Écran carrière** : une barre des cinq saisons (étoiles, cadenas, vignette de la récompense) remplace la liste empilée. Les règles spéciales s'affichent en pastilles, et le skin de finale apparaît sur la fiche, dans le briefing et dans le bilan.

Le calibrage a corrigé :

- **Grande traversée trop longue.** Les courses à 60 PV duraient 50 à 80 manches. Deux causes : des trajets de 1 800 km tirés dans le jeu classique, et des trajets tirés n'importe où sur la carte (Riga-Minsk pour un pilote à Lisbonne). La région a maintenant son propre jeu de trajets (3 étapes et 1 100 km au plus). Un trajet pioché y touche une ville proche du pilote. Les objectifs passent à 40 PV et à 45 PV pour la grande finale. Les courses durent 19 à 23 manches.
- **Départs déséquilibrés dans les courses aux villes.** Dans le Tour de la Baltique, le joueur gagnait 8 % de ses courses en partant de Riga, 50 % en partant de Stockholm. Dans le Tour des capitales, Riri Rétro parti de Paris, la zone la plus dense en villes, gagnait presque toujours. Départs retenus : Stockholm pour la Baltique, Prague contre Riri à Madrid et Heidi à Varsovie pour les capitales.
- **Finale des Balkans trop dure** avec deux experts (6 à 25 % de victoires) : Titi Turbo y court au niveau normal.
- **Régions qui se chevauchent** : Lyon, Nice et Strasbourg sont à la fois en saison 1 et dans les Alpes. Chaque région ne tire plus que ses propres trajets, plus les trajets classiques qui y tiennent. La saison 1 garde exactement son jeu de cartes.

Résultat, avec le garage complet que l'on a en grande partie après la saison 1 (48 courses par épreuve) : le joueur gagne en moyenne 50 % des épreuves de la saison 2, 50 % du Grand Nord, 42 % des Balkans et 41 % de la grande traversée. Les finales sont à 31 à 44 %. Chiffres détaillés dans [career-calibration.md](career-calibration.md).

**Conduite arcade (prototype, 2 décembre 2026)** : bouton « Prendre le volant » dans l'onglet Carrière. On conduit la Twingo 1 au clavier (ZQSD ou flèches) sur la carte France et Benelux, en livrant des colis de ville en ville contre Mamie Rallye et Jojo Diesel. Le premier à 50 PV gagne (environ deux minutes).

- Rush : les colis s'enchaînent sans choix, chacun avec un délai (72 % de la vitesse maximale, plus 5 secondes). En retard, la livraison ne rapporte que la moitié des points et des pièces. Un colis vaut 1 PV par 100 km (2 au minimum) ; les rivaux reçoivent aussi des colis au hasard.
- Carburant : un plein (35 L) tient trois ou quatre livraisons (consommation divisée par 1,5 le 2 décembre). Un plein ou une réparation dure 3 secondes, pour le joueur comme pour les rivaux. Il démarre dès qu'on entre dans la zone de la station sous 30 km/h environ sans accélérer : la Twingo s'arrête seule, et réaccélérer permet de repartir. On s'arrête pour faire le plein dans les villes à station (0,8 pièce/L) ou sur six aires de service (1,2 pièce/L). Départ avec 100 pièces, péages à 0,08 pièce par unité de route. Sous 12 L, une flèche orange montre la station la plus proche ; sous 7 L, l'écran rougit ; sous 3 L, le moteur tousse et cale par à-coups.
- Panne sèche : la Twingo s'arrête, une dépanneuse part de la station de ville la plus proche, vient la chercher et la remorque (souvent 5 à 10 secondes perdues), puis facture 40 pièces et 3 PV. Le dépanneur fait le plein, pour éviter l'enchaînement de pannes quand on n'a plus de quoi payer.
- Les rivaux ont le même carburant : jauge au-dessus de leur voiture, arrêts aux stations et aux aires, vraies pannes sèches avec dépanneuse (Jojo Diesel attend toujours le dernier moment).
- Péages d'autoroute, durabilité et garages dans les villes.
- Sept radars fixes (110 km/h sur autoroute, 80 sur nationale, tolérance de 10 km/h ; un flash coûte 15 pièces et 1 PV). Le flash ne dépend que de la vitesse mesurée au moment où l'on franchit le radar, sur sa route ; chaque passage affiche la vitesse relevée et trois bouchons à la fois, qui se déplacent au fil de la course et ralentissent aussi les rivaux.
- Récompenses de carrière : 3 étoiles (gagner, gagner en 75 secondes ou moins, gagner sans remorquage) et le même barème d'argent que les épreuves au dé. Ces étoiles sont comptées à part et ne débloquent pas d'épreuve.
- Code : frontend/components/ArcadeGame.js (réglages en tête de fichier), route POST /api/career/arcade.

**Équilibrage de la conduite arcade (2 décembre 2026)** : douze parties jouées par un pilote automatique de test (option `autopilot`, jamais active dans le jeu), six en profil prudent (respecte les radars, plein sous 16 L) et six en profil pressé (ignore les radars, plein sous 6 L).

- Avant réglage, Mamie Rallye gagnait toutes les parties : elle choisissait les colis courts, qui valaient au moins 4 PV. Un pilote fauché enchaînait jusqu'à 16 pannes sèches (la dépanneuse ne laissait que 4 L). Les péages coûtaient au joueur plus que l'essence, alors que les rivaux roulaient gratuitement.
- Après réglage : le joueur gagne 5 parties sur 12 (2 en prudent, 3 en pressé), Jojo Diesel 5, Mamie Rallye 2. Les parties durent 67 à 147 secondes, avec 3 pannes sèches au plus. On finit avec 135 à 496 pièces.
- Limite : ce pilote ne joue pas aussi bien qu'un humain (virages, choix de détour). Un joueur attentif devrait gagner plus souvent.

**Conduite arcade dans toutes les saisons (2 décembre 2026)** : chaque saison a sa course arcade, débloquée avec la saison, avec ses propres étoiles (gagner, gagner sous un temps, gagner sans remorquage) et le même barème d'argent de carrière.

| Course | Départ | Rivaux | Règle | 2e étoile |
|---|---|---|---|---|
| France et Benelux | Paris | Mamie Rallye, Jojo Diesel | - | 90 s |
| Les Alpes | Zurich | Coco Capot, Heidi Lacets | Usure +25 % | 110 s |
| Grand Nord | Copenhague | Dédé Démarreur, Olaf Verglas | Consommation +25 % | 110 s |
| Les Balkans | Budapest | Nanou Nationale, Dragan Nitro | Péages ×2 | 100 s |
| La grande traversée | Paris | Baronne Bitume, Titi Turbo, Dragan Nitro | Toute l'Europe | 85 s |

- Radars, aires de service et bouchons sont proportionnels à la taille de la région (5 radars en France, 30 sur l'Europe entière). Les aires réparent aussi la carrosserie.
- Dans les grandes régions, les colis vont vers les villes proches (9 plus proches, 15 sur l'Europe entière), jusqu'à 20 PV.
- Les rivaux freinent dans les virages serrés ; leur rythme général est réglé par RIVAL_PACE (1,12).
- Sur l'Europe entière, le décor est rendu en plus basse définition et les routes et villes sont redessinées à chaque image pour rester nettes.
- Calibrage : 20 parties du pilote automatique (4 par saison) après réglage ; il gagne 12 fois sur 20, entre 2 et 3 sur 4 dans chaque saison. Le seuil de la 2e étoile est réglé sur ses victoires les plus rapides.
