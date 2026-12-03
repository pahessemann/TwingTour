"""Computer-controlled drivers (bots) for EuroTwingo sessions.

Bots are regular users flagged on session_players.bot_level. They play with the
same service functions as humans, so they follow exactly the same rules. A bot
turn is triggered by the polling of a human member (one bot turn per poll), or
directly by the balance simulator (tools/simulate_balance.py).
"""
import heapq
import json
import random
import secrets

from backend.models.errors import ApiError
from backend.services.card_service import get_starting_trajet_choices
from backend.services.map_service import get_board_routes
from backend.services.seed_service import CAPITAL_NODE_IDS, SKINS
from backend.services import rivals
from backend.services import session_service as sessions


BOT_LEVELS = {
    "facile": {"label": "Facile", "noise": 0.35, "refuel_at": 9, "repair_at": 25, "carpool": False, "missions": False, "money_aware": False, "long_trips": 0, "planner": False, "hunt_carpool": False, "reserve_aware": False},
    "normal": {"label": "Normal", "noise": 0.1, "refuel_at": 13, "repair_at": 40, "carpool": True, "missions": True, "money_aware": True, "long_trips": 1, "planner": False, "hunt_carpool": False, "reserve_aware": True},
    "expert": {"label": "Expert", "noise": 0.0, "refuel_at": 11, "repair_at": 32, "carpool": True, "missions": True, "money_aware": True, "long_trips": 1, "planner": True, "hunt_carpool": True, "reserve_aware": True},
}
BOT_NAMES = ["Gégé", "Mamie Rallye", "Jojo Diesel", "Lulu Clignotant", "Riri Rétro", "Nanou Nationale", "Bébert Bouchon", "Titi Turbo", "Coco Capot", "Dédé Démarreur"]
BOT_EMAIL_DOMAIN = "bots.eurotwingo.local"
ROAD_WEIGHT = {"autoroute": 1.0, "nationale": 1.15, "departementale": 1.45}

_graph_cache = {}


def normalize_level(level):
    return level if level in BOT_LEVELS else "normal"


def _graph(conn):
    key = id(conn)
    cached = _graph_cache.get("routes")
    if cached is None:
        cached = get_board_routes(conn)
        _graph_cache["routes"] = cached
    adjacency = {}
    for route in cached:
        for a, b in ((route["from_node_id"], route["to_node_id"]), (route["to_node_id"], route["from_node_id"])):
            adjacency.setdefault(a, []).append((b, route))
    return cached, adjacency


def _route_by_id(conn, route_id):
    routes, _ = _graph(conn)
    return next((route for route in routes if route["id"] == route_id), None)


def _edge_cost(route, params, coins):
    per_case = route["per_case"]
    cost = route["case_count"] * params.get("road_weight", ROAD_WEIGHT).get(route["road_type"], 1.2)
    if int(per_case.get("coins", 0)) * route["case_count"] * params.get("toll_multiplier", 1) > coins:
        return cost + 1000
    if params["money_aware"]:
        toll = int(per_case.get("coins", 0)) * route["case_count"] * params.get("toll_multiplier", 1)
        if coins < 60:
            cost += toll / 6
        else:
            cost += toll / 30
        cost += int(per_case.get("durability", 0)) * route["case_count"] / 25
    return cost


def _shortest(conn, start, goals, params, coins, rng, allowed=None):
    """Dijkstra from a city to the nearest goal. Returns (cost, [(route, next_node), ...])."""
    _, adjacency = _graph(conn)
    goals = set(goals)
    if not goals:
        return None
    best = {start: 0.0}
    previous = {}
    heap = [(0.0, start)]
    while heap:
        cost, node = heapq.heappop(heap)
        if node in goals:
            path = []
            while node in previous:
                prev, route = previous[node]
                path.append((route, node))
                node = prev
            return cost, list(reversed(path))
        if cost > best.get(node, float("inf")):
            continue
        for neighbor, route in adjacency.get(node, []):
            if params.get("region") and neighbor not in params["region"]:
                continue
            if route["road_type"] in params.get("banned_roads", ()):
                continue
            if allowed is not None and neighbor not in allowed and neighbor not in goals:
                continue
            edge = _edge_cost(route, params, coins)
            if params["noise"]:
                edge *= 1 + rng.random() * params["noise"]
            candidate = cost + edge
            if candidate < best.get(neighbor, float("inf")):
                best[neighbor] = candidate
                previous[neighbor] = (node, route)
                heapq.heappush(heap, (candidate, neighbor))
    return None


