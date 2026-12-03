"""Mode carrière : épreuves solo contre des pilotes IA, sur une région de la carte.

Étape 1 : une saison, une épreuve. Les améliorations de garage (étape 3) seront
propres à la carrière et n'affecteront jamais les parties classiques.
"""
import json
import random

from backend.models.errors import ApiError
from backend.services import bot_service, rivals
from backend.services import session_service as sessions
from backend.services.regions import REGIONS

SEASONS = [
    {
        "id": "saison-1",
        "number": 1,
        "title": "Permis en poche",
        "region": "france-benelux",
        "description": "Tes premiers kilomètres : la France et le Benelux, de Lille à Nice.",
    },
    {
        "id": "saison-2",
        "number": 2,
        "title": "Les Alpes",
        "region": "alpes",
        "description": "Cols, lacets et départementales qui usent la Twingo : de Lyon à Vienne, jusqu'à Rome.",
    },
    {
        "id": "saison-3",
        "number": 3,
        "title": "Grand Nord",
        "region": "grand-nord",
        "description": "Longues étapes, ferries et grand froid : de Hambourg à Saint-Pétersbourg.",
    },
    {
        "id": "saison-4",
        "number": 4,
        "title": "Les Balkans",
        "region": "balkans",
        "description": "Péages, routes de montagne et rivaux sans pitié : de Vienne au Bosphore.",
    },
    {
        "id": "saison-5",
        "number": 5,
        "title": "La grande traversée",
        "region": "europe",
        "description": "Toute l'Europe, de Lisbonne à Moscou, contre les champions de chaque région.",
    },
]

# Toutes les saisons sont jouables : plus de saison « bientôt ».
UPCOMING_SEASONS = []

