# TwingTour / EuroTwingo

Jeu web tour par tour dans lequel chaque joueur pilote une Renault Twingo sur une grande carte d'Europe pixelisee. Le but est de completer des cartes trajet, gerer son essence, son argent de partie et la durabilite de la voiture, tout en profitant des missions, covoitureurs, bonus, malus et skins a debloquer.

## Apercu

- Jeu web local servi par Python.
- Frontend en JavaScript natif, HTML et CSS.
- Backend Python sans dependance externe, base SQLite incluse.
- Sessions multijoueurs avec code d'invitation.
- Carte d'Europe pixelisee a partir de donnees Natural Earth / World Atlas.
- 81 villes europeennes, 124 routes et de vrais choix d'itineraires.
- 35 skins de Twingo, lootbox par niveau et fusion de doublons.

## Lancer le projet

### Windows, environnement actuel

```powershell
cd "chemin\vers\TwingTour"
.\run_server.cmd
```

Puis ouvrir :

```text
http://127.0.0.1:8010/
```

### Windows, commande directe

```powershell
cd "chemin\vers\TwingTour"
python app.py
```

### Linux / macOS

Le projet n'a pas de dependance Python externe. Avec Python 3 installe :

```bash
python3 app.py
```

Si `make` est disponible :

```bash
make PYTHON=python3 NODE=node run
```

## Configuration et deploiement

Variables d'environnement reconnues par le serveur :

- EUROTWINGO_SECRET : cle de signature des jetons de connexion. A definir en production. Sinon, un secret temporaire est genere au demarrage et les connexions sont perdues a chaque redemarrage.
- EUROTWINGO_HOST : adresse d'ecoute, 127.0.0.1 par defaut. Mettre 0.0.0.0 dans un conteneur.
- PORT : port d'ecoute, 8010 par defaut.
- EUROTWINGO_DB_PATH : chemin du fichier SQLite.

Avec Docker :

```bash
docker build -t eurotwingo .
docker run -p 8010:8010 -e EUROTWINGO_SECRET=une-valeur-longue -v eurotwingo-data:/data eurotwingo
```

Le serveur est prevu pour tourner derriere un reverse proxy qui gere le HTTPS. Un seul processus doit ecrire dans la base SQLite.