# ---------------------------------------------------------------------------
# Lobby management


def _bot_user(conn, name):
    from backend.services.auth_service import register

    busy = {
        row["user_id"]
        for row in conn.execute(
            """
            SELECT session_players.user_id FROM session_players
            JOIN game_sessions ON game_sessions.id = session_players.session_id
            WHERE game_sessions.status IN ('lobby', 'active', 'closing')
            """
        ).fetchall()
    }
    for row in conn.execute("SELECT id FROM users WHERE email LIKE ? AND display_name = ?", (f"%@{BOT_EMAIL_DOMAIN}", name)).fetchall():
        if row["id"] not in busy:
            return row["id"]
    result = register(conn, f"bot-{secrets.token_hex(6)}@{BOT_EMAIL_DOMAIN}", secrets.token_urlsafe(24), name)
    return result["user"]["id"]


def _give_skin(conn, user_id, rng):
    from backend.services.skin_service import equip_skin

    slug = rng.choice([skin["slug"] for skin in SKINS])
    skin = conn.execute("SELECT id FROM skins WHERE slug = ?", (slug,)).fetchone()
    if not skin:
        return
    owned = conn.execute("SELECT 1 FROM inventory WHERE user_id = ? AND item_type = 'skin' AND item_id = ?", (user_id, skin["id"])).fetchone()
    if not owned:
        conn.execute("INSERT INTO inventory (user_id, item_type, item_id, status) VALUES (?, 'skin', ?, 'unlocked')", (user_id, skin["id"]))
    try:
        equip_skin(conn, user_id, slug)
    except ApiError:
        pass


def add_bot(conn, host_user_id, code, level="normal", rng=None, name=None, spawn=None):
    rng = rng or random.Random()
    level = normalize_level(level)
    session = sessions.get_session_or_error(conn, host_user_id, code)
    if session["created_by_user_id"] != host_user_id:
        raise ApiError(403, "Seul l'hôte peut ajouter des pilotes IA.")
    if session["status"] != "lobby":
        raise ApiError(400, "Les pilotes IA s'ajoutent avant le lancement de la partie.")
    players = conn.execute(
        "SELECT session_players.user_id, users.display_name, session_players.spawn_node_id FROM session_players JOIN users ON users.id = session_players.user_id WHERE session_id = ?",
        (session["id"],),
    ).fetchall()
    if len(players) >= session["max_players"]:
        raise ApiError(400, "La partie est complète.")
    taken = {row["display_name"] for row in players}
    name = name or next((item for item in rng.sample(BOT_NAMES, len(BOT_NAMES)) if item not in taken), f"Pilote IA {len(players) + 1}")
    bot_id = _bot_user(conn, name)
    _give_skin(conn, bot_id, rng)
    sessions.join_session(conn, bot_id, code)
    used = {row["spawn_node_id"] for row in players}
    region = sessions._session_region(session)
    capitals = set(CAPITAL_NODE_IDS) & region if region else set(CAPITAL_NODE_IDS)
    spawn = spawn or rng.choice(sorted(capitals - used) or sorted(capitals))
    sessions.select_spawn(conn, bot_id, code, spawn)
    conn.execute(
        "UPDATE session_players SET bot_level = ?, is_ready = 1 WHERE session_id = ? AND user_id = ?",
        (level, session["id"], bot_id),
    )
    return sessions.serialize_session(conn, sessions._session_row(conn, code), host_user_id)


def remove_bot(conn, host_user_id, code, bot_user_id):
    session = sessions.get_session_or_error(conn, host_user_id, code)
    if session["created_by_user_id"] != host_user_id:
        raise ApiError(403, "Seul l'hôte peut retirer des pilotes IA.")
    if session["status"] != "lobby":
        raise ApiError(400, "Les pilotes IA se retirent avant le lancement de la partie.")
    row = conn.execute(
        "SELECT bot_level FROM session_players WHERE session_id = ? AND user_id = ?",
        (session["id"], int(bot_user_id)),
    ).fetchone()
    if not row or not row["bot_level"]:
        raise ApiError(404, "Pilote IA introuvable.")
    sessions.leave_session(conn, int(bot_user_id), code)
    return sessions.serialize_session(conn, sessions._session_row(conn, code), host_user_id)


