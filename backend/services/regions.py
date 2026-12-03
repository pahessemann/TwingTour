"""Régions jouables du mode carrière.

Une région limite une partie à un sous-ensemble de villes : routes, trajets, missions,
covoitureurs, contrats, dépanneuse et pilotes IA restent à l'intérieur.
"""

REGIONS = {
    "france-benelux": {
        "label": "France et Benelux",
        "nodes": ["PAR", "LIL", "BRU", "AMS", "COL", "STR", "LYO", "CLF", "BOR", "TOU", "MAR", "NCE"],
    },
    "alpes": {
        "label": "Suisse, Italie et Autriche",
        "nodes": ["LYO", "GVA", "ZUR", "STR", "STU", "MUN", "VIE", "LJU", "ZAG", "VEN", "MIL", "TUR", "NCE", "ROM"],
    },
    "grand-nord": {
        "label": "Allemagne du Nord, Scandinavie et pays baltes",
        "nodes": ["HAM", "BER", "CPH", "OSL", "GOT", "STO", "HEL", "TAL", "RIG", "VIL", "GDN", "WAR", "SPB"],
    },
    "balkans": {
        "label": "Hongrie, Balkans, Grèce et Turquie",
        "nodes": ["VIE", "BRA", "BUD", "LJU", "ZAG", "BEL", "SJJ", "TIR", "SKP", "ATH", "SOF", "BUC", "IST", "ANK"],
    },
    # Toute l'Europe jusqu'à Moscou, sans l'Oural ni la Sibérie. Trop grande pour générer
    # toutes les paires : seulement les villes à 3 étapes et 1 100 km au plus l'une de
    # l'autre, et pas de trajets du jeu classique (certains dépassent 1 800 km).
    "europe": {
        "label": "Toute l'Europe, de Lisbonne à Moscou",
        "max_hops": 3,
        "max_km": 1100,
        "own_deck": True,
        # Tirage local : un trajet pioché touche une ville à moins de 250 unités de carte
        # (environ Paris-Berlin) du pilote. Sinon on pioche Riga-Minsk depuis Lisbonne.
        "draw_radius": 250,
        "nodes": [
            "LIS", "OPO", "MAD", "SEV", "VAL", "BCN", "BIL", "BOR", "TOU", "CLF", "PAR", "LIL", "BRU", "AMS",
            "LYO", "MAR", "NCE", "STR", "GVA", "ZUR", "MIL", "TUR", "VEN", "ROM", "NAP", "DUB", "MAN", "GLA",
            "LON", "COL", "FRA", "STU", "MUN", "PRG", "VIE", "HAM", "BER", "CPH", "OSL", "GOT", "STO", "HEL",
            "TAL", "RIG", "VIL", "GDN", "WAR", "KRA", "BRA", "BUD", "LJU", "ZAG", "BEL", "SJJ", "TIR", "SKP",
            "ATH", "SOF", "BUC", "IST", "ANK", "CHS", "ODS", "KYI", "MIN", "MOS", "SPB", "VLG", "TVE", "YAR",
            "VOR", "ROS",
        ],
    },
}


def region_nodes(region_id):
    region = REGIONS.get(region_id or "")
    return frozenset(region["nodes"]) if region else None
