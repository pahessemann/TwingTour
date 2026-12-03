"""Rivaux de carrière : une personnalité de conduite et quelques répliques.

Les réglages de conduite (« params ») s'ajoutent au niveau du bot, uniquement dans
les épreuves de carrière. Les parties classiques gardent les bots standards.
"""

RIVALS = {
    "Mamie Rallye": {
        "style": "La prudente",
        "trait": "Fait le plein bien avant la réserve, boude l'autoroute et file au garage au moindre bruit.",
        "params": {
            "road_weight": {"autoroute": 1.3, "nationale": 1.0, "departementale": 1.3},
            "refuel_early": 16,
            "reserve_margin": 6,
            "repair_at": 55,
        },
        "lines": {
            "intro": "J'ai mon thermos et ma carte Michelin de 1987. On ne double pas une dame.",
            "win": "Doucement mais sûrement, mon petit. La prochaine fois, fais le plein avant de partir.",
            "lose": "Bravo ! Tu conduis presque aussi bien que feu mon Raymond.",
        },
    },
    "Jojo Diesel": {
        "style": "La tête brûlée",
        "trait": "Autoroute à fond et plein au dernier moment : il finit souvent sur la dépanneuse.",
        "params": {
            "road_weight": {"autoroute": 0.85, "nationale": 1.2, "departementale": 1.6},
            "refuel_at": 6,
            "repair_at": 15,
        },
        "lines": {
            "intro": "La jauge ? Elle ment tout le temps. Pied au plancher !",
            "win": "Qui a dit que la réserve, c'était pour les faibles ?",
            "lose": "J'étais devant… jusqu'à la panne sèche. Encore.",
        },
    },
    "Lulu Clignotant": {
        "style": "L'indécise",
        "trait": "Change d'itinéraire à chaque carrefour : imprévisible, parfois géniale, souvent perdue.",
        "params": {"noise": 0.35},
        "lines": {
            "intro": "À gauche ? Non, à droite. Enfin… on verra au rond-point.",
            "win": "J'ai pris le mauvais chemin, et c'était le bon !",
            "lose": "J'ai mis le clignotant trop tôt. Ou trop tard.",
        },
    },
    "Riri Rétro": {
        "style": "Le nostalgique",
        "trait": "Fuit l'autoroute et adore les départementales : lent, mais il connaît chaque village.",
        "params": {"road_weight": {"autoroute": 1.35, "nationale": 1.1, "departementale": 1.15}},
        "lines": {
            "intro": "Les autoroutes, c'est pour les pressés. Moi, je visite.",
            "win": "Les vieilles routes ont toujours le dernier mot.",
            "lose": "Tu as vu du pays, toi aussi. Chapeau.",
        },
    },
    "Bébert Bouchon": {
        "style": "Le roi de la nationale",
        "trait": "Ne jure que par les nationales, gratuites et roulantes, et repousse le garage pour garder ses pièces.",
        "params": {"road_weight": {"autoroute": 1.3, "nationale": 1.0, "departementale": 1.4}, "repair_at": 25},
        "lines": {
            "intro": "Un péage ? Jamais payé un péage de ma vie.",
            "win": "La nationale, ça passe toujours. Même un jour de grève.",
            "lose": "J'étais coincé dans un bouchon. Évidemment.",
        },
    },
    "Titi Turbo": {
        "style": "Le stratège",
        "trait": "Planifie ses trajets, chasse les covoitureurs et vise les longs trajets qui rapportent gros.",
        "params": {"road_weight": {"autoroute": 0.9, "nationale": 1.15, "departementale": 1.45}, "long_trips": 2},
        "lines": {
            "intro": "J'ai déjà calculé ton itinéraire. Le mien est plus court.",
            "win": "Comme prévu. Reviens quand tu auras un vrai moteur.",
            "lose": "Impossible… J'avais tout calculé. Revanche, tout de suite.",
        },
    },
    "Gégé": {
        "style": "Le routier",
        "trait": "Trente ans de camion : autoroute, plein régulier, jamais un détour.",
        "params": {"road_weight": {"autoroute": 0.9, "nationale": 1.15, "departementale": 1.6}, "reserve_margin": 4},
        "lines": {
            "intro": "Moi, je roule de nuit et je m'arrête à l'aire. Toujours la même.",
            "win": "Pas de détour, pas de surprise. C'est ça, le métier.",
            "lose": "T'as de la route dans les jambes, toi. Respect.",
        },
    },
    "Nanou Nationale": {
        "style": "La flâneuse",
        "trait": "Aime les nationales et s'arrête dans chaque ville pour rendre service.",
        "params": {"road_weight": {"autoroute": 1.25, "nationale": 0.95, "departementale": 1.3}, "noise": 0.2},
        "lines": {
            "intro": "On n'est pas pressés, si ? Il y a de si jolis villages.",
            "win": "Comme quoi, prendre son temps, ça paye.",
            "lose": "Tu as filé si vite ! Tu as au moins goûté les spécialités ?",
        },
    },
    "Coco Capot": {
        "style": "La mécano",
        "trait": "Répare dès la première rayure et n'a pas peur des routes de montagne.",
        "params": {"road_weight": {"autoroute": 1.1, "nationale": 1.0, "departementale": 1.15}, "repair_at": 70},
        "lines": {
            "intro": "J'ai une clé de 12 dans la boîte à gants. Et une de rechange.",
            "win": "Une voiture bien entretenue, ça monte tous les cols.",
            "lose": "Ta Twingo tient le coup. Qui te l'a révisée ?",
        },
    },
    "Dédé Démarreur": {
        "style": "Le diesel froid",
        "trait": "Démarre lentement, ne tombe jamais en panne : il refait le plein très tôt.",
        "params": {"refuel_early": 18, "reserve_margin": 8, "noise": 0.15},
        "lines": {
            "intro": "Laisse-moi chauffer le moteur. Après, je ne m'arrête plus.",
            "win": "Lent au démarrage, mais toujours à l'arrivée.",
            "lose": "Le moteur n'était pas encore chaud, voilà tout.",
        },
    },
    "Heidi Lacets": {
        "style": "La reine des cols",
        "trait": "Championne des Alpes : avale les départementales et connaît chaque épingle.",
        "params": {"road_weight": {"autoroute": 1.05, "nationale": 1.0, "departementale": 1.1}, "repair_at": 45, "long_trips": 2},
        "lines": {
            "intro": "Ici, la montagne choisit ses champions. Elle m'a choisie.",
            "win": "Les virages en épingle, ça ne s'apprend pas en ville.",
            "lose": "Tu as dompté mes cols. La couronne est à toi.",
        },
    },
    "Olaf Verglas": {
        "style": "Le roi du verglas",
        "trait": "Champion du Grand Nord : longues étapes, réservoir toujours plein.",
        "params": {"road_weight": {"autoroute": 0.9, "nationale": 1.1, "departementale": 1.5}, "refuel_early": 16},
        "lines": {
            "intro": "Moins vingt dehors. Parfait pour rouler.",
            "win": "Le Nord ne pardonne pas. Moi non plus.",
            "lose": "Tu as tenu le froid. Le Nord t'appartient.",
        },
    },
    "Dragan Nitro": {
        "style": "Le casse-cou",
        "trait": "Champion des Balkans : stratège, il ose les longs trajets et les routes de montagne.",
        "params": {"road_weight": {"autoroute": 0.95, "nationale": 1.05, "departementale": 1.3}, "long_trips": 2},
        "lines": {
            "intro": "Entre Belgrade et Istanbul, personne ne me double.",
            "win": "Les Balkans, c'est mon jardin.",
            "lose": "Personne ne m'avait battu ici. Tu as du cran.",
        },
    },
    "Baronne Bitume": {
        "style": "La légende",
        "trait": "Championne d'Europe en titre : parfaite stratège, elle ne laisse rien au hasard.",
        "params": {"road_weight": {"autoroute": 0.95, "nationale": 1.1, "departementale": 1.4}, "long_trips": 2, "reserve_margin": 2},
        "lines": {
            "intro": "De Lisbonne à Moscou, j'ai tout gagné. Toi, tu viens d'où ?",
            "win": "Belle tentative. Revenez quand vous aurez vu toute l'Europe.",
            "lose": "Paris-Moscou en Twingo… Chapeau bas, champion d'Europe.",
        },
    },
}


def driving_params(name):
    """Réglages de conduite à ajouter aux paramètres du niveau du bot."""
    return dict(RIVALS.get(name or "", {}).get("params", {}))


def profile(name):
    """Fiche publique d'un rival (sans les réglages internes)."""
    rival = RIVALS.get(name or "")
    if not rival:
        return {"style": "", "trait": "", "lines": {}}
    return {"style": rival["style"], "trait": rival["trait"], "lines": dict(rival["lines"])}