Production : le jeu tourne sur Fly.io (https://twingtour.fly.dev), configure par fly.toml. Une seule machine a Paris, base sur le volume eurotwingo_data, secret EUROTWINGO_SECRET stocke dans les secrets Fly. Pour redeployer : fly deploy --ha=false.

## Direction artistique

Le jeu utilise un style de plateau illustre : mer turquoise, cotes sablees, forets et montagnes dessinees, routes en tuiles colorees (une tuile = une case), capitales en medaillons avec leur monument et Twingo en jetons. Les maquettes de reference sont dans docs/design/.

- frontend/components/BoardArt.js : rendu du plateau (decor genere sur les terres, tuiles, medaillons, jetons, trajet actif en bande doree).
- frontend/styles/theme.css et frontend/styles/board.css : theme creme et jaune, police Fredoka (licence OFL, frontend/assets/fonts).
- frontend/assets/cars : les modeles de base (Twingo 1, 2, 3, 3 phase 2, 4). frontend/assets/skins : une image par skin, generee depuis la palette.
- frontend/assets/landmarks : un monument par capitale. frontend/assets/art : illustrations des fenetres, badges de succes, accueil et garage.

Outils de developpement, optionnels pour faire tourner le jeu :

- make board : regenere les contours lisses de l'Europe (tools/generate_europe_board_map.js).
- make skins : regenere les images de skins apres un changement de palette dans seed_service.py (tools/build_skin_assets.py, necessite Pillow et numpy).

## Commandes utiles

Le `Makefile` regroupe les taches principales.

```bash
make run       # lancer le serveur
make test      # lancer les tests backend
make check-js  # verifier la syntaxe JS
make check     # verifier JS + tests
make map       # regenerer la couche Europe pixelisee
make balance   # simuler des parties entre IA et ecrire docs/balance-report.md
make logs      # afficher les logs serveur
make clean     # nettoyer caches Python et logs locaux
```

Sur l'environnement Windows Codex, `make` n'est pas installe. Utiliser les commandes directes ou `run_server.cmd`.

## Tests

```powershell
python -m unittest discover -s tests
```

Equivalent Linux :

```bash
python3 -m unittest discover -s tests
```

## Gameplay

### Partie et tours

- Creation de partie publique ou privee.
- Code d'invitation pour rejoindre une session.
- Lobby avant depart avec choix du spawn parmi les capitales.
- L'hote lance la partie quand il le souhaite.
- Chaque joueur commence une partie avec 0 point et son propre argent de session.
- Les sessions sans joueur sont supprimees.
- Le leaderboard souligne le joueur dont c'est le tour et affiche la progression vers l'objectif.
- Mode classique : le premier joueur a 50 PV declenche la derniere manche ; le score final ajoute 4 points par trajet et retire les malus.
- Mode Tour d'Europe : la derniere manche demarre quand un joueur a visite 12 pays.
- Bouton "Salon" dans le tiroir Partie : voir le garage et les succes sans quitter la partie ("Reprendre" dans la liste des parties).

### Deplacement

- Deplacement sur un plateau de cases, une case representant environ 100 km.
- Le joueur lance un de a 6 faces.
- Il avance de case en case en choisissant la direction.
- Il peut s'arreter dans une ville traversee, ce qui termine son tour.
- Demi-tour possible lorsqu'un joueur est engage sur une route.
- Les routes sont colorees :
  - rouge : autoroute
  - bleu : nationale
  - vert : departementale

### Ressources

- Essence : reservoir de 35 L.
- Pieces : propres a chaque partie, jamais globales au compte.
- Durabilite : baisse selon la route et peut creer des penalites si elle devient trop faible.
- Reparation possible dans les garages.
- Plein d'essence toujours choisi par le joueur, jamais automatique, facture au litre manquant (prix affiche par la station = reservoir vide, minimum 6 pieces).
- Chaque trajet boucle rapporte 1 PV par 120 km (5 a 30 PV) et 10 pieces par PV.
- En panne d'essence, la depanneuse amene vers la station la plus proche contre le prix de deux pleins.

### Routes

- Autoroute : faible consommation, cout eleve, faible usure.
- Nationale : consommation moyenne, aucun cout, usure moyenne.
- Departementale : grosse consommation, aucun cout, grosse usure.

## Cartes, missions et covoiturage

### Cartes trajet

- 45 cartes trajet generees au seed.
- Au debut de la partie, le joueur choisit 3 cartes parmi 5 cartes proposees.
- Les cartes affichent l'XP associee.
- Par tour, le joueur peut piocher au maximum 1 long trajet et 2 courts trajets.
- Impossible de piocher si 3 trajets non termines sont deja dans l'inventaire.
- Deux joueurs ne peuvent pas recevoir la meme carte trajet dans la meme manche de pioche.

### Bonus / malus

- 36 cartes speciales bonus/malus.
- Les pop-ups ne s'affichent que lors d'une vraie pioche ou d'un evenement rencontre.
- Une ville bonus/malus ne donne qu'une carte par passage.
- Les cartes en attente restent dans l'inventaire jusqu'a resolution.

### Missions

- Les capitales proposent des missions.
- Une seule mission active a la fois.
- Missions d'immobilisation : bloquent le joueur 1 ou 2 tours, sans consommation d'essence.
- Missions de deplacement : demandent d'aller vers une ville cible pour une recompense.
- Les missions terminees ne peuvent pas etre refaites.

### Covoiturage

- Covoitureurs dynamiques a chaque partie.
- Rencontre possible uniquement a leur ville de depart.
- Un seul covoitureur peut etre transporte a la fois.
- Destination dans un autre pays et recompense variable (9 a 19 PV, plus des pieces).
- Depot reussi : gros bonus de score et ressources.

## Pilotes IA

- A la creation d'une partie, choisir "Contre 1/2/3 IA" et le niveau (Facile, Normal, Expert).
- Dans le salon, l'hote peut ajouter ou retirer des pilotes IA avant le lancement.
- Les IA jouent avec exactement les memes regles que les humains (`backend/services/bot_service.py`).
- Elles jouent un tour a chaque rafraichissement des joueurs humains (environ toutes les 2,4 s).
- Facile : choix approximatifs, pas de missions ni de covoiturage. Normal : plus court chemin et gestion des pieces. Expert : choisit ses trajets selon le cout reel, chasse les covoitureurs proches et entretient au plus juste.

## Mode carriere

- Onglet "Carriere" du salon : epreuves solo contre des pilotes IA nommes, sur une region de la carte.
- Saison 1 "Permis en poche" (France et Benelux) : 5 epreuves a debloquer dans l'ordre, 3 etoiles chacune,
  sur une carte de la saison : Premiere course, Panne de reveil (8 L au depart), Tour de France (11 villes a visiter),
  Greve des peages (peages x3) et la Finale contre Titi Turbo.
- Calibrage des epreuves : python tools/calibrate_career.py --games 32 (ou make career), rapport dans docs/career-calibration.md.
- En region, routes, trajets, missions, covoitureurs, contrats, depanneuse et IA restent dans la region.
- En carriere, un trajet ne compte que les villes atteintes apres avoir pris la carte.
- Argent de carriere (15 par course, +40 victoire, +30 par nouvelle etoile) et garage d ameliorations
  (reservoir, carrosserie, moteur, tirelire), appliquees au joueur seulement et seulement en carriere.
- En carriere, la depanneuse fait toujours le plein (le joueur fauche perd quand meme 2 PV).
- 5 saisons, 21 epreuves, de Lisbonne a Moscou : France-Benelux, Alpes, Grand Nord, Balkans, Europe entiere.
  Chaque finale offre un skin rare a la premiere victoire (4 Twingo 1, 1 Twingo 4).
- Rivaux a personnalite (backend/services/rivals.py) : style de conduite propre a chaque rival, actif seulement
  en carriere, repliques, memoire des duels. Briefing avant le depart et bilan detaille en fin de course.
- Partout : si une destination n'est accessible que par une route a peage, un joueur fauche peut l'emprunter en payant ce qu'il a.
- Contenu : backend/services/career_service.py (saisons, epreuves) et backend/services/regions.py (regions).
- Proposition complete : docs/mode-carriere.md.

## Equilibrage

`tools/simulate_balance.py` fait jouer des parties completes entre IA et compare plusieurs reglages (`VARIANTS`).
Synthese et recommandations : [docs/equilibrage.md](docs/equilibrage.md).

```powershell
python tools/simulate_balance.py --games 35 --seed 7
python tools/simulate_balance.py --mode tour_europe --variants actuel,economie --out docs/balance-report-tour-europe.md
```

## Progression et skins

- Niveau de compte base sur le kilometrage total.
- Une lootbox est obtenue a chaque niveau.
- Les skins sont classes par rarete :
  - Commun
  - Peu commun
  - Rare
  - Epique
  - Legendaire
  - Mythique
- 5 doublons peuvent etre fusionnes en 1 skin du tiers superieur.
- Les skins sont visibles et gerables dans le lobby.
- En partie, l'interface reste concentree sur le jeu.

## Carte

La carte d'Europe est generee depuis `countries-50m.json`, derive de World Atlas / Natural Earth. Le script convertit les formes reelles des pays en chemins SVG pixelises :

```bash
make map
```

ou directement :

```bash
node tools/generate_europe_pixel_map.js
```

Fichiers concernes :

```text
countries-50m.json
tools/generate_europe_pixel_map.js
frontend/assets/europeCountries.js
frontend/components/MapView.js
frontend/styles/main.css
```

## Architecture

```text
backend/
  app.py                  Serveur HTTP, fichiers statiques, API JSON
  controllers/            Adaptateurs entre routes et services
  database/               Schema SQLite, migrations, init
  models/                 Erreurs et objets API
  routes/                 Routes HTTP et WebSocket
  services/               Auth, sessions, carte, cartes, skins, progression

frontend/
  assets/                 Assets SVG et carte Europe generee
  components/             HUD, lobby, carte, inventaire, garage, pop-ups
  pages/                  Ecran principal du jeu
  services/               Client API et store d'etat
  styles/                 CSS responsive et rendu pixel

tests/
  test_backend_services.py

tools/
  generate_europe_pixel_map.js
```

## API principale

```text
POST /api/auth/register
POST /api/auth/login
GET  /api/me

GET  /api/map
GET  /api/catalog
GET  /api/skins
POST /api/skins/equip
POST /api/skins/open-lootbox

GET  /api/sessions
POST /api/sessions/create
POST /api/sessions/join
POST /api/sessions/start
POST /api/sessions/leave
POST /api/sessions/end-turn

POST /api/move
POST /api/cards/draw
POST /api/cards/draw-trajets
POST /api/cards/complete
POST /api/tasks/activate
POST /api/services/use
POST /api/carpoolers/accept

GET  /api/career
POST /api/career/start
```

## Donnees locales ignorees par Git

```text
backend/database/eurotwingo.sqlite
server.out.log
server.err.log
.tools/
__pycache__/
tests/.tmp/
```

## Notes techniques

Le backend utilise volontairement la bibliotheque standard Python (`http.server`, `sqlite3`, `hmac`, `hashlib`) pour rester immediatement executable dans cet environnement. La structure est quand meme separee en routes, controllers, services et database afin de permettre une migration future vers FastAPI ou Flask sans tout reecrire.