# ---------------------------------------------------------------------------
# Turn logic


def _player(conn, session_id, user_id):
    row = sessions._membership(conn, session_id, user_id)
    return sessions._serialize_player(row) if row else None


def _city_state(conn, session_id, node_id):
    row = conn.execute("SELECT * FROM session_city_states WHERE session_id = ? AND node_id = ?", (session_id, node_id)).fetchone()
    return sessions._serialize_city_state(row) if row else None


def _active_trajets(conn, user_id, session_id):
    rows = conn.execute(
        """
        SELECT inventory.id AS inventory_id, trajets.city_ids_json, trajets.kind, trajets.distance_hint, inventory.visited_since_json
        FROM inventory
        JOIN cards ON cards.id = inventory.item_id
        JOIN trajets ON trajets.id = cards.trajet_id
        WHERE inventory.user_id = ? AND inventory.session_id = ? AND inventory.item_type = 'card'
          AND inventory.status = 'active' AND cards.type = 'trajet'
        """,
        (user_id, session_id),
    ).fetchall()
    return [
        {
            "inventory_id": row["inventory_id"],
            "cities": json.loads(row["city_ids_json"] or "[]"),
            "kind": row["kind"],
            "distance": row["distance_hint"],
            # Carrière : villes atteintes depuis la prise de la carte (None = toute la partie).
            "reached": set(json.loads(row["visited_since_json"])) if row["visited_since_json"] is not None else None,
        }
        for row in rows
    ]


def _stat(stats, key, amount=1):
    if stats is not None:
        stats[key] = stats.get(key, 0) + amount


def _trip_value(conn, start, row, params, rng):
    """Points per estimated case of travel, starting from a given city."""
    cities = set(json.loads(conn.execute("SELECT city_ids_json FROM trajets JOIN cards ON cards.trajet_id = trajets.id JOIN inventory ON inventory.item_id = cards.id WHERE inventory.id = ?", (row["inventory_id"],)).fetchone()[0] or "[]"))
    cost, here = 0.0, start
    cities.discard(here)
    while cities:
        found = _shortest(conn, here, cities, params, 999, rng)
        if not found or not found[1]:
            return 0
        cost += found[0]
        here = found[1][-1][1]
        cities.discard(here)
    points = max(5, min(30, round(row["distance_hint"] / 120)))
    return points / (cost + 2)


def _choose_starting(conn, bot_id, session, params, rng):
    choices = get_starting_trajet_choices(conn, bot_id, session["id"])
    if not choices:
        return
    rows = conn.execute(
        f"""
        SELECT inventory.id AS inventory_id, trajets.kind, trajets.distance_hint
        FROM inventory JOIN cards ON cards.id = inventory.item_id JOIN trajets ON trajets.id = cards.trajet_id
        WHERE inventory.id IN ({','.join('?' for _ in choices)})
        """,
        [choice["inventory_id"] if isinstance(choice, dict) or hasattr(choice, "keys") else choice for choice in choices],
    ).fetchall()
    if params.get("planner"):
        spawn = _player(conn, session["id"], bot_id)["current_node_id"]
        scored = sorted(rows, key=lambda row: -_trip_value(conn, spawn, row, params, rng))
        sessions.choose_starting_trajets(conn, bot_id, session["code"], [row["inventory_id"] for row in scored[:3]])
        return
    shorts = sorted([row for row in rows if row["kind"] != "long"], key=lambda row: row["distance_hint"])
    longs = sorted([row for row in rows if row["kind"] == "long"], key=lambda row: row["distance_hint"])
    picked = longs[: params["long_trips"]] + shorts
    if params["noise"] > 0.3:
        picked = rng.sample(list(rows), len(rows))
    picked = (picked + [row for row in rows if row not in picked])[:3]
    sessions.choose_starting_trajets(conn, bot_id, session["code"], [row["inventory_id"] for row in picked])


