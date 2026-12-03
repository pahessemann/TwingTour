"""Calibrage des épreuves de carrière au simulateur.

Le siège du joueur est confié à une IA (moitié « normal », moitié « expert ») et
chaque épreuve est jouée plusieurs fois, avec différents niveaux de garage. Le
rapport donne la durée, le taux de victoire, les étoiles et l'argent gagné.

    python tools/calibrate_career.py --games 24 --garages aucun,complet
"""
import argparse
import json
import random
import statistics
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.database.db import Database  # noqa: E402
from backend.services import bot_service, career_service  # noqa: E402
from backend.services import session_service as sessions  # noqa: E402
from backend.services.auth_service import register  # noqa: E402

GARAGES = {
    "aucun": {},
    "moitie": {"reservoir": 2, "carrosserie": 1, "moteur": 1, "tirelire": 1},
    "complet": {"reservoir": 3, "carrosserie": 2, "moteur": 2, "tirelire": 2},
}


def play_event(event_id, games, garage="aucun", cap=80):
    results = []
    with tempfile.TemporaryDirectory() as folder:
        db = Database(Path(folder) / "career.sqlite")
        db.init()
        for index in range(games):
            level = "normal" if index % 2 else "expert"
            random.seed(index * 7 + 1)
            rng = random.Random(index)
            with db.session() as conn:
                user_id = register(conn, f"calibrage-{index}@bots.eurotwingo.local", "simulation-only", "Pilote")["user"]["id"]
                for event in career_service.EVENTS:
                    conn.execute(
                        "INSERT OR IGNORE INTO career_progress (user_id, event_id, best_stars, plays) VALUES (?, ?, 0, 0)",
                        (user_id, event["id"]),
                    )
                conn.execute(
                    "INSERT OR REPLACE INTO career_profile (user_id, coins, upgrades_json) VALUES (?, 0, ?)",
                    (user_id, json.dumps(GARAGES[garage])),
                )
                # Toutes les épreuves débloquées, sans étoile acquise (pour mesurer les primes d'une 1re course).
                career_service._unlocked = lambda event, progress: True
                started = career_service.start_event(conn, user_id, event_id, rng)
                code, session_id = started["code"], started["id"]
                conn.execute(
                    "UPDATE session_players SET bot_level = ? WHERE session_id = ? AND user_id = ?",
                    (level, session_id, user_id),
                )
                for _ in range(cap * 3 + 5):
                    row = sessions._session_row(conn, code)
                    if row["status"] == "finished" or row["round_number"] > cap:
                        break
                    bot_service.play_bot_turn(conn, code, rng, {})
                row = sessions._session_row(conn, code)
                standings = sessions._loads(row["final_standings_json"], "[]")
                me = conn.execute(
                    "SELECT tow_count, durability FROM session_players WHERE session_id = ? AND user_id = ?",
                    (session_id, user_id),
                ).fetchone()
                won = bool(standings) and standings[0]["user_id"] == user_id
                # Le siège est tenu par une IA : on recalcule étoiles et prime comme pour un humain.
                stars = 0
                if won:
                    for star in career_service.EVENTS_BY_ID[event_id]["stars"]:
                        if star["kind"] == "win":
                            stars += 1
                        elif star["kind"] == "rounds":
                            stars += row["round_number"] <= star["max_rounds"]
                        elif star["kind"] == "no_tow":
                            stars += int(me["tow_count"] or 0) == 0
                        elif star["kind"] == "durability":
                            stars += int(me["durability"]) >= star["min"]
                reward = career_service.REWARD_PARTICIPATION + career_service.REWARD_WIN * won + career_service.REWARD_NEW_STAR * stars
                results.append({
                    "level": level,
                    "finished": row["status"] == "finished",
                    "rounds": row["round_number"],
                    "won": won,
                    "stars": stars,
                    "reward": reward,
                })
    return (event_id, garage), results


def pct(values):
    values = list(values)
    return f"{100 * sum(values) / len(values):.0f} %" if values else "-"


def event_row(event, results):
    wins = [item for item in results if item["won"]]
    threshold = next((star["max_rounds"] for star in event["stars"] if star["kind"] == "rounds"), "-")
    return (
        f"| {event['number']}. {event['title']} | {pct(item['finished'] for item in results)} "
        f"| {statistics.median(item['rounds'] for item in results)} "
        f"| {pct(item['won'] for item in results if item['level'] == 'normal')} / {pct(item['won'] for item in results if item['level'] == 'expert')} "
        f"| {statistics.median(item['rounds'] for item in wins) if wins else '-'} | {threshold} "
        f"| {statistics.mean(item['stars'] for item in results):.1f} | {statistics.mean(item['reward'] for item in results):.0f} |"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--games", type=int, default=24)
    parser.add_argument("--garages", default="aucun,complet", help="niveaux de garage comparés : " + ", ".join(GARAGES))
    parser.add_argument("--out", default=str(ROOT / "docs" / "career-calibration.md"))
    args = parser.parse_args()
    ids = [event["id"] for event in career_service.EVENTS]
    garages = [item.strip() for item in args.garages.split(",") if item.strip()]
    jobs = [(event_id, garage) for garage in garages for event_id in ids]
    with ProcessPoolExecutor(max_workers=min(10, len(jobs))) as pool:
        outcomes = dict(pool.map(play_event, [job[0] for job in jobs], [args.games] * len(jobs), [job[1] for job in jobs]))
    lines = [
        "# Calibrage des épreuves de carrière",
        "",
        f"{args.games} courses par épreuve et par garage ; le siège du joueur est tenu par une IA (moitié normale, moitié experte).",
        "L'argent gagné correspond à une première course (étoiles nouvelles). Régénérer : python tools/calibrate_career.py --games N",
    ]
    for garage in garages:
        lines += [
            "",
            f"## Garage : {garage} {json.dumps(GARAGES[garage], ensure_ascii=False) if GARAGES[garage] else ''}",
            "",
            "| Épreuve | Courses finies | Manches (médiane) | Victoire joueur normal / expert | Manches des victoires (médiane) | Seuil 2e étoile | Étoiles moyennes | Argent gagné (moyenne) |",
            "|---|---|---|---|---|---|---|---|",
        ]
        lines += [event_row(event, outcomes[(event["id"], garage)]) for event in career_service.EVENTS]
    report = "\n".join(lines) + "\n"
    Path(args.out).write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
