"""Simulateur d'équilibrage EuroTwingo.

Des pilotes IA jouent des parties complètes dans une base SQLite jetable, avec
exactement les mêmes règles que les humains. Le script produit un rapport
Markdown (docs/balance-report.md par défaut).

    python tools/simulate_balance.py --games 120 --seed 7
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import random
import statistics
import sys
import tempfile
import time
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.database.db import Database  # noqa: E402
from backend.services import bot_service  # noqa: E402
from backend.services import session_service as sessions  # noqa: E402
from backend.services.auth_service import register  # noqa: E402
from backend.services.seed_service import CAPITAL_NODE_IDS  # noqa: E402

ORIGINAL = {"target": sessions.VICTORY_TARGET, "broke_tow_fuel": sessions.BROKE_TOW_FUEL_LITERS}

# Variantes testées sans toucher au code du jeu : le simulateur remplace
# temporairement l'objectif de points pour mesurer son effet.
VARIANTS = {
    "actuel": {"label": f"Règles actuelles (objectif {sessions.VICTORY_TARGET} PV)"},
    "objectif-40": {"label": "Objectif 40 PV", "target": 40},
    "objectif-60": {"label": "Objectif 60 PV", "target": 60},
    "depanneuse-plein": {"label": "Dépanneuse à crédit avec plein complet (−2 PV seulement)", "broke_tow_fuel": 35},
}


def apply_variant(config):
    sessions.VICTORY_TARGET = config.get("target", ORIGINAL["target"])
    sessions.BROKE_TOW_FUEL_LITERS = config.get("broke_tow_fuel", ORIGINAL["broke_tow_fuel"])


TABLES = [
    ["normal", "normal"],
    ["facile", "expert"],
    ["normal", "expert"],
    ["facile", "normal", "expert"],
    ["normal", "normal", "normal"],
    ["facile", "normal", "normal", "expert"],
    ["expert", "expert", "expert", "expert"],
]


def simulate_game(conn, host_id, levels, mode, rng, max_rounds):
    levels = rng.sample(levels, len(levels))
    created = sessions.create_session(conn, host_id, "Simulation", max_players=len(levels), game_mode=mode)
    code, session_id = created["code"], created["id"]
    sessions.select_spawn(conn, host_id, code, rng.choice(sorted(CAPITAL_NODE_IDS)))
    conn.execute("UPDATE session_players SET bot_level = ? WHERE session_id = ? AND user_id = ?", (levels[0], session_id, host_id))
    for level in levels[1:]:
        bot_service.add_bot(conn, host_id, code, level, rng)
    sessions.start_session(conn, host_id, code)

    stats = defaultdict(dict)
    seats = [row["user_id"] for row in conn.execute("SELECT user_id FROM session_players WHERE session_id = ? ORDER BY joined_at, user_id", (session_id,))]
    closing_round = None
    for _ in range(max_rounds * len(seats) + 10):
        row = sessions._session_row(conn, code)
        if row["status"] == "finished" or row["round_number"] > max_rounds:
            break
        if row["status"] == "closing" and closing_round is None:
            closing_round = row["round_number"]
        user_id = row["current_turn_user_id"]
        me = conn.execute("SELECT coins, fuel, repairs_needed FROM session_players WHERE session_id = ? AND user_id = ?", (session_id, user_id)).fetchone()
        player_stats = stats[user_id]
        player_stats["broke_turns"] = player_stats.get("broke_turns", 0) + (me["coins"] < 25)
        player_stats["broken_turns"] = player_stats.get("broken_turns", 0) + bool(me["repairs_needed"])
        if not bot_service.play_bot_turn(conn, code, rng, player_stats):
            break

    row = sessions._session_row(conn, code)
    players = []
    for seat, player in enumerate(conn.execute("SELECT * FROM session_players WHERE session_id = ? ORDER BY joined_at, user_id", (session_id,)).fetchall()):
        players.append({
            "user_id": player["user_id"],
            "seat": seat,
            "level": player["bot_level"],
            "spawn": player["spawn_node_id"],
            "vp": player["victory_points"],
            "trajets": player["completed_trajets"],
            "coins": player["coins"],
            "durability": player["durability"],
            "distance": player["distance_km"],
            "stats": dict(stats[player["user_id"]]),
        })
    standings = sessions._loads(row["final_standings_json"], "[]")
    rank = {item["user_id"]: index for index, item in enumerate(standings)}
    scores = {item["user_id"]: item["final_score"] for item in standings}
    for player in players:
        player["rank"] = rank.get(player["user_id"])
        player["score"] = scores.get(player["user_id"], player["vp"])
        player["won"] = player["rank"] == 0
    return {
        "levels": levels,
        "finished": row["status"] == "finished",
        "rounds": row["round_number"],
        "closing_round": closing_round,
        "players": players,
    }


def mean(values):
    values = list(values)
    return statistics.mean(values) if values else 0


def pct(part, total):
    return f"{100 * part / total:.0f} %" if total else "-"


def summary_row(name, games):
    players = [player for game in games for player in game["players"]]
    finished = [game for game in games if game["finished"]]
    rounds = f"{mean(g['rounds'] for g in finished):.0f}" if finished else "-"
    rates = []
    for level in ("facile", "normal", "expert"):
        group = [p for p in players if p["level"] == level]
        rates.append(pct(sum(p["won"] for p in group), len(group)))
    return (
        f"| {VARIANTS[name]['label']} | {pct(len(finished), len(games))} | {rounds} | {' / '.join(rates)} "
        f"| {mean(p['vp'] / max(1, g['rounds']) for g in games for p in g['players']):.2f} | {mean(p['trajets'] for p in players):.1f} | {mean(p['stats'].get('tows', 0) for p in players):.1f} "
        f"| {mean(p['stats'].get('missions', 0) + p['stats'].get('locked_turns', 0) for p in players):.1f} | {mean(p['coins'] for p in players):.0f} |"
    )


def build_report(games, args, elapsed, title=None):
    lines = [
        f"## {title}" if title else "# Rapport d'équilibrage EuroTwingo",
        "",
        f"{len(games)} parties simulées entre pilotes IA, mode {args.mode}, graine {args.seed}, plafond {args.max_rounds} manches, {elapsed:.0f} s de calcul.",
        "",
        "### Durée des parties",
        "",
    ]
    finished = [game for game in games if game["finished"]]
    lines.append(f"- Parties terminées : {len(finished)} / {len(games)} ({pct(len(finished), len(games))}).")
    if finished:
        rounds = sorted(game["rounds"] for game in finished)
        lines.append(f"- Manches jusqu'à la fin : moyenne {mean(rounds):.1f}, médiane {statistics.median(rounds)}, min {rounds[0]}, max {rounds[-1]}.")
    by_size = defaultdict(list)
    for game in finished:
        by_size[len(game["players"])].append(game["rounds"])
    for size in sorted(by_size):
        lines.append(f"- {size} joueurs : {mean(by_size[size]):.1f} manches en moyenne.")

    players = [player for game in games for player in game["players"]]
    lines += ["", "### Niveaux d'IA", "", "| Niveau | Parties | Victoires | Score final | PV | Trajets | Remorquages | Tours en panne | Tours fauché |", "|---|---|---|---|---|---|---|---|---|"]
    for level in ("facile", "normal", "expert"):
        group = [player for player in players if player["level"] == level]
        if not group:
            continue
        lines.append(
            f"| {level} | {len(group)} | {pct(sum(p['won'] for p in group), len(group))} | {mean(p['score'] for p in group):.0f} | {mean(p['vp'] for p in group):.0f} "
            f"| {mean(p['trajets'] for p in group):.1f} | {mean(p['stats'].get('tows', 0) for p in group):.1f} | {mean(p['stats'].get('broken_turns', 0) for p in group):.1f} "
            f"| {mean(p['stats'].get('broke_turns', 0) for p in group):.1f} |"
        )

    lines += ["", "### Ordre de jeu", "", "Victoires selon la place autour de la table, à niveau égal (tables homogènes uniquement).", "", "| Place | Parties | Victoires |", "|---|---|---|"]
    homogeneous = [game for game in finished if len(set(game["levels"])) == 1]
    for seat in range(4):
        group = [player for game in homogeneous for player in game["players"] if player["seat"] == seat]
        if group:
            lines.append(f"| {seat + 1} | {len(group)} | {pct(sum(p['won'] for p in group), len(group))} |")

    lines += ["", "### Sources de points de victoire", ""]
    total_vp = sum(player["vp"] for player in players) or 1
    sources = Counter()
    for player in players:
        for key in ("vp_trajets", "vp_carpool", "vp_contracts"):
            sources[key] += player["stats"].get(key, 0)
    other = total_vp - sum(sources.values())
    labels = {"vp_trajets": "Trajets", "vp_carpool": "Covoiturage", "vp_contracts": "Contrats publics"}
    for key, label in labels.items():
        lines.append(f"- {label} : {pct(sources[key], total_vp)}")
    lines.append(f"- Missions, cartes et événements : {pct(max(0, other), total_vp)}")
    short = sum(player["stats"].get("trajets_court", 0) for player in players)
    long = sum(player["stats"].get("trajets_long", 0) for player in players)
    lines.append(f"- Trajets bouclés : {short} courts, {long} longs.")

    lines += ["", "### Économie (moyenne par joueur et par partie)", ""]
    for key, label in [
        ("coins_fuel", "Pièces dépensées en carburant"),
        ("coins_repairs", "Pièces dépensées au garage"),
        ("coins_tow", "Pièces payées en remorquage"),
        ("tows_broke", "Remorquages à crédit (fauché)"),
        ("vp_tow_penalty", "PV perdus en remorquage"),
        ("refuels", "Pleins"),
        ("repairs", "Réparations"),
        ("missions", "Missions jouées"),
        ("carpool_delivered", "Covoitureurs déposés"),
        ("contracts", "Contrats remportés"),
        ("draws", "Pioches de trajets"),
    ]:
        lines.append(f"- {label} : {mean(p['stats'].get(key, 0) for p in players):.1f}")
    lines.append(f"- Pièces en fin de partie : {mean(p['coins'] for p in players):.0f} (départ {sessions.STARTING_SESSION_COINS}).")
    lines.append(f"- Durabilité en fin de partie : {mean(p['durability'] for p in players):.0f} / {sessions.MAX_DURABILITY}.")

    spawn_groups = defaultdict(list)
    for game in homogeneous:
        for player in game["players"]:
            spawn_groups[player["spawn"]].append(player)
    lines += ["", "### Capitales de départ", "", "Tables homogènes, capitales avec au moins 4 départs.", "", "| Départ | Parties | Victoires | Score moyen |", "|---|---|---|---|"]
    for spawn, group in sorted(spawn_groups.items(), key=lambda item: -mean(p["score"] for p in item[1])):
        if len(group) >= 4:
            lines.append(f"| {spawn} | {len(group)} | {pct(sum(p['won'] for p in group), len(group))} | {mean(p['score'] for p in group):.0f} |")

    errors = Counter()
    stuck = Counter()
    for player in players:
        errors.update(player["stats"].get("error_messages", {}))
        for key, value in player["stats"].items():
            if key.startswith("stuck_"):
                stuck[key[6:]] += value
    lines += ["", "### Robustesse", ""]
    lines.append(f"- Actions refusées par le moteur : {sum(errors.values())}.")
    for message, count in errors.most_common(8):
        lines.append(f"  - {count} × {message}")
    lines.append(f"- Tours bloqués sans mouvement possible : {dict(stuck) or 0}.")
    return "\n".join(lines) + "\n"


def run_variant(name, game_count, seed, mode, max_rounds):
    apply_variant(VARIANTS[name])
    rng = random.Random(seed)
    random.seed(seed)
    started = time.time()
    games = []
    with tempfile.TemporaryDirectory() as folder:
        db = Database(Path(folder) / "balance.sqlite")
        db.init()
        with db.session() as conn:
            host_id = register(conn, "simulateur@bots.eurotwingo.local", "simulation-only", "Simulateur")["user"]["id"]
        for index in range(game_count):
            with db.session() as conn:
                games.append(simulate_game(conn, host_id, TABLES[index % len(TABLES)], mode, rng, max_rounds))
            if (index + 1) % 7 == 0:
                print(f"{name} : {index + 1}/{game_count} parties", flush=True)
        bot_service._graph_cache.clear()
    return name, games, time.time() - started


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--games", type=int, default=105)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--mode", choices=["classic", "tour_europe"], default="classic")
    parser.add_argument("--max-rounds", type=int, default=90)
    parser.add_argument("--variants", default="actuel,depanneuse-plein,objectif-40,objectif-60", help="liste séparée par des virgules parmi " + ", ".join(VARIANTS))
    parser.add_argument("--out", default=str(ROOT / "docs" / "balance-report.md"))
    args = parser.parse_args()

    names = [item.strip() for item in args.variants.split(",") if item.strip()]
    with ProcessPoolExecutor(max_workers=len(names)) as pool:
        outcomes = list(pool.map(run_variant, names, [args.games] * len(names), [args.seed] * len(names), [args.mode] * len(names), [args.max_rounds] * len(names)))
    results = {name: games for name, games, _ in outcomes}
    timings = {name: elapsed for name, _, elapsed in outcomes}

    lines = [
        "# Rapport d'équilibrage EuroTwingo",
        "",
        "Parties jouées de bout en bout par les pilotes IA, avec les vraies règles du serveur.",
        "Régénérer : python tools/simulate_balance.py --games N --seed S (ou make balance).",
        "",
        "| Réglage | Parties finies | Manches | Victoires facile / normal / expert | PV par manche | Trajets bouclés | Remorquages | Tours en mission | Pièces finales |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    lines += [summary_row(name, games) for name, games in results.items()]
    report = "\n".join(lines) + "\n\n" + "\n".join(build_report(games, args, timings[name], VARIANTS[name]["label"]) for name, games in results.items())
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