def prepare_bots_after_start(conn, code):
    session = sessions._session_row(conn, code)
    for row in conn.execute("SELECT user_id, bot_level FROM session_players WHERE session_id = ? AND bot_level IS NOT NULL", (session["id"],)).fetchall():
        try:
            _choose_starting(conn, row["user_id"], session, BOT_LEVELS[normalize_level(row["bot_level"])], random.Random())
        except ApiError:
            continue


def _complete_ready_trajets(conn, bot_id, session, player, stats):
    visited = set(player["visited_nodes"])
    for trajet in _active_trajets(conn, bot_id, session["id"]):
        if set(trajet["cities"]) <= (trajet["reached"] if trajet["reached"] is not None else visited):
            result = sessions.complete_session_trajet(conn, bot_id, session["code"], trajet["inventory_id"])
            _stat(stats, "trajets_" + ("long" if trajet["kind"] == "long" else "court"))
            _stat(stats, "vp_trajets", int(result.get("victory_points", 0)))


def _service_cities(conn, session_id, kind):
    feature = "station" if kind == "station" else "garage"
    rows = conn.execute("SELECT node_id FROM session_city_states WHERE session_id = ? AND feature_type = ?", (session_id, feature)).fetchall()
    cities = {row["node_id"] for row in rows} | set(CAPITAL_NODE_IDS)
    region = sessions._region_of(conn, session_id)
    return cities & region if region else cities


def _use_services(conn, bot_id, session, player, params, stats):
    if player["board_position"].get("kind") != "city":
        return player
    node = player["current_node_id"]
    state = _city_state(conn, session["id"], node) or {"feature_type": None, "feature_payload": {}}
    is_capital = node in CAPITAL_NODE_IDS
    payload = state.get("feature_payload") or {}
    if (is_capital or state["feature_type"] == "garage") and (player["repairs_needed"] or player["durability"] < params["repair_at"]):
        price = int(payload.get("repair_price", 26))
        reserve = 0 if player["repairs_needed"] or not params["money_aware"] else 20
        if player["coins"] >= price + reserve:
            sessions.use_city_service(conn, bot_id, session["code"], "garage")
            _stat(stats, "repairs")
            _stat(stats, "coins_repairs", price)
    player = _player(conn, session["id"], bot_id)
    if (is_capital or state["feature_type"] == "station") and player["fuel"] < (26 if params.get("reserve_aware") else params["refuel_at"] + 6) + params.get("reserve_margin", 0):
        capacity = int(player.get("fuel_capacity") or sessions.FUEL_CAPACITY_LITERS)
        price = sessions.refuel_price(payload, player["fuel"], capacity)
        if player["coins"] >= price and player["fuel"] < capacity:
            sessions.use_city_service(conn, bot_id, session["code"], "station")
            _stat(stats, "refuels")
            _stat(stats, "coins_fuel", price)
    return _player(conn, session["id"], bot_id)


def _carpool(conn, session_id, bot_id):
    return conn.execute(
        "SELECT * FROM session_carpoolers WHERE session_id = ? AND assigned_user_id = ? AND status = 'active'",
        (session_id, bot_id),
    ).fetchone()


def _maybe_take_carpooler(conn, bot_id, session, player, params, stats):
    if not params["carpool"] or player["board_position"].get("kind") != "city" or _carpool(conn, session["id"], bot_id):
        return
    row = conn.execute(
        "SELECT * FROM session_carpoolers WHERE session_id = ? AND status = 'waiting' AND start_node_id = ? ORDER BY victory_points DESC LIMIT 1",
        (session["id"], player["current_node_id"]),
    ).fetchone()
    if row:
        sessions.accept_carpooler(conn, bot_id, session["code"], row["id"])
        _stat(stats, "carpool_taken")


