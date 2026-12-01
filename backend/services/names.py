"""Noms de villes affichés en français (les identifiants et la base gardent les noms d'origine)."""

FRENCH_CITY_NAMES = {
    "Athens": "Athènes", "Brussels": "Bruxelles", "Bucharest": "Bucarest", "Copenhagen": "Copenhague",
    "Geneva": "Genève", "Gothenburg": "Göteborg", "Hamburg": "Hambourg", "Kyiv": "Kiev", "Lisbon": "Lisbonne",
    "London": "Londres", "Moscow": "Moscou", "Odesa": "Odessa", "Seville": "Séville",
    "Saint Petersburg": "Saint-Pétersbourg", "Valencia": "Valence", "Venice": "Venise", "Vienna": "Vienne",
    "Warsaw": "Varsovie", "Edinburgh": "Édimbourg", "Nizhny Novgorod": "Nijni Novgorod",
    "Veliky Novgorod": "Novgorod", "Rostov-on-Don": "Rostov", "Krakow": "Cracovie",
}


def french_city(name):
    return FRENCH_CITY_NAMES.get(name, name)
