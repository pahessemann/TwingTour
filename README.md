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

## Commandes utiles

Le `Makefile` regroupe les taches principales.

```bash
make run       # lancer le serveur
make test      # lancer les tests backend
make check-js  # verifier la syntaxe JS
make check     # verifier JS + tests
make map       # regenerer la couche Europe pixelisee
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
- Le leaderboard souligne le joueur dont c'est le tour.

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
- Plein d'essence toujours choisi par le joueur, jamais automatique.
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
- Destination dans un autre pays et recompense variable.
- Depot reussi : gros bonus de score et ressources.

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

GET  /ws/events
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