def _goals(conn, bot_id, session, player, params, rng):
    """Return the set of cities the bot wants to reach next, by priority."""
    if player["repairs_needed"]:
        return _garage_cities(conn, session["id"]), "repair"
    if params.get("reserve_aware"):
        # Même règle que l'alerte de réserve affichée aux joueurs.
        low = player["fuel"] < params.get("refuel_early", 0)
        if (low or sessions.fuel_reserve(conn, session["id"], player)["alert"]) and player["coins"] >= 6:
            return _service_cities(conn, session["id"], "station"), "fuel"
    elif player["fuel"] < params["refuel_at"] and player["coins"] >= 44:
        return _service_cities(conn, session["id"], "station"), "fuel"
    if params["missions"] and player["coins"] < 25 and player["board_position"].get("kind") == "city":
        paying = _paying_mission_cities(conn, session["id"])
        nearby = _shortest(conn, player["current_node_id"], paying, params, player["coins"], rng) if paying else None
        if nearby and nearby[0] <= 8:
            return paying, "money"
    carpool = _carpool(conn, session["id"], bot_id)
    visited = set(player["visited_nodes"])
    targets = set()
    for trajet in _active_trajets(conn, bot_id, session["id"]):
        targets |= set(trajet["cities"]) - (trajet["reached"] if trajet["reached"] is not None else visited)
    if carpool:
        targets.add(carpool["destination_node_id"])
    elif params.get("hunt_carpool") and player["board_position"].get("kind") == "city":
        waiting = {row["start_node_id"] for row in conn.execute("SELECT start_node_id FROM session_carpoolers WHERE session_id = ? AND status = 'waiting'", (session["id"],)).fetchall()}
        nearby = _shortest(conn, player["current_node_id"], waiting, params, player["coins"], rng) if waiting else None
        if nearby and nearby[0] <= 9:
            targets.add(nearby[1][-1][1] if nearby[1] else player["current_node_id"])
    if params.get("objective") == "cities" and params.get("region"):
        # Course aux villes : toute ville de la région pas encore visitée est un objectif.
        targets |= set(params["region"]) - visited
    if targets:
        return targets, "trip"
    capitals = set(CAPITAL_NODE_IDS) & params["region"] if params.get("region") else set(CAPITAL_NODE_IDS)
    return capitals - {player["current_node_id"]}, "wander"


def _garage_cities(conn, session_id):
    return _service_cities(conn, session_id, "garage")


def _paying_mission_cities(conn, session_id):
    cities = set()
    for row in conn.execute("SELECT node_id, tasks_json FROM session_city_states WHERE session_id = ?", (session_id,)).fetchall():
        for task in json.loads(row["tasks_json"] or "[]"):
            if task.get("difficulty") == "courses" and not task.get("completed_by") and not task.get("active_by"):
                cities.add(row["node_id"])
    return cities