EVENTS = [
    {
        "id": "s1-premiere-course",
        "season": "saison-1",
        "number": 1,
        "title": "Première course",
        "city": "PAR",
        "rule": "Course aux points classique.",
        "briefing": "Mamie Rallye et Jojo Diesel t'attendent à Paris. Premier à 50 PV gagne. Boucle tes trajets, garde un œil sur la jauge.",
        "spawn": "PAR",
        "objective": "vp",
        "victory_target": 50,
        "rivals": [
            {"name": "Mamie Rallye", "level": "normal", "spawn": "BRU"},
            {"name": "Jojo Diesel", "level": "facile", "spawn": "AMS"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 14, "label": "Gagner en 14 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s1-panne-de-reveil",
        "season": "saison-1",
        "number": 2,
        "title": "Panne de réveil",
        "city": "BOR",
        "rule": "Tout le monde part avec 8 L et 80 pièces.",
        "briefing": "Le réveil n'a pas sonné : réservoir presque vide, porte-monnaie léger. Trouve une station avant tes rivaux, puis file vers les 45 PV.",
        "spawn": "BOR",
        "objective": "vp",
        "victory_target": 45,
        "start_fuel": 8,
        "start_coins": 80,
        "rivals": [
            {"name": "Jojo Diesel", "level": "facile", "spawn": "TOU"},
            {"name": "Lulu Clignotant", "level": "normal", "spawn": "CLF"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 13, "label": "Gagner en 13 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s1-tour-de-france",
        "season": "saison-1",
        "number": 3,
        "title": "Tour de France",
        "city": "LYO",
        "rule": "Le premier à visiter 11 des 12 villes de la région gagne.",
        "briefing": "Ici, pas de course aux points : il faut voir du pays. Le premier qui a posé ses roues dans 11 villes déclenche la dernière manche.",
        "spawn": "LYO",
        "objective": "cities",
        "victory_target": 11,
        "rivals": [
            {"name": "Mamie Rallye", "level": "normal", "spawn": "CLF"},
            {"name": "Riri Rétro", "level": "normal", "spawn": "AMS"},
        ],
        "stars": [
            {"kind": "win", "label": "Visiter 11 villes en premier"},
            {"kind": "rounds", "max_rounds": 10, "label": "Y arriver en 10 manches ou moins"},
            {"kind": "no_tow", "label": "Sans jamais être remorqué"},
        ],
    },
    {
        "id": "s1-greve-des-peages",
        "season": "saison-1",
        "number": 4,
        "title": "Grève des péages",
        "city": "LIL",
        "rule": "Les péages d'autoroute coûtent trois fois plus cher.",
        "briefing": "Les sociétés d'autoroute triplent leurs tarifs. Nationales et départementales sont gratuites mais usent la Twingo. À toi de doser jusqu'aux 45 PV.",
        "spawn": "LIL",
        "objective": "vp",
        "victory_target": 45,
        "toll_multiplier": 3,
        "rivals": [
            {"name": "Bébert Bouchon", "level": "normal", "spawn": "BRU"},
            {"name": "Jojo Diesel", "level": "facile", "spawn": "LYO"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 12, "label": "Gagner en 12 manches ou moins"},
            {"kind": "durability", "min": 40, "label": "Gagner avec au moins 40 % de durabilité"},
        ],
    },
    {
        "id": "s1-finale",
        "season": "saison-1",
        "number": 5,
        "title": "Finale : le champion du Nord",
        "city": "AMS",
        "rule": "Finale en 60 PV contre Titi Turbo, pilote expert.",
        "briefing": "Titi Turbo n'a jamais perdu entre Amsterdam et Marseille. Mamie Rallye est venue le voir tomber. Premier à 60 PV.",
        "spawn": "AMS",
        "objective": "vp",
        "victory_target": 60,
        "reward_skin": "twingo-gordini",
        "rivals": [
            {"name": "Titi Turbo", "level": "expert", "spawn": "MAR"},
            {"name": "Mamie Rallye", "level": "normal", "spawn": "PAR"},
        ],
        "stars": [
            {"kind": "win", "label": "Battre le champion"},
            {"kind": "rounds", "max_rounds": 16, "label": "Gagner en 16 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    # ----- Saison 2 : Les Alpes -------------------------------------------------
    {
        "id": "s2-col-de-montagne",
        "season": "saison-2",
        "number": 1,
        "title": "Premier col",
        "city": "GVA",
        "rule": "Routes de montagne : la Twingo s'use 40 % plus vite.",
        "briefing": "Bienvenue dans les Alpes. Les lacets mangent les pneus et la carrosserie : passe au garage avant d'être à bout. Premier à 50 PV.",
        "spawn": "GVA",
        "objective": "vp",
        "victory_target": 50,
        "wear_percent": 140,
        "rivals": [
            {"name": "Coco Capot", "level": "normal", "spawn": "MIL"},
            {"name": "Mamie Rallye", "level": "normal", "spawn": "MUN"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 13, "label": "Gagner en 13 manches ou moins"},
            {"kind": "durability", "min": 40, "label": "Gagner avec au moins 40 % de durabilité"},
        ],
    },
    {
        "id": "s2-dolce-vita",
        "season": "saison-2",
        "number": 2,
        "title": "Dolce Vita",
        "city": "VEN",
        "rule": "Le premier à visiter 12 des 14 villes de la région gagne.",
        "briefing": "Venise, Rome, Turin, Vienne… Ici, on voyage. Le premier qui a posé ses roues dans 12 villes déclenche la dernière manche.",
        "spawn": "VEN",
        "objective": "cities",
        "victory_target": 12,
        "rivals": [
            {"name": "Riri Rétro", "level": "normal", "spawn": "VIE"},
            {"name": "Lulu Clignotant", "level": "normal", "spawn": "ZUR"},
        ],
        "stars": [
            {"kind": "win", "label": "Visiter 12 villes en premier"},
            {"kind": "rounds", "max_rounds": 10, "label": "Y arriver en 10 manches ou moins"},
            {"kind": "no_tow", "label": "Sans jamais être remorqué"},
        ],
    },
    {
        "id": "s2-grand-froid",
        "season": "saison-2",
        "number": 3,
        "title": "Grand froid au Brenner",
        "city": "MUN",
        "rule": "Le froid fait consommer 25 % de plus à tout le monde.",
        "briefing": "Il gèle sur les cols : le moteur boit plus que d'habitude. Garde de la marge et vise les 45 PV.",
        "spawn": "MUN",
        "objective": "vp",
        "victory_target": 45,
        "fuel_percent": 125,
        "rivals": [
            {"name": "Gégé", "level": "normal", "spawn": "STU"},
            {"name": "Jojo Diesel", "level": "facile", "spawn": "TUR"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 12, "label": "Gagner en 12 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s2-finale",
        "season": "saison-2",
        "number": 4,
        "title": "Finale : la reine des cols",
        "city": "ZUR",
        "rule": "Finale en 60 PV, la Twingo s'use 20 % plus vite.",
        "briefing": "Heidi Lacets n'a jamais perdu dans les Alpes. Coco Capot a révisé sa voiture pour l'occasion. Premier à 60 PV.",
        "spawn": "ZUR",
        "objective": "vp",
        "victory_target": 60,
        "wear_percent": 120,
        "reward_skin": "twingo-alpine-tribute",
        "rivals": [
            {"name": "Heidi Lacets", "level": "expert", "spawn": "VIE"},
            {"name": "Coco Capot", "level": "normal", "spawn": "NCE"},
        ],
        "stars": [
            {"kind": "win", "label": "Battre la reine des cols"},
            {"kind": "rounds", "max_rounds": 17, "label": "Gagner en 17 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    # ----- Saison 3 : Grand Nord ------------------------------------------------
    {
        "id": "s3-ferry",
        "season": "saison-3",
        "number": 1,
        "title": "Le ferry de Copenhague",
        "city": "CPH",
        "rule": "Course aux points dans le Grand Nord : les étapes sont longues.",
        "briefing": "Les villes sont loin les unes des autres. Choisis tes trajets avec soin et ne tombe pas à sec entre deux stations. Premier à 50 PV.",
        "spawn": "CPH",
        "objective": "vp",
        "victory_target": 50,
        "rivals": [
            {"name": "Dédé Démarreur", "level": "normal", "spawn": "BER"},
            {"name": "Jojo Diesel", "level": "facile", "spawn": "STO"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 13, "label": "Gagner en 13 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s3-nuit-polaire",
        "season": "saison-3",
        "number": 2,
        "title": "Nuit polaire",
        "city": "RIG",
        "rule": "Grand froid : tout le monde consomme 25 % de plus.",
        "briefing": "La nuit tombe à 15 h et le moteur a soif. Mamie Rallye a déjà fait le plein deux fois. Premier à 45 PV.",
        "spawn": "RIG",
        "objective": "vp",
        "victory_target": 45,
        "fuel_percent": 125,
        "rivals": [
            {"name": "Mamie Rallye", "level": "normal", "spawn": "HEL"},
            {"name": "Bébert Bouchon", "level": "normal", "spawn": "WAR"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 12, "label": "Gagner en 12 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s3-tour-baltique",
        "season": "saison-3",
        "number": 3,
        "title": "Tour de la Baltique",
        "city": "STO",
        "rule": "Le premier à visiter 11 des 13 villes de la région gagne.",
        "briefing": "Stockholm, Oslo, Riga, Berlin, Saint-Pétersbourg : fais le tour de la Baltique. Le premier à 11 villes déclenche la dernière manche.",
        "spawn": "STO",
        "objective": "cities",
        "victory_target": 11,
        "rivals": [
            {"name": "Riri Rétro", "level": "normal", "spawn": "OSL"},
            {"name": "Lulu Clignotant", "level": "normal", "spawn": "HAM"},
        ],
        "stars": [
            {"kind": "win", "label": "Visiter 11 villes en premier"},
            {"kind": "rounds", "max_rounds": 10, "label": "Y arriver en 10 manches ou moins"},
            {"kind": "no_tow", "label": "Sans jamais être remorqué"},
        ],
    },
    {
        "id": "s3-finale",
        "season": "saison-3",
        "number": 4,
        "title": "Finale : le roi du verglas",
        "city": "OSL",
        "rule": "Finale en 60 PV contre Olaf Verglas, pilote expert.",
        "briefing": "Olaf Verglas règne sur les routes gelées. Dédé Démarreur a enfin chauffé son moteur. Premier à 60 PV.",
        "spawn": "OSL",
        "objective": "vp",
        "victory_target": 60,
        "reward_skin": "twingo-ghost",
        "rivals": [
            {"name": "Olaf Verglas", "level": "expert", "spawn": "WAR"},
            {"name": "Dédé Démarreur", "level": "normal", "spawn": "SPB"},
        ],
        "stars": [
            {"kind": "win", "label": "Battre le roi du verglas"},
            {"kind": "rounds", "max_rounds": 16, "label": "Gagner en 16 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    # ----- Saison 4 : Les Balkans -----------------------------------------------
    {
        "id": "s4-danube",
        "season": "saison-4",
        "number": 1,
        "title": "Au fil du Danube",
        "city": "BUD",
        "rule": "Course aux points le long du Danube.",
        "briefing": "De Vienne à Belgrade, le Danube trace la route. Nanou Nationale flâne, Gégé ne s'arrête jamais. Premier à 50 PV.",
        "spawn": "BUD",
        "objective": "vp",
        "victory_target": 50,
        "rivals": [
            {"name": "Nanou Nationale", "level": "normal", "spawn": "BEL"},
            {"name": "Gégé", "level": "normal", "spawn": "VIE"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 15, "label": "Gagner en 15 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s4-peages-adriatique",
        "season": "saison-4",
        "number": 2,
        "title": "Péages de l'Adriatique",
        "city": "ZAG",
        "rule": "Les péages d'autoroute coûtent deux fois plus cher.",
        "briefing": "Les autoroutes des Balkans coûtent une fortune. Bébert connaît toutes les nationales, Titi Turbo paie sans compter. Premier à 45 PV.",
        "spawn": "ZAG",
        "objective": "vp",
        "victory_target": 45,
        "toll_multiplier": 2,
        "rivals": [
            {"name": "Bébert Bouchon", "level": "normal", "spawn": "SOF"},
            {"name": "Titi Turbo", "level": "expert", "spawn": "BUD"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 13, "label": "Gagner en 13 manches ou moins"},
            {"kind": "durability", "min": 40, "label": "Gagner avec au moins 40 % de durabilité"},
        ],
    },
    {
        "id": "s4-route-des-balkans",
        "season": "saison-4",
        "number": 3,
        "title": "Route des Balkans",
        "city": "SOF",
        "rule": "Départ avec 10 L et 70 pièces, routes de montagne : usure +20 %.",
        "briefing": "Réservoir presque vide, porte-monnaie léger, et des montagnes partout. Trouve vite une station, puis vise les 45 PV.",
        "spawn": "SOF",
        "objective": "vp",
        "victory_target": 45,
        "start_fuel": 10,
        "start_coins": 70,
        "wear_percent": 120,
        "rivals": [
            {"name": "Jojo Diesel", "level": "facile", "spawn": "ATH"},
            {"name": "Nanou Nationale", "level": "normal", "spawn": "BUC"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 14, "label": "Gagner en 14 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s4-finale",
        "season": "saison-4",
        "number": 4,
        "title": "Finale : le Bosphore",
        "city": "BEL",
        "rule": "Finale en 60 PV contre Dragan Nitro, pilote expert.",
        "briefing": "Dragan Nitro défend son titre, et Titi Turbo veut sa revanche. Une seule couronne. Premier à 60 PV.",
        "spawn": "BEL",
        "objective": "vp",
        "victory_target": 60,
        "reward_skin": "twingo-gold-edition",
        "rivals": [
            {"name": "Dragan Nitro", "level": "expert", "spawn": "IST"},
            {"name": "Titi Turbo", "level": "normal", "spawn": "VIE"},
        ],
        "stars": [
            {"kind": "win", "label": "Battre le champion des Balkans"},
            {"kind": "rounds", "max_rounds": 19, "label": "Gagner en 19 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    # ----- Saison 5 : La grande traversée ---------------------------------------
    {
        "id": "s5-lisbonne-berlin",
        "season": "saison-5",
        "number": 1,
        "title": "De Lisbonne à Berlin",
        "city": "LIS",
        "rule": "Toute l'Europe est ouverte : course à 40 PV.",
        "briefing": "Plus de frontières : la carte entière jusqu'à Moscou. Les étapes sont longues, choisis des trajets près de toi. Premier à 40 PV.",
        "spawn": "LIS",
        "objective": "vp",
        "victory_target": 40,
        "rivals": [
            {"name": "Mamie Rallye", "level": "normal", "spawn": "MAD"},
            {"name": "Bébert Bouchon", "level": "normal", "spawn": "PAR"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 22, "label": "Gagner en 22 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s5-tour-des-capitales",
        "season": "saison-5",
        "number": 2,
        "title": "Le tour des capitales",
        "city": "PRG",
        "rule": "Le premier à visiter 20 villes d'Europe gagne.",
        "briefing": "Vingt villes, n'importe lesquelles, de l'Atlantique à Moscou. Départ de Prague : Riri part de Madrid, Heidi de Varsovie.",
        "spawn": "PRG",
        "objective": "cities",
        "victory_target": 20,
        "rivals": [
            {"name": "Riri Rétro", "level": "normal", "spawn": "MAD"},
            {"name": "Heidi Lacets", "level": "normal", "spawn": "WAR"},
        ],
        "stars": [
            {"kind": "win", "label": "Visiter 20 villes en premier"},
            {"kind": "rounds", "max_rounds": 16, "label": "Y arriver en 16 manches ou moins"},
            {"kind": "no_tow", "label": "Sans jamais être remorqué"},
        ],
    },
    {
        "id": "s5-hiver-russe",
        "season": "saison-5",
        "number": 3,
        "title": "Hiver russe",
        "city": "WAR",
        "rule": "Grand froid sur toute l'Europe : consommation +20 %, 40 PV.",
        "briefing": "L'hiver tombe de Varsovie à Moscou. Olaf Verglas est dans son élément, Gégé roule de nuit. Premier à 40 PV.",
        "spawn": "WAR",
        "objective": "vp",
        "victory_target": 40,
        "fuel_percent": 120,
        "rivals": [
            {"name": "Olaf Verglas", "level": "expert", "spawn": "MOS"},
            {"name": "Gégé", "level": "normal", "spawn": "BER"},
        ],
        "stars": [
            {"kind": "win", "label": "Gagner la course"},
            {"kind": "rounds", "max_rounds": 22, "label": "Gagner en 22 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    {
        "id": "s5-paris-moscou",
        "season": "saison-5",
        "number": 4,
        "title": "Grande finale : Paris-Moscou",
        "city": "PAR",
        "rule": "Grande finale en 45 PV contre trois champions.",
        "briefing": "La Baronne Bitume, Dragan Nitro et Titi Turbo t'attendent. Toute l'Europe, une seule Twingo 1. Premier à 45 PV, et tu es champion d'Europe.",
        "spawn": "PAR",
        "objective": "vp",
        "victory_target": 45,
        "reward_skin": "twingo-4-prototype",
        "rivals": [
            {"name": "Baronne Bitume", "level": "expert", "spawn": "MOS"},
            {"name": "Dragan Nitro", "level": "expert", "spawn": "IST"},
            {"name": "Titi Turbo", "level": "expert", "spawn": "LON"},
        ],
        "stars": [
            {"kind": "win", "label": "Devenir champion d'Europe"},
            {"kind": "rounds", "max_rounds": 22, "label": "Gagner en 22 manches ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
]

EVENTS_BY_ID = {event["id"]: event for event in EVENTS}

# ---------------------------------------------------------------------------
# Argent de carrière et garage. Les améliorations ne s'appliquent qu'au joueur,
# et seulement dans les épreuves de carrière (jamais en partie classique).

REWARD_PARTICIPATION = 15
REWARD_WIN = 40
REWARD_NEW_STAR = 30

UPGRADES = [
    {
        "id": "reservoir",
        "title": "Réservoir agrandi",
        "description": "+3 L de capacité par niveau : moins de pleins, plus de marge.",
        "levels": [60, 100, 150],
        "effect": "+{total} L",
        "per_level": 3,
    },
    {
        "id": "carrosserie",
        "title": "Carrosserie renforcée",
        "description": "La route use 15 % de moins par niveau.",
        "levels": [80, 140],
        "effect": "−{total} % d'usure",
        "per_level": 15,
    },
    {
        "id": "moteur",
        "title": "Moteur économe",
        "description": "La Twingo consomme 10 % de moins par niveau.",
        "levels": [90, 160],
        "effect": "−{total} % de carburant",
        "per_level": 10,
    },
    {
        "id": "tirelire",
        "title": "Tirelire de départ",
        "description": "+20 pièces au départ de chaque épreuve par niveau.",
        "levels": [50, 90],
        "effect": "+{total} pièces au départ",
        "per_level": 20,
    },
]
UPGRADES_BY_ID = {upgrade["id"]: upgrade for upgrade in UPGRADES}


def _profile(conn, user_id):
    row = conn.execute("SELECT * FROM career_profile WHERE user_id = ?", (user_id,)).fetchone()
    if not row:
        conn.execute("INSERT INTO career_profile (user_id) VALUES (?)", (user_id,))
        row = conn.execute("SELECT * FROM career_profile WHERE user_id = ?", (user_id,)).fetchone()
    return {"coins": int(row["coins"]), "earned_total": int(row["earned_total"]), "upgrades": json.loads(row["upgrades_json"] or "{}")}


def upgrade_effects(levels):
    """Effets cumulés des améliorations achetées, prêts à appliquer à un siège de course."""
    level = lambda key: int(levels.get(key, 0))
    return {
        "fuel_capacity": 35 + 3 * level("reservoir"),
        "wear_percent": 100 - 15 * level("carrosserie"),
        "fuel_percent": 100 - 10 * level("moteur"),
        "start_bonus_coins": 20 * level("tirelire"),
    }


def _garage(profile):
    items = []
    for upgrade in UPGRADES:
        level = int(profile["upgrades"].get(upgrade["id"], 0))
        maxed = level >= len(upgrade["levels"])
        items.append({
            "id": upgrade["id"],
            "title": upgrade["title"],
            "description": upgrade["description"],
            "level": level,
            "max_level": len(upgrade["levels"]),
            "current_effect": upgrade["effect"].format(total=level * upgrade["per_level"]) if level else "Aucun",
            "next_price": None if maxed else upgrade["levels"][level],
            "affordable": not maxed and profile["coins"] >= upgrade["levels"][level],
        })
    return {"coins": profile["coins"], "earned_total": profile["earned_total"], "upgrades": items}


def buy_upgrade(conn, user_id, upgrade_id):
    upgrade = UPGRADES_BY_ID.get(upgrade_id)
    if not upgrade:
        raise ApiError(404, "Amélioration introuvable.")
    profile = _profile(conn, user_id)
    level = int(profile["upgrades"].get(upgrade_id, 0))
    if level >= len(upgrade["levels"]):
        raise ApiError(400, "Cette amélioration est déjà au maximum.")
    price = upgrade["levels"][level]
    if profile["coins"] < price:
        raise ApiError(400, "Pas assez d'argent de carrière.")
    profile["upgrades"][upgrade_id] = level + 1
    conn.execute(
        "UPDATE career_profile SET coins = coins - ?, upgrades_json = ? WHERE user_id = ?",
        (price, json.dumps(profile["upgrades"]), user_id),
    )
    return career_overview(conn, user_id)


def _progress(conn, user_id):
    return {
        row["event_id"]: dict(row)
        for row in conn.execute("SELECT * FROM career_progress WHERE user_id = ?", (user_id,)).fetchall()
    }


def _previous_event(event):
    """Épreuve à réussir avant celle-ci : la précédente de la saison, ou la finale de la saison d'avant."""
    index = EVENTS.index(event)
    return EVENTS[index - 1] if index else None


def _unlocked(event, progress):
    previous = _previous_event(event)
    return previous is None or progress.get(previous["id"], {}).get("best_stars", 0) >= 1


def _skin_info(conn, slug):
    if not slug:
        return None
    row = conn.execute("SELECT slug, name, rarity, inspired_by, asset FROM skins WHERE slug = ?", (slug,)).fetchone()
    return dict(row) if row else None


def _modifiers(event):
    """Règles spéciales affichées en pastilles sur la fiche de l'épreuve."""
    items = []
    if event.get("wear_percent", 100) != 100:
        items.append(f"Usure +{event['wear_percent'] - 100} %")
    if event.get("fuel_percent", 100) != 100:
        items.append(f"Consommation +{event['fuel_percent'] - 100} %")
    if event.get("toll_multiplier", 1) != 1:
        items.append(f"Péages ×{event['toll_multiplier']}")
    if event.get("start_fuel") is not None:
        items.append(f"Départ avec {event['start_fuel']} L")
    return items


def career_overview(conn, user_id):
    progress = _progress(conn, user_id)
    records = _rival_records(conn, user_id)
    seasons = []
    for season in SEASONS:
        events = []
        for event in [item for item in EVENTS if item["season"] == season["id"]]:
            record = progress.get(event["id"], {})
            events.append({
                "id": event["id"],
                "number": event["number"],
                "title": event["title"],
                "city": event["city"],
                "rule": event["rule"],
                "objective": event["objective"],
                "briefing": event["briefing"],
                "victory_target": event["victory_target"],
                "rivals": rival_cards(event, records),
                "stars": [star["label"] for star in event["stars"]],
                "best_stars": record.get("best_stars", 0),
                "plays": record.get("plays", 0),
                "best_rounds": record.get("best_rounds"),
                "unlocked": _unlocked(event, progress),
                "modifiers": _modifiers(event),
                "reward_skin": _skin_info(conn, event.get("reward_skin")),
            })
        seasons.append({
            **season,
            "region_label": REGIONS[season["region"]]["label"],
            "region_nodes": REGIONS[season["region"]]["nodes"],
            "events": events,
            "stars": sum(item["best_stars"] for item in events),
            "max_stars": 3 * len(events),
            "completed": all(item["best_stars"] >= 1 for item in events),
            "unlocked": events[0]["unlocked"],
            "reward_skin": next((item["reward_skin"] for item in events if item["reward_skin"]), None),
        })
    total = sum(item.get("best_stars", 0) for item in progress.values() if item["event_id"] in EVENTS_BY_ID)
    return {
        "seasons": seasons,
        "upcoming": UPCOMING_SEASONS,
        "total_stars": total,
        "max_stars": 3 * len(EVENTS),
        "garage": _garage(_profile(conn, user_id)),
        "arcade": _arcade_overview(conn, user_id),
        "rewards": {"participation": REWARD_PARTICIPATION, "win": REWARD_WIN, "new_star": REWARD_NEW_STAR},
    }


def start_event(conn, user_id, event_id, rng=None):
    event = EVENTS_BY_ID.get(event_id)
    if not event:
        raise ApiError(404, "Épreuve introuvable.")
    if not _unlocked(event, _progress(conn, user_id)):
        raise ApiError(403, "Termine d'abord l'épreuve précédente.")
    rng = rng or random.Random()
    season = next(item for item in SEASONS if item["id"] == event["season"])
    created = sessions.create_session(
        conn,
        user_id,
        f"Carrière · {event['title']}",
        max_players=1 + len(event["rivals"]),
        visibility="private",
        game_mode="classic",
        region=season["region"],
        career_event=event["id"],
        victory_target=event["victory_target"],
    )
    code = created["code"]
    conn.execute(
        "UPDATE game_sessions SET objective = ?, banned_roads_json = ?, toll_multiplier = ? WHERE id = ?",
        (event.get("objective", "vp"), json.dumps(event.get("banned_roads", [])), event.get("toll_multiplier", 1), created["id"]),
    )
    for rival in event["rivals"]:
        bot_service.add_bot(conn, user_id, code, rival["level"], rng, name=rival["name"])
    # En carrière, on peut partir de n'importe quelle ville de la région (pas seulement une capitale).
    spawns = {user_id: event["spawn"]}
    for rival in event["rivals"]:
        row = conn.execute(
            "SELECT session_players.user_id FROM session_players JOIN users ON users.id = session_players.user_id WHERE session_id = ? AND users.display_name = ? AND bot_level IS NOT NULL",
            (created["id"], rival["name"]),
        ).fetchone()
        if row:
            spawns[row["user_id"]] = rival["spawn"]
    for player_id, node_id in spawns.items():
        conn.execute(
            "UPDATE session_players SET spawn_node_id = ?, position_node_id = ? WHERE session_id = ? AND user_id = ?",
            (node_id, node_id, created["id"], player_id),
        )
    sessions.start_session(conn, user_id, code)
    if event.get("start_fuel") is not None or event.get("start_coins") is not None:
        conn.execute(
            "UPDATE session_players SET fuel = COALESCE(?, fuel), coins = COALESCE(?, coins) WHERE session_id = ?",
            (event.get("start_fuel"), event.get("start_coins"), created["id"]),
        )
    # Règles de l'épreuve (montagne, grand froid) : pour tous les pilotes.
    event_wear = int(event.get("wear_percent", 100))
    event_fuel = int(event.get("fuel_percent", 100))
    conn.execute(
        "UPDATE session_players SET wear_percent = ?, fuel_percent = ? WHERE session_id = ?",
        (event_wear, event_fuel, created["id"]),
    )
    # Améliorations du garage : seulement pour le joueur, seulement en carrière.
    effects = upgrade_effects(_profile(conn, user_id)["upgrades"])
    effects["wear_percent"] = round(effects["wear_percent"] * event_wear / 100)
    effects["fuel_percent"] = round(effects["fuel_percent"] * event_fuel / 100)
    conn.execute(
        """
        UPDATE session_players
        SET fuel_capacity = ?, wear_percent = ?, fuel_percent = ?, coins = coins + ?,
            fuel = CASE WHEN ? IS NULL THEN ? ELSE fuel END
        WHERE session_id = ? AND user_id = ?
        """,
        (
            effects["fuel_capacity"], effects["wear_percent"], effects["fuel_percent"], effects["start_bonus_coins"],
            event.get("start_fuel"), effects["fuel_capacity"], created["id"], user_id,
        ),
    )
    return sessions.serialize_session(conn, sessions._session_row(conn, code), user_id)


def _rival_records(conn, user_id):
    return {
        row["rival"]: {"wins": int(row["wins"]), "losses": int(row["losses"]), "last_won": None if row["last_won"] is None else bool(row["last_won"]), "last_event": row["last_event"]}
        for row in conn.execute("SELECT * FROM career_rivals WHERE user_id = ?", (user_id,)).fetchall()
    }


def rival_cards(event, records=None):
    """Rivaux d'une épreuve avec personnalité, réplique d'avant-course et bilan des duels."""
    records = records or {}
    cards = []
    for rival in event["rivals"]:
        info = rivals.profile(rival["name"])
        record = records.get(rival["name"]) or {"wins": 0, "losses": 0, "last_won": None, "last_event": None}
        last_event = EVENTS_BY_ID.get(record.get("last_event") or "")
        cards.append({
            **rival,
            "style": info["style"],
            "trait": info["trait"],
            "intro": info["lines"].get("intro", ""),
            "record": {**record, "last_event_title": last_event["title"] if last_event else None},
        })
    return cards


def _next_event(event):
    index = EVENTS.index(event)
    return EVENTS[index + 1] if index + 1 < len(EVENTS) else None


def record_result(conn, session, standings):
    """Appelé à la fin d'une partie de carrière : étoiles, primes, duels et bilan du joueur humain."""
    event = EVENTS_BY_ID.get(session["career_event"] or "")
    if not event:
        return
    seats = {
        row["user_id"]: row
        for row in conn.execute(
            """
            SELECT session_players.*, users.display_name
            FROM session_players JOIN users ON users.id = session_players.user_id
            WHERE session_id = ?
            """,
            (session["id"],),
        ).fetchall()
    }
    humans = [row for row in seats.values() if row["bot_level"] is None]
    winner = standings[0]["user_id"] if standings else None
    rounds = int(session["round_number"])
    rank_of = {item["user_id"]: index for index, item in enumerate(standings)}
    ranking = []
    for index, item in enumerate(standings):
        seat = seats.get(item["user_id"])
        ranking.append({
            "rank": index + 1,
            "name": item["display_name"],
            "is_bot": bool(seat and seat["bot_level"]),
            "style": rivals.profile(item["display_name"])["style"] if seat and seat["bot_level"] else "",
            "victory_points": int(item["victory_points"]),
            "final_score": int(item["final_score"]),
            "cities": int(item.get("cities") or 0),
            "tows": int(seat["tow_count"] or 0) if seat else 0,
            "trajets": int(seat["completed_trajets"] or 0) if seat else 0,
        })
    for human in humans:
        won = human["user_id"] == winner
        earned = []
        for star in event["stars"]:
            if not won:
                earned.append(False)
            elif star["kind"] == "win":
                earned.append(True)
            elif star["kind"] == "rounds":
                earned.append(rounds <= star["max_rounds"])
            elif star["kind"] == "no_tow":
                earned.append(int(human["tow_count"] or 0) == 0)
            elif star["kind"] == "durability":
                earned.append(int(human["durability"]) >= star["min"])
            else:
                earned.append(False)
        stars = sum(earned)
        previous = conn.execute(
            "SELECT * FROM career_progress WHERE user_id = ? AND event_id = ?",
            (human["user_id"], event["id"]),
        ).fetchone()
        previous_best = int(previous["best_stars"]) if previous else 0
        new_stars = max(0, stars - previous_best)
        reward = REWARD_PARTICIPATION + (REWARD_WIN if won else 0) + REWARD_NEW_STAR * new_stars
        _profile(conn, human["user_id"])
        conn.execute(
            "UPDATE career_profile SET coins = coins + ?, earned_total = earned_total + ? WHERE user_id = ?",
            (reward, reward, human["user_id"]),
        )
        if previous:
            conn.execute(
                """
                UPDATE career_progress
                SET best_stars = MAX(best_stars, ?), plays = plays + 1,
                    best_rounds = CASE WHEN ? AND (best_rounds IS NULL OR best_rounds > ?) THEN ? ELSE best_rounds END,
                    updated_at = CURRENT_TIMESTAMP
                WHERE user_id = ? AND event_id = ?
                """,
                (stars, won, rounds, rounds, human["user_id"], event["id"]),
            )
        else:
            conn.execute(
                "INSERT INTO career_progress (user_id, event_id, best_stars, plays, best_rounds) VALUES (?, ?, ?, 1, ?)",
                (human["user_id"], event["id"], stars, rounds if won else None),
            )
        # Duels : le joueur bat un rival s'il finit devant lui au classement.
        duels = []
        human_rank = rank_of.get(human["user_id"], len(standings))
        for rival in event["rivals"]:
            seat = next((row for row in seats.values() if row["bot_level"] and row["display_name"] == rival["name"]), None)
            if not seat:
                continue
            beaten = human_rank < rank_of.get(seat["user_id"], len(standings))
            conn.execute(
                """
                INSERT INTO career_rivals (user_id, rival, wins, losses, last_won, last_event)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, rival) DO UPDATE SET
                    wins = wins + excluded.wins, losses = losses + excluded.losses,
                    last_won = excluded.last_won, last_event = excluded.last_event
                """,
                (human["user_id"], rival["name"], int(beaten), int(not beaten), int(beaten), event["id"]),
            )
            record = conn.execute("SELECT wins, losses FROM career_rivals WHERE user_id = ? AND rival = ?", (human["user_id"], rival["name"])).fetchone()
            info = rivals.profile(rival["name"])
            duels.append({
                "name": rival["name"],
                "style": info["style"],
                "beaten": beaten,
                "line": info["lines"].get("lose" if beaten else "win", ""),
                "wins": int(record["wins"]),
                "losses": int(record["losses"]),
            })
        unlocked = None
        following = _next_event(event)
        if following and stars >= 1 and previous_best == 0:
            unlocked = {"id": following["id"], "number": following["number"], "title": following["title"]}
        season_done = False
        if stars >= 1 and previous_best == 0:
            progress = _progress(conn, human["user_id"])
            season_done = all(progress.get(item["id"], {}).get("best_stars", 0) >= 1 for item in EVENTS if item["season"] == event["season"])
        reward_skin = None
        if event.get("reward_skin") and stars >= 1 and previous_best == 0:
            # Récompense rare de finale : offerte à la première victoire seulement.
            from backend.services.skin_service import _grant_skin

            reward_skin = _skin_info(conn, event["reward_skin"])
            if reward_skin:
                skin_id = conn.execute("SELECT id FROM skins WHERE slug = ?", (event["reward_skin"],)).fetchone()["id"]
                _grant_skin(conn, human["user_id"], skin_id)
        result = {
            "stars": earned,
            "labels": [star["label"] for star in event["stars"]],
            "won": won,
            "rank": human_rank + 1,
            "rounds": rounds,
            "reward": reward,
            "new_stars": new_stars,
            "objective": event.get("objective", "vp"),
            "ranking": ranking,
            "rivals": duels,
            "stats": {
                "rounds": rounds,
                "tows": int(human["tow_count"] or 0),
                "trajets": int(human["completed_trajets"] or 0),
                "durability": int(human["durability"]),
                "coins": int(human["coins"]),
                "fuel": int(human["fuel"]),
            },
            "unlocked": unlocked,
            "season_done": season_done,
            "reward_skin": reward_skin,
        }
        conn.execute("UPDATE game_sessions SET career_result_json = ? WHERE id = ?", (json.dumps(result), session["id"]))


# ---------------------------------------------------------------------------
# Conduite arcade (prototype) : une course par saison, mêmes primes que les épreuves.

ARCADE_EVENTS = {
    "arcade-s1": {
        "season": "saison-1",
        "title": "Course arcade : France et Benelux",
        "start": "PAR",
        "rivals": [{"name": "Mamie Rallye", "spawn": "BRU"}, {"name": "Jojo Diesel", "spawn": "AMS"}],
        "modifiers": {},
        "rule": "",
        "stars": [
            {"kind": "win", "label": "Gagner la course arcade"},
            {"kind": "time", "max_seconds": 90, "label": "Gagner en 90 secondes ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    "arcade-s2": {
        "season": "saison-2",
        "title": "Course arcade : les Alpes",
        "start": "ZUR",
        "rivals": [{"name": "Coco Capot", "spawn": "MIL"}, {"name": "Heidi Lacets", "spawn": "VIE"}],
        "modifiers": {"wear": 1.25},
        "rule": "Routes de montagne : la Twingo s'use 25 % plus vite.",
        "stars": [
            {"kind": "win", "label": "Gagner la course arcade"},
            {"kind": "time", "max_seconds": 110, "label": "Gagner en 110 secondes ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    "arcade-s3": {
        "season": "saison-3",
        "title": "Course arcade : Grand Nord",
        "start": "CPH",
        "rivals": [{"name": "Dédé Démarreur", "spawn": "BER"}, {"name": "Olaf Verglas", "spawn": "STO"}],
        "modifiers": {"fuel": 1.25},
        "rule": "Grand froid : la Twingo consomme 25 % de plus.",
        "stars": [
            {"kind": "win", "label": "Gagner la course arcade"},
            {"kind": "time", "max_seconds": 110, "label": "Gagner en 110 secondes ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    "arcade-s4": {
        "season": "saison-4",
        "title": "Course arcade : les Balkans",
        "start": "BUD",
        "rivals": [{"name": "Nanou Nationale", "spawn": "BEL"}, {"name": "Dragan Nitro", "spawn": "SOF"}],
        "modifiers": {"toll": 2},
        "rule": "Péages d'autoroute deux fois plus chers.",
        "stars": [
            {"kind": "win", "label": "Gagner la course arcade"},
            {"kind": "time", "max_seconds": 100, "label": "Gagner en 100 secondes ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
    "arcade-s5": {
        "season": "saison-5",
        "title": "Course arcade : la grande traversée",
        "start": "PAR",
        "rivals": [{"name": "Baronne Bitume", "spawn": "BER"}, {"name": "Titi Turbo", "spawn": "MAD"}, {"name": "Dragan Nitro", "spawn": "VIE"}],
        "modifiers": {},
        "rule": "Toute l'Europe, de Lisbonne à Moscou, contre trois champions.",
        "stars": [
            {"kind": "win", "label": "Gagner la course arcade"},
            {"kind": "time", "max_seconds": 85, "label": "Gagner en 85 secondes ou moins"},
            {"kind": "no_tow", "label": "Gagner sans jamais être remorqué"},
        ],
    },
}


def _arcade_unlocked(event, progress):
    first = next(item for item in EVENTS if item["season"] == event["season"])
    return _unlocked(first, progress)


def _arcade_overview(conn, user_id):
    progress = _progress(conn, user_id)
    items = []
    for event_id, event in ARCADE_EVENTS.items():
        record = progress.get(event_id, {})
        season = next(item for item in SEASONS if item["id"] == event["season"])
        items.append({
            "id": event_id,
            "title": event["title"],
            "season": event["season"],
            "region_nodes": REGIONS[season["region"]]["nodes"],
            "start": event["start"],
            "rivals": [{**rival, "style": rivals.profile(rival["name"])["style"]} for rival in event["rivals"]],
            "modifiers": event["modifiers"],
            "rule": event["rule"],
            "stars": [star["label"] for star in event["stars"]],
            "best_stars": record.get("best_stars", 0),
            "plays": record.get("plays", 0),
            "best_time": record.get("best_rounds"),
            "unlocked": _arcade_unlocked(event, progress),
        })
    return items


def record_arcade(conn, user_id, payload):
    """Résultat d'une course arcade, envoyé par le navigateur à la fin de la partie."""
    event_id = payload.get("event_id") or "arcade-s1"
    event = ARCADE_EVENTS.get(event_id)
    if not event:
        raise ApiError(404, "Course arcade introuvable.")
    try:
        seconds = int(round(float(payload.get("seconds", 0))))
        tows = int(payload.get("tows", 0))
    except (TypeError, ValueError):
        raise ApiError(400, "Résultat de course invalide.")
    if not 10 <= seconds <= 3600 or not 0 <= tows <= 100:
        raise ApiError(400, "Résultat de course invalide.")
    if not _arcade_unlocked(event, _progress(conn, user_id)):
        raise ApiError(403, "Débloque d'abord cette saison.")
    won = bool(payload.get("won"))
    earned = []
    for star in event["stars"]:
        if not won:
            earned.append(False)
        elif star["kind"] == "win":
            earned.append(True)
        elif star["kind"] == "time":
            earned.append(seconds <= star["max_seconds"])
        elif star["kind"] == "no_tow":
            earned.append(tows == 0)
        else:
            earned.append(False)
    stars = sum(earned)
    previous = conn.execute("SELECT * FROM career_progress WHERE user_id = ? AND event_id = ?", (user_id, event_id)).fetchone()
    previous_best = int(previous["best_stars"]) if previous else 0
    new_stars = max(0, stars - previous_best)
    reward = REWARD_PARTICIPATION + (REWARD_WIN if won else 0) + REWARD_NEW_STAR * new_stars
    _profile(conn, user_id)
    conn.execute(
        "UPDATE career_profile SET coins = coins + ?, earned_total = earned_total + ? WHERE user_id = ?",
        (reward, reward, user_id),
    )
    # best_rounds garde ici le meilleur temps gagnant, en secondes.
    if previous:
        conn.execute(
            """
            UPDATE career_progress
            SET best_stars = MAX(best_stars, ?), plays = plays + 1,
                best_rounds = CASE WHEN ? AND (best_rounds IS NULL OR best_rounds > ?) THEN ? ELSE best_rounds END,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ? AND event_id = ?
            """,
            (stars, won, seconds, seconds, user_id, event_id),
        )
    else:
        conn.execute(
            "INSERT INTO career_progress (user_id, event_id, best_stars, plays, best_rounds) VALUES (?, ?, ?, 1, ?)",
            (user_id, event_id, stars, seconds if won else None),
        )
    return {
        "event_id": event_id,
        "won": won,
        "stars": earned,
        "labels": [star["label"] for star in event["stars"]],
        "new_stars": new_stars,
        "reward": reward,
        "coins": _profile(conn, user_id)["coins"],
        "best_time": conn.execute("SELECT best_rounds FROM career_progress WHERE user_id = ? AND event_id = ?", (user_id, event_id)).fetchone()["best_rounds"],
    }