def _next_move(conn, bot_id, session, player, params, rng):
    position = player["board_position"]
    goals, reason = _goals(conn, bot_id, session, player, params, rng)
    allowed = goals if player["repairs_needed"] else None
    if position.get("kind") == "route":
        route = _route_by_id(conn, position["route_id"])
        ends = [route["from_node_id"], route["to_node_id"]]
        best = None
        for end in ends:
            remaining = (route["case_count"] - position["index"]) if end == route["to_node_id"] else position["index"]
            if params.get("region") and end not in params["region"]:
                continue
            if allowed is not None and end not in allowed:
                continue
            found = _shortest(conn, end, goals, params, player["coins"], rng, allowed) if goals else None
            total = remaining * params.get("road_weight", ROAD_WEIGHT).get(route["road_type"], 1.2) + (found[0] if found else 50)
            if best is None or total < best[0]:
                best = (total, end)
        if best is None:
            return None, None, "repair_trapped"
        return best[1], route["id"], reason
    found = _shortest(conn, player["current_node_id"], goals - {player["current_node_id"]}, params, player["coins"], rng, allowed)
    if (not found or not found[1]) and reason in ("money", "fuel"):
        wander = (set(CAPITAL_NODE_IDS) & params["region"] if params.get("region") else set(CAPITAL_NODE_IDS)) - {player["current_node_id"]}
        found = _shortest(conn, player["current_node_id"], wander, params, player["coins"], rng)
    if not found or not found[1]:
        return None, None, "repair_trapped" if allowed is not None else reason
    route, next_node = found[1][0]
    steps = min(int(player["dice_remaining"]), int(route["case_count"]))
    if params.get("reserve_aware") and reason != "fuel" and player["coins"] >= 6:
        # Avertissement « risque de panne » sur la direction : on dévie vers une station.
        station_map = sessions.fuel_station_map(conn, session["id"])
        after = player["fuel"] - int(route["per_case"]["fuel"]) * steps
        if next_node in station_map and after < station_map[next_node][0] + (route["case_count"] - steps) * int(route["per_case"]["fuel"]):
            stations = _service_cities(conn, session["id"], "station")
            safer = _shortest(conn, player["current_node_id"], stations - {player["current_node_id"]}, params, player["coins"], rng)
            if safer and safer[1]:
                route, next_node = safer[1][0]
                steps = min(int(player["dice_remaining"]), int(route["case_count"]))
    if int(route["per_case"].get("coins", 0)) * steps * params.get("toll_multiplier", 1) > player["coins"] and next_node in sessions.free_reachable(conn, session, player["current_node_id"]):
        # Péage impayable : on prend la route gratuite qui rapproche le plus de l'objectif.
        _, adjacency = _graph(conn)
        best = None
        for neighbor, free_route in adjacency.get(player["current_node_id"], []):
            if int(free_route["per_case"].get("coins", 0)) > 0:
                continue
            if params.get("region") and neighbor not in params["region"]:
                continue
            if free_route["road_type"] in params.get("banned_roads", ()):
                continue
            if allowed is not None and neighbor not in allowed:
                continue
            onward = _shortest(conn, neighbor, goals, params, player["coins"], rng) if neighbor not in goals else (0.0, [])
            total = _edge_cost(free_route, params, player["coins"]) + (onward[0] if onward else 50)
            if best is None or total < best[0]:
                best = (total, neighbor, free_route)
        if best is None:
            # Aucune route gratuite : le moteur laisse passer en payant ce qu'on a.
            return next_node, route["id"], reason
        return best[1], best[2]["id"], reason
    return next_node, route["id"], reason


def play_bot_turn(conn, code, rng=None, stats=None):
    """Play the full turn of the bot whose turn it is. Returns True if a bot played."""
    rng = rng or random.Random()
    session = sessions._session_row(conn, code)
    if not session or session["status"] not in ("active", "closing"):
        return False
    bot_id = session["current_turn_user_id"]
    seat = conn.execute("SELECT bot_level FROM session_players WHERE session_id = ? AND user_id = ?", (session["id"], bot_id)).fetchone()
    if not seat or not seat["bot_level"]:
        return False
    params = dict(BOT_LEVELS[normalize_level(seat["bot_level"])])
    params["region"] = sessions._session_region(session)
    params["banned_roads"] = sessions.banned_road_types(session)
    params["toll_multiplier"] = sessions.toll_multiplier(session)
    params["objective"] = sessions.session_objective(session)
    if dict(session).get("career_event"):
        # Rival de carrière : sa personnalité modifie sa façon de conduire.
        name = conn.execute("SELECT display_name FROM users WHERE id = ?", (bot_id,)).fetchone()
        params.update(rivals.driving_params(name["display_name"] if name else None))
    _stat(stats, "turns")
    try:
        _choose_starting(conn, bot_id, session, params, rng)
        player = _player(conn, session["id"], bot_id)
        if player["mission_locked_turns"] > 0:
            _stat(stats, "locked_turns")
            sessions.finish_turn(conn, bot_id, code)
            return True
        _complete_ready_trajets(conn, bot_id, session, player, stats)
        player = _use_services(conn, bot_id, session, _player(conn, session["id"], bot_id), params, stats)
        _maybe_take_carpooler(conn, bot_id, session, player, params, stats)
        session = sessions._session_row(conn, code)
        if session["current_turn_user_id"] != bot_id:
            return True
        active = _active_trajets(conn, bot_id, session["id"])
        cities_left = params.get("objective") == "cities" and params.get("region") and set(params["region"]) - set(player["visited_nodes"])
        if not active and not cities_left and not _carpool(conn, session["id"], bot_id) and player["board_position"].get("kind") == "city":
            sessions.draw_turn_trajets(conn, bot_id, code)
            _stat(stats, "draws")
            return True
        if params["missions"] and player["board_position"].get("kind") == "city" and player["coins"] < 45:
            state = _city_state(conn, session["id"], player["current_node_id"])
            task = next((item for item in (state or {}).get("tasks", []) if item.get("difficulty") == "courses" and not item.get("completed_by") and not item.get("active_by")), None)
            if task:
                sessions.activate_task(conn, bot_id, code, task["difficulty"])
                sessions.complete_task(conn, bot_id, code, task["difficulty"])
                _stat(stats, "missions")
                return True
        sessions.roll_die(conn, bot_id, code)
        for _ in range(14):
            session = sessions._session_row(conn, code)
            if session["status"] not in ("active", "closing") or session["current_turn_user_id"] != bot_id:
                return True
            player = _player(conn, session["id"], bot_id)
            if player["dice_remaining"] <= 0:
                break
            target, route_id, reason = _next_move(conn, bot_id, session, player, params, rng)
            if not target:
                _stat(stats, "stuck_" + reason)
                break
            result = sessions.move_in_session(conn, bot_id, code, target, route_id)
            _stat(stats, "moves")
            if result.get("tow"):
                _stat(stats, "tows")
                _stat(stats, "coins_tow", int(result["tow"]["cost"]))
                if result["tow"].get("broke"):
                    _stat(stats, "tows_broke")
                    _stat(stats, "vp_tow_penalty", int(result["tow"].get("vp_penalty", 0)))
                return True
            if result.get("delivered_carpooler"):
                _stat(stats, "carpool_delivered")
                _stat(stats, "vp_carpool", int(result["delivered_carpooler"].get("victory_points", 0)))
            for contract in result.get("claimed_contracts") or []:
                _stat(stats, "contracts")
                _stat(stats, "vp_contracts", int(contract.get("reward_victory_points", 0)))
            if result.get("drawn"):
                _stat(stats, "special_cards", len(result["drawn"]))
            session = sessions._session_row(conn, code)
            if session["current_turn_user_id"] != bot_id:
                player = _player(conn, session["id"], bot_id)
                _complete_ready_trajets(conn, bot_id, session, player, stats)
                return True
            player = _player(conn, session["id"], bot_id)
            _complete_ready_trajets(conn, bot_id, session, player, stats)
            player = _use_services(conn, bot_id, session, player, params, stats)
            _maybe_take_carpooler(conn, bot_id, session, player, params, stats)
        session = sessions._session_row(conn, code)
        if session["status"] in ("active", "closing") and session["current_turn_user_id"] == bot_id:
            sessions.finish_turn(conn, bot_id, code, "move", "Fin du tour")
        return True
    except ApiError as exc:
        session = sessions._session_row(conn, code)
        if not session or session["status"] not in ("active", "closing"):
            return True
        _stat(stats, "errors")
        if stats is not None:
            stats.setdefault("error_messages", {})
            stats["error_messages"][exc.message] = stats["error_messages"].get(exc.message, 0) + 1
        session = sessions._session_row(conn, code)
        if session and session["status"] in ("active", "closing") and session["current_turn_user_id"] == bot_id:
            conn.execute("UPDATE session_players SET dice_remaining = 0 WHERE session_id = ? AND user_id = ?", (session["id"], bot_id))
            try:
                sessions.finish_turn(conn, bot_id, code, "pass", "L'IA passe son tour.")
            except ApiError:
                sessions._advance_turn(conn, sessions._session_row(conn, code))
        return True


def advance_bots_for_user(conn, user_id, max_turns=1):
    """Called on polling: let bots play in the sessions this human belongs to."""
    rows = conn.execute(
        """
        SELECT game_sessions.code
        FROM game_sessions
        JOIN session_players AS me ON me.session_id = game_sessions.id AND me.user_id = ?
        JOIN session_players AS current ON current.session_id = game_sessions.id AND current.user_id = game_sessions.current_turn_user_id
        WHERE game_sessions.status IN ('active', 'closing') AND current.bot_level IS NOT NULL
        """,
        (user_id,),
    ).fetchall()
    played = 0
    for row in rows:
        for _ in range(max_turns):
            if not play_bot_turn(conn, row["code"]):
                break
            played += 1
    return played
