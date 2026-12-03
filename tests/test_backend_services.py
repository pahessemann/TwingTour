import json
import random
import unittest
import uuid
from pathlib import Path

from backend.database.db import Database
from backend.models.errors import ApiError
from backend.services.auth_service import decode_token, login, register
from backend.services.career_service import career_overview, start_event
from backend.services.regions import region_nodes
from backend.services.bot_service import add_bot, advance_bots_for_user, play_bot_turn, remove_bot
from backend.services.card_service import get_starting_trajet_choices
from backend.services.map_service import get_board_routes
from backend.services.session_service import complete_session_trajet, fuel_reserve, fuel_station_map, get_session_or_error, refuel_price, serialize_session
from backend.services.card_service import draw_cards, draw_special_cards, get_catalog, get_user_inventory
from backend.services.game_service import move
from backend.services.map_service import get_map
from backend.services.progression_service import get_progression, serialize_progression, update_progression
from backend.services.session_service import activate_task, accept_carpooler, apply_session_special_card, choose_starting_trajets, complete_task, create_session, finish_turn, join_session, leave_session, list_sessions, move_in_session, player_interaction, start_session, use_city_service
from backend.services.skin_service import fuse_skin, list_skins, lootbox_count, open_lootbox


class BackendServiceTests(unittest.TestCase):
    def setUp(self):
        tmp_root = Path(__file__).resolve().parent / ".tmp"
        tmp_root.mkdir(exist_ok=True)
        self.db_path = tmp_root / f"test-{uuid.uuid4().hex}.sqlite"
        self.db = Database(self.db_path)
        self.db.init()

    def tearDown(self):
        for suffix in ("", "-journal", "-wal", "-shm"):
            path = Path(f"{self.db_path}{suffix}")
            if path.exists():
                path.unlink()

    def set_die(self, conn, session_id, user_id, value=6):
        conn.execute(
            "UPDATE session_players SET dice_remaining = ?, turn_roll = ? WHERE session_id = ? AND user_id = ?",
            (value, value, session_id, user_id),
        )

    def choose_initial_trajets(self, conn, started_session, user_id):
        choices = started_session["starting_trajet_choices"]
        return choose_starting_trajets(
            conn,
            user_id,
            started_session["code"],
            [card["inventory_id"] for card in choices[:3]],
        )

    def add_session_card(self, conn, user_id, session_id, slug, quantity=1):
        card = conn.execute("SELECT id FROM cards WHERE slug = ?", (slug,)).fetchone()
        cursor = conn.execute(
            "INSERT INTO inventory (user_id, session_id, item_type, item_id, quantity, status) VALUES (?, ?, 'card', ?, ?, 'active')",
            (user_id, session_id, card["id"], quantity),
        )
        return cursor.lastrowid

    def test_seeded_catalog_and_map(self):
        with self.db.session() as conn:
            game_map = get_map(conn)
            catalog = get_catalog(conn)
            road_profiles = {
                row["road_type"]: dict(row)
                for row in conn.execute(
                    "SELECT road_type, MAX(cost_coins) AS max_cost, AVG(fuel_cost) AS avg_fuel FROM roads GROUP BY road_type"
                ).fetchall()
            }

        self.assertGreaterEqual(len(game_map["nodes"]), 25)
        self.assertGreaterEqual(len(game_map["roads"]), 30)
        self.assertGreater(game_map["width"], 2000)
        self.assertIn("OMS", {node["id"] for node in game_map["nodes"]})
        self.assertIn("CLF", {node["id"] for node in game_map["nodes"]})
        self.assertEqual(len(game_map["board_routes"]), len(game_map["roads"]))
        paris_route_types = {
            route["road_type"]
            for route in game_map["board_routes"]
            if route["from_node_id"] == "PAR" or route["to_node_id"] == "PAR"
        }
        self.assertTrue({"autoroute", "nationale", "departementale"}.issubset(paris_route_types))
        requested_links = [
            {"KYI", "VOR"},
            {"VOR", "SAM"},
            {"ROS", "UFA"},
            {"RIG", "GOT"},
        ]
        route_links = [
            {route["from_node_id"], route["to_node_id"]}
            for route in game_map["board_routes"]
        ]
        for link in requested_links:
            self.assertIn(link, route_links)
        paris_lyon = [
            route for route in game_map["board_routes"]
            if {route["from_node_id"], route["to_node_id"]} == {"PAR", "LYO"}
        ]
        self.assertEqual(len(paris_lyon), 1)
        self.assertIn(5, {route["case_count"] for route in paris_lyon})
        self.assertGreaterEqual(len([card for card in catalog["cards"] if card["type"] == "trajet"]), 10)
        special_slugs = {card["slug"] for card in catalog["cards"] if card["type"] in ("bonus", "malus")}
        self.assertIn("crevaison", special_slugs)
        self.assertIn("essence-contaminee", special_slugs)
        self.assertNotIn("bouchon", special_slugs)
        self.assertGreaterEqual(len(catalog["skins"]), 35)
        skin_names = {skin["name"] for skin in catalog["skins"]}
        self.assertIn("Twingo Bleu Méditerranée", skin_names)
        self.assertIn("Twingo Dragon", skin_names)
        frontend = Path(__file__).resolve().parents[1] / "frontend"
        self.assertTrue(all((frontend / skin["asset"].lstrip("/")).is_file() for skin in catalog["skins"]))
        self.assertGreaterEqual(len(catalog["achievements"]), 7)
        self.assertGreater(road_profiles["autoroute"]["max_cost"], 0)
        self.assertEqual(road_profiles["nationale"]["max_cost"], 0)
        self.assertEqual(road_profiles["departementale"]["max_cost"], 0)
        self.assertLess(road_profiles["autoroute"]["avg_fuel"], road_profiles["departementale"]["avg_fuel"])
        self.assertTrue(all("durability" in card["effect"] for card in catalog["cards"] if card["type"] in ("bonus", "malus")))

    def test_register_login_and_token(self):
        with self.db.session() as conn:
            result = register(conn, "pilot@example.com", "secret123", "Pilot")
            payload = decode_token(result["token"])
            logged = login(conn, "pilot@example.com", "secret123")

        self.assertEqual(payload["email"], "pilot@example.com")
        self.assertEqual(logged["user"]["display_name"], "Pilot")
        self.assertEqual(logged["progression"]["current_node_id"], "PAR")
        self.assertEqual(logged["progression"]["fuel"], 35)
        self.assertEqual(logged["progression"]["coins"], 0)
        self.assertIn("twingo-jaune-indien", logged["progression"]["unlocked_skins"])

    def test_move_updates_progression(self):
        with self.db.session() as conn:
            result = register(conn, "move@example.com", "secret123", "Move")
            user_id = result["user"]["id"]
            moved = move(conn, user_id, "LIL")

        self.assertEqual(moved["progression"]["current_node_id"], "LIL")
        self.assertGreaterEqual(moved["progression"]["distance_km"], 225)
        self.assertLess(moved["progression"]["fuel"], 35)

    def test_draw_cards_adds_inventory(self):
        with self.db.session() as conn:
            result = register(conn, "cards@example.com", "secret123", "Cards")
            drawn = draw_cards(conn, result["user"]["id"], 3)

        self.assertEqual(len(drawn["drawn"]), 3)
        self.assertGreaterEqual(len(drawn["inventory"]), 3)

    def test_level_grants_lootbox_and_opening_can_duplicate_skins(self):
        with self.db.session() as conn:
            result = register(conn, "lootbox@example.com", "secret123", "Loot")
            user_id = result["user"]["id"]
            before = lootbox_count(conn, user_id)
            opened = open_lootbox(conn, user_id)
            after = lootbox_count(conn, user_id)
            owned = [skin for skin in opened["skins"] if skin["owned_count"] > 0]

        self.assertEqual(before, 1)
        self.assertEqual(after, 0)
        self.assertGreaterEqual(len(owned), 1)
        self.assertIn(opened["skin"]["rarity"], {"Commun", "Peu commun", "Rare", "Epique", "Legendaire", "Mythique"})

    def test_account_level_uses_distance_thresholds(self):
        with self.db.session() as conn:
            result = register(conn, "distancelevel@example.com", "secret123", "Km")
            user_id = result["user"]["id"]
            update_progression(conn, user_id, xp=5000, distance_km=999)
            level_one = serialize_progression(get_progression(conn, user_id))
            update_progression(conn, user_id, distance_km=1000)
            level_two = serialize_progression(get_progression(conn, user_id))
            update_progression(conn, user_id, distance_km=2500)
            level_three = serialize_progression(get_progression(conn, user_id))
            update_progression(conn, user_id, distance_km=5000)
            level_four = serialize_progression(get_progression(conn, user_id))

        self.assertEqual(level_one["level"], 1)
        self.assertEqual(level_two["level"], 2)
        self.assertEqual(level_three["level"], 3)
        self.assertEqual(level_four["level"], 4)
        self.assertEqual(level_three["next_level_distance_km"], 5000)

    def test_fusing_five_skin_copies_grants_next_rarity(self):
        with self.db.session() as conn:
            result = register(conn, "fuse@example.com", "secret123", "Fuse")
            user_id = result["user"]["id"]
            skin = conn.execute("SELECT id FROM skins WHERE slug = 'twingo-rouge-vif'").fetchone()
            for _ in range(5):
                conn.execute(
                    "INSERT INTO inventory (user_id, item_type, item_id, status) VALUES (?, 'skin', ?, 'unlocked')",
                    (user_id, skin["id"]),
                )
            fused = fuse_skin(conn, user_id, "twingo-rouge-vif")
            source = next(skin for skin in fused["skins"] if skin["slug"] == "twingo-rouge-vif")

        self.assertEqual(fused["skin"]["rarity"], "Peu commun")
        self.assertEqual(source["owned_count"], 0)

    def test_create_and_join_session_sets_turn_order(self):
        with self.db.session() as conn:
            first = register(conn, "first@example.com", "secret123", "First")
            second = register(conn, "second@example.com", "secret123", "Second")
            session = create_session(conn, first["user"]["id"], "Road test")
            joined = join_session(conn, second["user"]["id"], session["code"])

        self.assertEqual(len(joined["players"]), 2)
        self.assertEqual(joined["code"], session["code"])
        self.assertEqual(session["current_turn_user_id"], first["user"]["id"])

    def test_public_sessions_are_visible_to_other_players(self):
        with self.db.session() as conn:
            host = register(conn, "publichost@example.com", "secret123", "Host")
            guest = register(conn, "publicguest@example.com", "secret123", "Guest")
            private_session = create_session(conn, host["user"]["id"], "Private room", visibility="private")
            public_session = create_session(conn, host["user"]["id"], "Public room", visibility="public")
            visible = list_sessions(conn, guest["user"]["id"])
            joined = join_session(conn, guest["user"]["id"], public_session["code"])

        visible_codes = {session["code"] for session in visible}
        public_row = next(session for session in visible if session["code"] == public_session["code"])
        self.assertIn(public_session["code"], visible_codes)
        self.assertNotIn(private_session["code"], visible_codes)
        self.assertFalse(public_row["is_member"])
        self.assertTrue(joined["is_member"])

    def test_tour_europe_mode_uses_country_goal(self):
        visited = ["PAR", "LON", "BRU", "AMS", "BER", "MAD", "LIS", "ROM", "VIE", "PRG", "WAR", "CPH"]
        with self.db.session() as conn:
            result = register(conn, "tourmode@example.com", "secret123", "Tour")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Tour mode", game_mode="tour_europe")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            conn.execute(
                "UPDATE session_players SET visited_nodes_json = ? WHERE session_id = ? AND user_id = ?",
                (json.dumps(visited), session["id"], user_id),
            )
            self.set_die(conn, session["id"], user_id, 2)
            moved = move_in_session(conn, user_id, session["code"], "LIL")

        self.assertEqual(session["game_mode"], "tour_europe")
        self.assertIn(moved["session"]["status"], {"closing", "finished"})
        self.assertGreaterEqual(moved["session"]["me"]["visited_countries_count"], 12)

    def test_session_move_advances_turn_and_uses_session_progress(self):
        with self.db.session() as conn:
            first = register(conn, "turn1@example.com", "secret123", "Turn1")
            second = register(conn, "turn2@example.com", "secret123", "Turn2")
            session = create_session(conn, first["user"]["id"], "Turn road")
            join_session(conn, second["user"]["id"], session["code"])
            started = start_session(conn, first["user"]["id"], session["code"])
            self.choose_initial_trajets(conn, started, first["user"]["id"])
            self.set_die(conn, session["id"], first["user"]["id"])
            moved = move_in_session(conn, first["user"]["id"], session["code"], "LYO")

        self.assertEqual(moved["session"]["current_turn_user_id"], first["user"]["id"])
        self.assertEqual(moved["session"]["players"][0]["current_node_id"], "LYO")
        self.assertEqual(moved["session"]["players"][0]["dice_remaining"], 1)
        self.assertEqual(moved["session"]["players"][0]["board_position"]["kind"], "city")
        self.assertLess(moved["session"]["players"][0]["durability"], 100)
        self.assertGreater(moved["move"]["durability_cost"], 0)

    def test_session_player_can_turn_back_on_current_route(self):
        with self.db.session() as conn:
            first = register(conn, "turnback@example.com", "secret123", "Back")
            session = create_session(conn, first["user"]["id"], "Turn back")
            started = start_session(conn, first["user"]["id"], session["code"])
            self.choose_initial_trajets(conn, started, first["user"]["id"])
            self.set_die(conn, session["id"], first["user"]["id"], 2)
            outbound = move_in_session(conn, first["user"]["id"], session["code"], "LYO")
            self.set_die(conn, session["id"], first["user"]["id"], 2)
            returned = move_in_session(conn, first["user"]["id"], session["code"], "PAR")

        self.assertEqual(outbound["session"]["me"]["board_position"]["kind"], "route")
        self.assertEqual(returned["session"]["me"]["current_node_id"], "PAR")
        self.assertEqual(returned["session"]["me"]["board_position"]["kind"], "city")

    def test_public_contract_is_claimed_on_target_city(self):
        with self.db.session() as conn:
            result = register(conn, "contract@example.com", "secret123", "Contract")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Contract room")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            conn.execute(
                """
                INSERT INTO session_contracts
                  (session_id, title, description, target_node_id, reward_coins, reward_victory_points, reward_xp, created_round, expires_round)
                VALUES (?, 'Contrat test', 'Rejoindre Lille.', 'LIL', 40, 9, 12, 1, 3)
                """,
                (session["id"],),
            )
            self.set_die(conn, session["id"], user_id, 2)
            moved = move_in_session(conn, user_id, session["code"], "LIL")
            contract = next(contract for contract in moved["session"]["contracts"] if contract["title"] == "Contrat test")

        self.assertEqual(contract["status"], "claimed")
        self.assertEqual(contract["claimed_by_user_id"], user_id)
        self.assertGreaterEqual(moved["session"]["me"]["victory_points"], 9)
        self.assertTrue(moved["claimed_contracts"])

    def test_player_interaction_can_gift_coins(self):
        with self.db.session() as conn:
            first = register(conn, "gift1@example.com", "secret123", "Gift1")
            second = register(conn, "gift2@example.com", "secret123", "Gift2")
            session = create_session(conn, first["user"]["id"], "Gift room")
            join_session(conn, second["user"]["id"], session["code"])
            started = start_session(conn, first["user"]["id"], session["code"])
            self.choose_initial_trajets(conn, started, first["user"]["id"])
            result = player_interaction(conn, first["user"]["id"], session["code"], second["user"]["id"], "gift_coins")

        giver = next(player for player in result["session"]["players"] if player["user_id"] == first["user"]["id"])
        receiver = next(player for player in result["session"]["players"] if player["user_id"] == second["user"]["id"])
        self.assertEqual(giver["coins"], 130)
        self.assertEqual(receiver["coins"], 150)

    def test_session_task_rewards_and_advances_turn(self):
        with self.db.session() as conn:
            first = register(conn, "task1@example.com", "secret123", "Task1")
            second = register(conn, "task2@example.com", "secret123", "Task2")
            session = create_session(conn, first["user"]["id"], "Tasks")
            join_session(conn, second["user"]["id"], session["code"])
            started = start_session(conn, first["user"]["id"], session["code"])
            self.choose_initial_trajets(conn, started, first["user"]["id"])
            activated = activate_task(conn, first["user"]["id"], session["code"], "courses")
            result = complete_task(conn, first["user"]["id"], session["code"], "courses")

        self.assertEqual(len(activated["session"]["missions"]["active"]), 1)
        self.assertEqual(result["session"]["players"][0]["coins"], 190)
        self.assertEqual(len(result["session"]["missions"]["completed"]), 1)
        self.assertEqual(result["progression"]["coins"], 0)
        self.assertEqual(result["session"]["current_turn_user_id"], second["user"]["id"])

    def test_difficult_mission_blocks_next_turn_without_fuel_cost(self):
        with self.db.session() as conn:
            result = register(conn, "lockmission@example.com", "secret123", "Lock")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Locked mission")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            before = conn.execute("SELECT fuel FROM session_players WHERE session_id = ? AND user_id = ?", (session["id"], user_id)).fetchone()["fuel"]
            activate_task(conn, user_id, session["code"], "courses")
            completed = complete_task(conn, user_id, session["code"], "courses")

            self.assertEqual(completed["session"]["me"]["fuel"], before)
            self.assertEqual(completed["session"]["me"]["mission_locked_turns"], 1)
            with self.assertRaises(ApiError):
                move_in_session(conn, user_id, session["code"], "LYO")
            unlocked = finish_turn(conn, user_id, session["code"])

        self.assertEqual(unlocked["me"]["mission_locked_turns"], 0)

    def test_session_only_one_active_mission(self):
        with self.db.session() as conn:
            first = register(conn, "mission1@example.com", "secret123", "Mission1")
            session = create_session(conn, first["user"]["id"], "Missions")
            started = start_session(conn, first["user"]["id"], session["code"])
            self.choose_initial_trajets(conn, started, first["user"]["id"])
            activate_task(conn, first["user"]["id"], session["code"], "courses")
            with self.assertRaises(Exception):
                activate_task(conn, first["user"]["id"], session["code"], "capitale")

    def test_capital_carpool_mission_teleports_to_nearest_capital(self):
        with self.db.session() as conn:
            result = register(conn, "capitalhop@example.com", "secret123", "Hop")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Capital hop")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            activated = activate_task(conn, user_id, session["code"], "capitale")
            target = activated["task"]["target_node_id"]
            completed = complete_task(conn, user_id, session["code"], "capitale")

        self.assertEqual(completed["session"]["me"]["current_node_id"], target)
        self.assertIn(target, completed["session"]["me"]["visited_nodes"])

    def test_non_capital_city_can_offer_local_mission(self):
        with self.db.session() as conn:
            result = register(conn, "noncapitalmission@example.com", "secret123", "Local")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Local mission")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            self.set_die(conn, session["id"], user_id, 2)
            moved = move_in_session(conn, user_id, session["code"], "LIL")
            task = moved["session"]["current_city_state"]["tasks"][0]
            activated = activate_task(conn, user_id, session["code"], task["difficulty"])

        self.assertEqual(len(activated["session"]["missions"]["active"]), 1)
        self.assertNotEqual(activated["session"]["missions"]["active"][0]["origin_node_id"], "PAR")

    def test_leave_last_player_deletes_session(self):
        with self.db.session() as conn:
            result = register(conn, "leave@example.com", "secret123", "Leave")
            session = create_session(conn, result["user"]["id"], "Gone")
            leave_session(conn, result["user"]["id"], session["code"])
            remaining = conn.execute("SELECT 1 FROM game_sessions WHERE code = ?", (session["code"],)).fetchone()

        self.assertIsNone(remaining)

    def test_station_does_not_auto_refuel_on_arrival(self):
        with self.db.session() as conn:
            result = register(conn, "station@example.com", "secret123", "Station")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Manual fuel")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            conn.execute(
                "UPDATE session_city_states SET feature_type = 'station', feature_payload_json = ? WHERE session_id = ? AND node_id = 'LIL'",
                ('{"fuel_price": 10, "fuel_to": 35}', session["id"]),
            )
            road = conn.execute(
                "SELECT * FROM roads WHERE (from_node_id = 'PAR' AND to_node_id = 'LIL') OR (from_node_id = 'LIL' AND to_node_id = 'PAR')"
            ).fetchone()
            self.set_die(conn, session["id"], user_id, 2)
            moved = move_in_session(conn, user_id, session["code"], "LIL")

        self.assertLess(moved["session"]["me"]["coins"], 140)
        self.assertLess(moved["session"]["me"]["fuel"], 35)

    def test_garage_restores_durability(self):
        with self.db.session() as conn:
            result = register(conn, "durability@example.com", "secret123", "Durability")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Garage")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            conn.execute("UPDATE session_players SET durability = 42 WHERE session_id = ? AND user_id = ?", (session["id"], user_id))
            repaired = use_city_service(conn, user_id, session["code"], "garage")

        self.assertEqual(repaired["session"]["me"]["durability"], 100)
        self.assertLess(repaired["session"]["me"]["coins"], 140)

    def test_bonus_malus_draws_once_per_city_passage(self):
        with self.db.session() as conn:
            result = register(conn, "citycard@example.com", "secret123", "CityCard")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "City cards")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            conn.execute(
                "UPDATE session_city_states SET feature_type = 'card', feature_payload_json = '{}' WHERE session_id = ? AND node_id = 'LIL'",
                (session["id"],),
            )
            self.set_die(conn, session["id"], user_id, 2)
            move_in_session(conn, user_id, session["code"], "LIL")
            self.set_die(conn, session["id"], user_id, 2)
            move_in_session(conn, user_id, session["code"], "PAR")
            self.set_die(conn, session["id"], user_id, 2)
            move_in_session(conn, user_id, session["code"], "LIL")
            specials = [
                card for card in get_user_inventory(conn, user_id)
                if card["status"] == "active" and card["type"] in ("bonus", "malus")
            ]

        self.assertEqual(len(specials), 2)

    def test_radar_card_must_be_paid_in_capital(self):
        with self.db.session() as conn:
            result = register(conn, "radarcard@example.com", "secret123", "Radar")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Radar card")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            inventory_id = self.add_session_card(conn, user_id, session["id"], "radar")
            applied = apply_session_special_card(conn, user_id, session["code"], inventory_id)

        self.assertEqual(applied["session"]["me"]["coins"], 105)
        self.assertTrue(any(card["inventory_id"] == inventory_id and card["status"] == "completed" for card in applied["inventory"]))

    def test_mechanical_malus_ticks_and_garage_resolves_it(self):
        with self.db.session() as conn:
            result = register(conn, "flatcard@example.com", "secret123", "Flat")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Flat tire")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            inventory_id = self.add_session_card(conn, user_id, session["id"], "crevaison")
            ticked = finish_turn(conn, user_id, session["code"])
            repaired = use_city_service(conn, user_id, session["code"], "garage")
            card = next(card for card in get_user_inventory(conn, user_id) if card["inventory_id"] == inventory_id)

        self.assertEqual(ticked["me"]["durability"], 95)
        self.assertEqual(repaired["session"]["me"]["durability"], 100)
        self.assertEqual(card["status"], "completed")

    def test_fuel_modifier_cards_affect_movement_and_expire(self):
        with self.db.session() as conn:
            result = register(conn, "fuelcard@example.com", "secret123", "Fuel")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Bad fuel")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            conn.execute(
                "UPDATE session_city_states SET feature_type = 'tasks', feature_payload_json = '{}' WHERE session_id = ? AND node_id = 'LIL'",
                (session["id"],),
            )
            inventory_id = self.add_session_card(conn, user_id, session["id"], "essence-contaminee", quantity=2)
            self.set_die(conn, session["id"], user_id, 2)
            moved = move_in_session(conn, user_id, session["code"], "LIL")
            finish_turn(conn, user_id, session["code"])
            card = next(card for card in get_user_inventory(conn, user_id) if card["inventory_id"] == inventory_id)

        self.assertEqual(moved["session"]["me"]["fuel"], 31)
        self.assertEqual(card["status"], "completed")

    def test_only_one_active_carpooler_per_player(self):
        with self.db.session() as conn:
            result = register(conn, "carpool@example.com", "secret123", "Carpool")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Carpool")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            rows = conn.execute("SELECT id FROM session_carpoolers WHERE session_id = ? ORDER BY id LIMIT 2", (session["id"],)).fetchall()
            conn.execute("UPDATE session_carpoolers SET start_node_id = 'PAR' WHERE id IN (?, ?)", (rows[0]["id"], rows[1]["id"]))
            accept_carpooler(conn, user_id, session["code"], rows[0]["id"])
            with self.assertRaises(ApiError):
                accept_carpooler(conn, user_id, session["code"], rows[1]["id"])

    def test_carpooler_must_be_met_at_start_city(self):
        with self.db.session() as conn:
            result = register(conn, "meetcarpool@example.com", "secret123", "Meet")
            user_id = result["user"]["id"]
            session = create_session(conn, user_id, "Meet carpool")
            started = start_session(conn, user_id, session["code"])
            self.choose_initial_trajets(conn, started, user_id)
            row = conn.execute("SELECT id FROM session_carpoolers WHERE session_id = ? ORDER BY id LIMIT 1", (session["id"],)).fetchone()
            conn.execute("UPDATE session_carpoolers SET start_node_id = 'LIL', destination_node_id = 'BRU' WHERE id = ?", (row["id"],))

            with self.assertRaises(ApiError):
                accept_carpooler(conn, user_id, session["code"], row["id"])

            self.set_die(conn, session["id"], user_id, 2)
            moved = move_in_session(conn, user_id, session["code"], "LIL")
            accepted = accept_carpooler(conn, user_id, session["code"], row["id"])

        accepted_row = next(item for item in accepted["carpoolers"] if item["id"] == row["id"])
        self.assertEqual(moved["carpooler"]["id"], row["id"])
        self.assertEqual(accepted_row["status"], "active")

    def test_carpoolers_have_dynamic_rewards(self):
        with self.db.session() as conn:
            result = register(conn, "dynamiccarpool@example.com", "secret123", "Dynamic")
            session = create_session(conn, result["user"]["id"], "Dynamic carpool")
            started = start_session(conn, result["user"]["id"], session["code"])
            self.choose_initial_trajets(conn, started, result["user"]["id"])
            rows = conn.execute(
                "SELECT start_node_id, destination_node_id, victory_points, reward_coins, reward_durability FROM session_carpoolers WHERE session_id = ?",
                (session["id"],),
            ).fetchall()

        self.assertEqual(len(rows), 4)
        self.assertGreater(len({(row["start_node_id"], row["destination_node_id"], row["reward_coins"]) for row in rows}), 1)
        self.assertTrue(all(row["reward_coins"] > 0 for row in rows))

    def test_session_start_offers_five_trajets_then_activates_three(self):
        with self.db.session() as conn:
            result = register(conn, "cleanstart@example.com", "secret123", "Clean")
            draw_special_cards(conn, result["user"]["id"], 2)
            session = create_session(conn, result["user"]["id"], "Clean start")
            started = start_session(conn, result["user"]["id"], session["code"])
            choices = started["starting_trajet_choices"]
            before_active = [card for card in get_user_inventory(conn, result["user"]["id"]) if card["status"] == "active"]
            chosen = self.choose_initial_trajets(conn, started, result["user"]["id"])
            active = [card for card in get_user_inventory(conn, result["user"]["id"]) if card["status"] == "active"]
            archived = [card for card in get_user_inventory(conn, result["user"]["id"]) if card["status"] == "archived" and card["type"] == "trajet" and card["session_id"] == session["id"]]

        self.assertEqual(len(choices), 5)
        self.assertEqual(len([card for card in choices if card["trajet"]["kind"] == "court"]), 3)
        self.assertEqual(len([card for card in choices if card["trajet"]["kind"] == "long"]), 2)
        self.assertTrue(any(card["trajet"]["city_ids"][0] == "PAR" and card["trajet"]["kind"] == "court" for card in choices))
        self.assertEqual(before_active, [])
        self.assertEqual(len(chosen["chosen"]), 3)
        self.assertEqual(len(active), 3)
        self.assertEqual(started["me"]["fuel"], 35)
        self.assertTrue(all(card["type"] == "trajet" for card in active))
        self.assertTrue(all(card["session_id"] == session["id"] for card in active))
        self.assertEqual(len(archived), 2)
        self.assertFalse(chosen["session"]["needs_starting_trajet_choice"])

    def test_new_session_starts_every_player_at_zero_points(self):
        with self.db.session() as conn:
            first = register(conn, "zero1@example.com", "secret123", "Zero1")
            second = register(conn, "zero2@example.com", "secret123", "Zero2")
            session = create_session(conn, first["user"]["id"], "Zero score")
            join_session(conn, second["user"]["id"], session["code"])
            conn.execute(
                "UPDATE session_players SET victory_points = 45, completed_trajets = 3, distance_km = 900, xp = 120 WHERE session_id = ?",
                (session["id"],),
            )
            started = start_session(conn, first["user"]["id"], session["code"])

        self.assertTrue(all(player["victory_points"] == 0 for player in started["players"]))
        self.assertTrue(all(player["completed_trajets"] == 0 for player in started["players"]))
        self.assertTrue(all(row["score"] == 0 for row in started["leaderboard"]))

    def test_debug_join_code_is_removed(self):
        with self.db.session() as conn:
            result = register(conn, "nodebug@example.com", "secret123", "NoDebug")

            with self.assertRaises(ApiError):
                join_session(conn, result["user"]["id"], "DEBUG")


class BotAndBalanceTests(unittest.TestCase):
    def setUp(self):
        tmp_root = Path(__file__).resolve().parent / ".tmp"
        tmp_root.mkdir(exist_ok=True)
        self.db_path = tmp_root / f"test-{uuid.uuid4().hex}.sqlite"
        self.db = Database(self.db_path)
        self.db.init()
        random.seed(4)

    def tearDown(self):
        for suffix in ("", "-journal", "-wal", "-shm"):
            path = Path(f"{self.db_path}{suffix}")
            if path.exists():
                path.unlink()

    def lobby_with_bots(self, conn, levels):
        host = register(conn, f"host-{uuid.uuid4().hex[:6]}@example.com", "password123", "Hôte")["user"]
        created = create_session(conn, host["id"], "Contre l'IA")
        for level in levels:
            add_bot(conn, host["id"], created["code"], level, random.Random(len(level)))
        return host, created["code"]

    def test_host_adds_and_removes_bots_in_lobby(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, ["expert"])
            session = get_session_or_error(conn, host["id"], code)
            payload = serialize_session(conn, session, host["id"])
            bots = [player for player in payload["players"] if player["is_bot"]]
            self.assertEqual(len(bots), 1)
            self.assertEqual(bots[0]["bot_level"], "expert")
            self.assertNotIn("email", bots[0])
            self.assertTrue(any(row["is_bot"] for row in payload["leaderboard"]))
            payload = remove_bot(conn, host["id"], code, bots[0]["user_id"])
            self.assertEqual([player["user_id"] for player in payload["players"]], [host["id"]])

    def test_only_host_can_add_bots(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, [])
            guest = register(conn, "guest-bot@example.com", "password123", "Invité")["user"]
            join_session(conn, guest["id"], code)
            with self.assertRaises(ApiError):
                add_bot(conn, guest["id"], code, "normal")

    def test_bots_play_their_turns_against_a_human(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, ["facile", "expert"])
            started = start_session(conn, host["id"], code)
            for player in started["players"]:
                if player["is_bot"]:
                    self.assertFalse(get_starting_trajet_choices(conn, player["user_id"], started["id"]))
            choose_starting_trajets(conn, host["id"], code, [card["inventory_id"] for card in started["starting_trajet_choices"][:3]])
            finish_turn(conn, host["id"], code)
            stats = {}
            rng = random.Random(9)
            for _ in range(45):
                session = get_session_or_error(conn, host["id"], code)
                if session["current_turn_user_id"] == host["id"]:
                    finish_turn(conn, host["id"], code)
                else:
                    self.assertTrue(play_bot_turn(conn, code, rng, stats))
            self.assertEqual(stats.get("errors", 0), 0, stats.get("error_messages"))
            self.assertGreater(stats.get("moves", 0), 15)
            self.assertGreater(stats.get("trajets_court", 0) + stats.get("trajets_long", 0), 0)

    def test_polling_lets_the_next_bot_play(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, ["normal"])
            started = start_session(conn, host["id"], code)
            choose_starting_trajets(conn, host["id"], code, [card["inventory_id"] for card in started["starting_trajet_choices"][:3]])
            finish_turn(conn, host["id"], code)
            self.assertEqual(advance_bots_for_user(conn, host["id"], 1), 1)
            self.assertEqual(get_session_or_error(conn, host["id"], code)["current_turn_user_id"], host["id"])
            self.assertEqual(advance_bots_for_user(conn, host["id"], 1), 0)

    def test_session_closes_when_only_bots_remain(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, ["normal", "expert"])
            start_session(conn, host["id"], code)
            leave_session(conn, host["id"], code)
            self.assertIsNone(conn.execute("SELECT id FROM game_sessions WHERE code = ?", (code,)).fetchone())

    def test_broke_driver_can_leave_a_motorway(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, ["normal"])
            started = start_session(conn, host["id"], code)
            choose_starting_trajets(conn, host["id"], code, [card["inventory_id"] for card in started["starting_trajet_choices"][:3]])
            route = next(item for item in get_board_routes(conn) if item["road_type"] == "autoroute" and item["case_count"] >= 3)
            conn.execute(
                "UPDATE session_players SET coins = 0, fuel = 35, dice_remaining = 6, turn_roll = 6, board_position_json = ? WHERE session_id = ? AND user_id = ?",
                (json.dumps({"kind": "route", "route_id": route["id"], "index": 1, "target_node_id": route["to_node_id"]}), started["id"], host["id"]),
            )
            result = move_in_session(conn, host["id"], code, route["to_node_id"], route["id"])
            self.assertFalse(result.get("tow"))
            self.assertEqual(result["session"]["me"]["current_node_id"], route["to_node_id"])

    def test_every_trajet_is_reachable_on_the_board(self):
        with self.db.session() as conn:
            adjacency = {}
            for route in get_board_routes(conn):
                adjacency.setdefault(route["from_node_id"], set()).add(route["to_node_id"])
                adjacency.setdefault(route["to_node_id"], set()).add(route["from_node_id"])
            reachable, stack = set(), ["PAR"]
            while stack:
                node = stack.pop()
                if node not in reachable:
                    reachable.add(node)
                    stack.extend(adjacency.get(node, ()))
            for row in conn.execute("SELECT title, city_ids_json FROM trajets").fetchall():
                missing = set(json.loads(row["city_ids_json"])) - reachable
                self.assertFalse(missing, f"{row['title']} vise des villes absentes du plateau : {missing}")

    def test_refuel_is_charged_per_missing_litre(self):
        self.assertEqual(refuel_price({"fuel_price": 35}, 25), 10)
        self.assertEqual(refuel_price({"fuel_price": 35}, 0), 35)
        self.assertEqual(refuel_price({"fuel_price": 35}, 34), 6)

    def test_completed_trajet_pays_ten_coins_per_point(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, [])
            started = start_session(conn, host["id"], code)
            choose_starting_trajets(conn, host["id"], code, [card["inventory_id"] for card in started["starting_trajet_choices"][:3]])
            row = conn.execute(
                """
                SELECT inventory.id, trajets.city_ids_json, trajets.distance_hint FROM inventory
                JOIN cards ON cards.id = inventory.item_id JOIN trajets ON trajets.id = cards.trajet_id
                WHERE inventory.user_id = ? AND inventory.session_id = ? AND inventory.status = 'active' AND cards.type = 'trajet'
                LIMIT 1
                """,
                (host["id"], started["id"]),
            ).fetchone()
            conn.execute(
                "UPDATE session_players SET visited_nodes_json = ?, coins = 100 WHERE session_id = ? AND user_id = ?",
                (row["city_ids_json"], started["id"], host["id"]),
            )
            result = complete_session_trajet(conn, host["id"], code, row["id"])
            points = max(5, min(30, round(row["distance_hint"] / 120)))
            self.assertEqual(result["victory_points"], points)
            self.assertEqual(result["session"]["me"]["coins"], 100 + points * 10)

    def test_fuel_reserve_alert_matches_distance_to_station(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, ["normal"])
            started = start_session(conn, host["id"], code)
            station_map = fuel_station_map(conn, started["id"])
            self.assertEqual(station_map["PAR"][0], 0)
            node, (needed, station) = max(station_map.items(), key=lambda item: item[1][0])
            self.assertGreater(needed, 0)
            player = {"current_node_id": node, "board_position": {"kind": "city", "node_id": node}, "durability": 100}
            self.assertTrue(fuel_reserve(conn, started["id"], {**player, "fuel": needed - 1}, station_map)["critical"])
            self.assertTrue(fuel_reserve(conn, started["id"], {**player, "fuel": needed + 1}, station_map)["alert"])
            calm = fuel_reserve(conn, started["id"], {**player, "fuel": needed + 10}, station_map)
            self.assertFalse(calm["alert"])
            self.assertEqual(calm["station_id"], station)

    def test_broke_driver_gets_twelve_litres_and_loses_two_points_on_tow(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, ["normal"])
            started = start_session(conn, host["id"], code)
            choose_starting_trajets(conn, host["id"], code, [card["inventory_id"] for card in started["starting_trajet_choices"][:3]])
            route = next(item for item in get_board_routes(conn) if item["road_type"] == "departementale" and item["case_count"] >= 3)
            conn.execute(
                "UPDATE session_players SET coins = 5, fuel = 0, victory_points = 10, dice_remaining = 3, turn_roll = 3, board_position_json = ? WHERE session_id = ? AND user_id = ?",
                (json.dumps({"kind": "route", "route_id": route["id"], "index": 1, "target_node_id": route["to_node_id"]}), started["id"], host["id"]),
            )
            result = move_in_session(conn, host["id"], code, route["to_node_id"], route["id"])
            self.assertTrue(result["tow"]["broke"])
            me = conn.execute("SELECT fuel, coins, victory_points FROM session_players WHERE session_id = ? AND user_id = ?", (started["id"], host["id"])).fetchone()
            self.assertEqual((me["fuel"], me["coins"], me["victory_points"]), (12, 0, 8))

    def test_interactions_need_a_meeting_and_happen_once_per_turn(self):
        with self.db.session() as conn:
            host, code = self.lobby_with_bots(conn, ["normal"])
            started = start_session(conn, host["id"], code)
            choose_starting_trajets(conn, host["id"], code, [card["inventory_id"] for card in started["starting_trajet_choices"][:3]])
            bot = next(player for player in started["players"] if player["is_bot"])
            conn.execute(
                "UPDATE session_players SET position_node_id = 'BER', board_position_json = ? WHERE session_id = ? AND user_id = ?",
                (json.dumps({"kind": "city", "node_id": "BER"}), started["id"], bot["user_id"]),
            )
            conn.execute(
                "UPDATE session_players SET position_node_id = 'PAR', board_position_json = ? WHERE session_id = ? AND user_id = ?",
                (json.dumps({"kind": "city", "node_id": "PAR"}), started["id"], host["id"]),
            )
            with self.assertRaises(ApiError):
                player_interaction(conn, host["id"], code, bot["user_id"], "gift_coins")
            conn.execute(
                "UPDATE session_players SET position_node_id = 'PAR', board_position_json = ? WHERE session_id = ? AND user_id = ?",
                (json.dumps({"kind": "city", "node_id": "PAR"}), started["id"], bot["user_id"]),
            )
            player_interaction(conn, host["id"], code, bot["user_id"], "gift_coins")
            with self.assertRaises(ApiError):
                player_interaction(conn, host["id"], code, bot["user_id"], "twingo_challenge")

    def test_simulator_runs_a_short_bot_game(self):
        import tools.simulate_balance as simulator

        with self.db.session() as conn:
            host = register(conn, "simulateur-test@bots.eurotwingo.local", "password123", "Simulateur")["user"]
            game = simulator.simulate_game(conn, host["id"], ["normal", "expert"], "classic", random.Random(2), 12)
        self.assertEqual(len(game["players"]), 2)
        self.assertGreaterEqual(game["rounds"], 12)
        self.assertTrue(all(player["stats"].get("turns", 0) > 0 for player in game["players"]))


class CareerTests(unittest.TestCase):
    def setUp(self):
        tmp_root = Path(__file__).resolve().parent / ".tmp"
        tmp_root.mkdir(exist_ok=True)
        self.db_path = tmp_root / f"test-{uuid.uuid4().hex}.sqlite"
        self.db = Database(self.db_path)
        self.db.init()
        random.seed(11)

    def tearDown(self):
        for suffix in ("", "-journal", "-wal", "-shm"):
            path = Path(f"{self.db_path}{suffix}")
            if path.exists():
                path.unlink()

    def start(self, conn):
        user = register(conn, f"carriere-{uuid.uuid4().hex[:6]}@example.com", "password123", "Pilote")["user"]
        return user, start_event(conn, user["id"], "s1-premiere-course", random.Random(3))

    def test_first_event_starts_in_the_region_with_named_rivals(self):
        with self.db.session() as conn:
            user, session = self.start(conn)
            region = region_nodes("france-benelux")
            self.assertEqual(session["victory_target"], 50)
            self.assertEqual(sorted(session["region_nodes"]), sorted(region))
            names = sorted(player["display_name"] for player in session["players"] if player["is_bot"])
            self.assertEqual(names, ["Jojo Diesel", "Mamie Rallye"])
            for card in session["starting_trajet_choices"]:
                self.assertTrue(set(card["trajet"]["city_ids"]) <= region)

    def test_moves_outside_the_region_are_refused(self):
        with self.db.session() as conn:
            user, session = self.start(conn)
            choose_starting_trajets(conn, user["id"], session["code"], [card["inventory_id"] for card in session["starting_trajet_choices"][:3]])
            conn.execute(
                "UPDATE session_players SET dice_remaining = 6, turn_roll = 6 WHERE session_id = ? AND user_id = ?",
                (session["id"], user["id"]),
            )
            with self.assertRaises(ApiError):
                move_in_session(conn, user["id"], session["code"], "LON", None)

    def test_career_trajet_needs_cities_reached_after_taking_it(self):
        with self.db.session() as conn:
            user, session = self.start(conn)
            choose_starting_trajets(conn, user["id"], session["code"], [card["inventory_id"] for card in session["starting_trajet_choices"][:3]])
            card = next(card for card in get_user_inventory(conn, user["id"]) if card.get("session_id") == session["id"] and card["status"] == "active")
            conn.execute(
                "UPDATE session_players SET visited_nodes_json = ? WHERE session_id = ? AND user_id = ?",
                (json.dumps(card["trajet"]["city_ids"]), session["id"], user["id"]),
            )
            with self.assertRaises(ApiError):
                complete_session_trajet(conn, user["id"], session["code"], card["inventory_id"])

    def unlock_all(self, conn, user_id):
        from backend.services.career_service import EVENTS

        for event in EVENTS:
            conn.execute("INSERT OR IGNORE INTO career_progress (user_id, event_id, best_stars, plays) VALUES (?, ?, 1, 1)", (user_id, event["id"]))

    def test_events_unlock_in_order(self):
        with self.db.session() as conn:
            user = register(conn, "ordre@example.com", "password123", "Pilote")["user"]
            events = career_overview(conn, user["id"])["seasons"][0]["events"]
            self.assertEqual(len(events), 5)
            self.assertEqual([event["unlocked"] for event in events], [True, False, False, False, False])
            with self.assertRaises(ApiError):
                start_event(conn, user["id"], "s1-panne-de-reveil")

    def test_special_rules_are_applied(self):
        with self.db.session() as conn:
            user = register(conn, "regles@example.com", "password123", "Pilote")["user"]
            self.unlock_all(conn, user["id"])
            late = start_event(conn, user["id"], "s1-panne-de-reveil", random.Random(1))
            self.assertTrue(all(player["fuel"] == 8 and player["coins"] == 80 for player in late["players"]))
            self.assertEqual(late["me"]["current_node_id"], "BOR")
            strike = start_event(conn, user["id"], "s1-greve-des-peages", random.Random(2))
            self.assertEqual(strike["toll_multiplier"], 3)
            choose_starting_trajets(conn, user["id"], strike["code"], [card["inventory_id"] for card in strike["starting_trajet_choices"][:3]])
            conn.execute(
                "UPDATE session_players SET dice_remaining = 2, turn_roll = 2, coins = 100 WHERE session_id = ? AND user_id = ?",
                (strike["id"], user["id"]),
            )
            route = next(item for item in get_board_routes(conn) if {item["from_node_id"], item["to_node_id"]} == {"LIL", "PAR"})
            move_in_session(conn, user["id"], strike["code"], "PAR", route["id"])
            coins = conn.execute("SELECT coins FROM session_players WHERE session_id = ? AND user_id = ?", (strike["id"], user["id"])).fetchone()["coins"]
            self.assertLessEqual(coins, 100 - 2 * int(route["per_case"]["coins"]) * 3 + 30)

    def test_city_race_closes_when_enough_cities_are_visited(self):
        with self.db.session() as conn:
            user = register(conn, "villes@example.com", "password123", "Pilote")["user"]
            self.unlock_all(conn, user["id"])
            race = start_event(conn, user["id"], "s1-tour-de-france", random.Random(4))
            self.assertEqual((race["objective"], race["victory_target"]), ("cities", 11))
            from backend.services.session_service import _maybe_start_closing, _session_row

            session = _session_row(conn, race["code"])
            _maybe_start_closing(conn, session, user["id"], {"visited_nodes": ["PAR", "LIL", "BRU"]})
            self.assertEqual(_session_row(conn, race["code"])["status"], "active")
            visited = sorted(region_nodes("france-benelux"))[:11]
            _maybe_start_closing(conn, session, user["id"], {"visited_nodes": visited})
            self.assertEqual(_session_row(conn, race["code"])["status"], "closing")

    def test_career_rewards_and_upgrades_apply_only_to_the_player_in_career(self):
        from backend.services.career_service import buy_upgrade
        from backend.services.session_service import _finalize_session, _session_row

        with self.db.session() as conn:
            user, session = self.start(conn)
            conn.execute("UPDATE game_sessions SET round_number = 12 WHERE id = ?", (session["id"],))
            conn.execute("UPDATE session_players SET victory_points = 60 WHERE session_id = ? AND user_id = ?", (session["id"], user["id"]))
            _finalize_session(conn, _session_row(conn, session["code"]))
            garage = career_overview(conn, user["id"])["garage"]
            self.assertEqual(garage["coins"], 15 + 40 + 3 * 30)
            with self.assertRaises(ApiError):
                buy_upgrade(conn, user["id"], "inconnue")
            buy_upgrade(conn, user["id"], "reservoir")
            buy_upgrade(conn, user["id"], "tirelire")
            garage = career_overview(conn, user["id"])["garage"]
            self.assertEqual(garage["coins"], 145 - 60 - 50)
            replay = start_event(conn, user["id"], "s1-premiere-course", random.Random(5))
            me = replay["me"]
            self.assertEqual((me["fuel_capacity"], me["fuel"], me["coins"]), (38, 38, 160))
            for rival in (player for player in replay["players"] if player["is_bot"]):
                self.assertEqual(rival["fuel_capacity"], 35)
            classic = create_session(conn, user["id"], "Classique")
            self.assertEqual(classic["me"]["fuel_capacity"], 35)

    def test_upgrades_reduce_fuel_and_wear_on_the_road(self):
        from backend.services.career_service import buy_upgrade

        with self.db.session() as conn:
            user, session = self.start(conn)
            conn.execute("UPDATE career_profile SET coins = 1000 WHERE user_id = ?", (user["id"],))
            for _ in range(2):
                buy_upgrade(conn, user["id"], "moteur")
                buy_upgrade(conn, user["id"], "carrosserie")
            race = start_event(conn, user["id"], "s1-premiere-course", random.Random(6))
            choose_starting_trajets(conn, user["id"], race["code"], [card["inventory_id"] for card in race["starting_trajet_choices"][:3]])
            # Une route au départ de Paris, avec une case neutre où s'arrêter (pas d'effet de case).
            region = region_nodes("france-benelux")
            route, steps = next(
                (item, case["index"])
                for item in get_board_routes(conn)
                if item["from_node_id"] == "PAR" and item["to_node_id"] in region
                for case in item["cases"][1:-1]
                if case["kind"] == "empty" and int(item["per_case"]["coins"]) == 0
            )
            conn.execute("UPDATE session_players SET dice_remaining = ?, turn_roll = ? WHERE session_id = ? AND user_id = ?", (steps, steps, race["id"], user["id"]))
            before = conn.execute("SELECT fuel, durability FROM session_players WHERE session_id = ? AND user_id = ?", (race["id"], user["id"])).fetchone()
            move_in_session(conn, user["id"], race["code"], route["to_node_id"], route["id"])
            after = conn.execute("SELECT fuel, durability FROM session_players WHERE session_id = ? AND user_id = ?", (race["id"], user["id"])).fetchone()
            normal_fuel = int(route["per_case"]["fuel"]) * steps
            normal_wear = int(route["per_case"]["durability"]) * steps
            self.assertLessEqual(before["fuel"] - after["fuel"], round(normal_fuel * 0.8))
            self.assertLessEqual(before["durability"] - after["durability"], round(normal_wear * 0.7))

    def test_win_records_stars_and_unlocks_progress(self):
        with self.db.session() as conn:
            user, session = self.start(conn)
            conn.execute("UPDATE game_sessions SET round_number = 12 WHERE id = ?", (session["id"],))
            conn.execute("UPDATE session_players SET victory_points = 60 WHERE session_id = ? AND user_id = ?", (session["id"], user["id"]))
            from backend.services.session_service import _finalize_session, _session_row

            _finalize_session(conn, _session_row(conn, session["code"]))
            overview = career_overview(conn, user["id"])
            event = overview["seasons"][0]["events"][0]
            self.assertEqual(event["best_stars"], 3)
            self.assertEqual(overview["total_stars"], 3)

    def test_win_records_duels_and_race_summary(self):
        from backend.services.session_service import _finalize_session, _session_row

        with self.db.session() as conn:
            user, session = self.start(conn)
            conn.execute("UPDATE game_sessions SET round_number = 12 WHERE id = ?", (session["id"],))
            conn.execute("UPDATE session_players SET victory_points = 60 WHERE session_id = ? AND user_id = ?", (session["id"], user["id"]))
            _finalize_session(conn, _session_row(conn, session["code"]))
            result = json.loads(_session_row(conn, session["code"])["career_result_json"])
            self.assertEqual(result["rank"], 1)
            self.assertEqual([rival["name"] for rival in result["rivals"]], ["Mamie Rallye", "Jojo Diesel"])
            self.assertTrue(all(rival["beaten"] and rival["line"] for rival in result["rivals"]))
            self.assertEqual(result["unlocked"]["id"], "s1-panne-de-reveil")
            self.assertEqual(len(result["ranking"]), 3)
            rivals = career_overview(conn, user["id"])["seasons"][0]["events"][0]["rivals"]
            self.assertEqual({rival["name"]: rival["record"]["wins"] for rival in rivals}, {"Mamie Rallye": 1, "Jojo Diesel": 1})
            self.assertTrue(all(rival["style"] and rival["intro"] for rival in rivals))

    def test_rival_personality_applies_only_in_career(self):
        from unittest import mock

        from backend.services import bot_service
        from backend.services.session_service import _session_row

        seen = {}
        original = bot_service._use_services

        def capture(conn, bot_id, session, player, params, stats):
            seen[session["id"]] = dict(params)
            return original(conn, bot_id, session, player, params, stats)

        with self.db.session() as conn, mock.patch.object(bot_service, "_use_services", side_effect=capture):
            user, session = self.start(conn)
            mamie = next(player for player in session["players"] if player["display_name"] == "Mamie Rallye")
            conn.execute("UPDATE game_sessions SET current_turn_user_id = ? WHERE id = ?", (mamie["user_id"], session["id"]))
            bot_service.play_bot_turn(conn, session["code"], random.Random(1))
            self.assertEqual(seen[session["id"]]["repair_at"], 55)
            self.assertGreater(seen[session["id"]]["road_weight"]["autoroute"], 1.0)
            classic = create_session(conn, user["id"], "Classique")
            bot_service.add_bot(conn, user["id"], classic["code"], "normal", random.Random(2), name="Mamie Rallye")
            start_session(conn, user["id"], classic["code"])
            row = _session_row(conn, classic["code"])
            bot = conn.execute("SELECT user_id FROM session_players WHERE session_id = ? AND bot_level IS NOT NULL", (row["id"],)).fetchone()
            conn.execute("UPDATE game_sessions SET current_turn_user_id = ? WHERE id = ?", (bot["user_id"], row["id"]))
            bot_service.play_bot_turn(conn, classic["code"], random.Random(3))
            self.assertNotIn("road_weight", seen[row["id"]])
            self.assertEqual(seen[row["id"]]["repair_at"], 40)

    def test_seasons_chain_and_finale_grants_rare_skin_once(self):
        from backend.services.career_service import EVENTS, SEASONS
        from backend.services.session_service import _finalize_session, _session_row
        from backend.services.skin_service import list_skins

        with self.db.session() as conn:
            user = register(conn, "saisons@example.com", "password123", "Pilote")["user"]
            self.assertEqual(len(SEASONS), 5)
            overview = career_overview(conn, user["id"])
            self.assertEqual([season["unlocked"] for season in overview["seasons"]], [True, False, False, False, False])
            self.assertEqual(overview["max_stars"], 3 * len(EVENTS))
            for event in EVENTS[:4]:
                conn.execute("INSERT INTO career_progress (user_id, event_id, best_stars, plays) VALUES (?, ?, 1, 1)", (user["id"], event["id"]))
            with self.assertRaises(ApiError):
                start_event(conn, user["id"], "s2-col-de-montagne")
            finale = start_event(conn, user["id"], "s1-finale", random.Random(7))
            conn.execute("UPDATE session_players SET victory_points = 80 WHERE session_id = ? AND user_id = ?", (finale["id"], user["id"]))
            _finalize_session(conn, _session_row(conn, finale["code"]))
            result = json.loads(_session_row(conn, finale["code"])["career_result_json"])
            self.assertEqual(result["reward_skin"]["slug"], "twingo-gordini")
            self.assertEqual(result["unlocked"]["id"], "s2-col-de-montagne")
            owned = [skin for skin in list_skins(conn, user["id"]) if skin["slug"] == "twingo-gordini"]
            self.assertEqual(owned[0]["owned_count"], 1)
            seasons = career_overview(conn, user["id"])["seasons"]
            self.assertTrue(seasons[1]["unlocked"])
            # Rejouer la finale ne redonne pas le skin.
            again = start_event(conn, user["id"], "s1-finale", random.Random(8))
            conn.execute("UPDATE session_players SET victory_points = 80 WHERE session_id = ? AND user_id = ?", (again["id"], user["id"]))
            _finalize_session(conn, _session_row(conn, again["code"]))
            self.assertIsNone(json.loads(_session_row(conn, again["code"])["career_result_json"])["reward_skin"])
            owned = [skin for skin in list_skins(conn, user["id"]) if skin["slug"] == "twingo-gordini"]
            self.assertEqual(owned[0]["owned_count"], 1)

    def test_event_modifiers_apply_to_every_driver_and_stack_with_garage(self):
        with self.db.session() as conn:
            user = register(conn, "montagne@example.com", "password123", "Pilote")["user"]
            self.unlock_all(conn, user["id"])
            conn.execute("INSERT OR REPLACE INTO career_profile (user_id, coins, upgrades_json) VALUES (?, 0, ?)", (user["id"], json.dumps({"carrosserie": 2})))
            race = start_event(conn, user["id"], "s2-col-de-montagne", random.Random(9))
            self.assertTrue(set(race["region_nodes"]) <= region_nodes("alpes"))
            rows = {row["user_id"]: row for row in conn.execute("SELECT user_id, wear_percent, bot_level FROM session_players WHERE session_id = ?", (race["id"],)).fetchall()}
            self.assertEqual(rows[user["id"]]["wear_percent"], 98)
            self.assertTrue(all(row["wear_percent"] == 140 for row in rows.values() if row["bot_level"]))
            for card in race["starting_trajet_choices"]:
                self.assertTrue(set(card["trajet"]["city_ids"]) <= region_nodes("alpes"))

    def test_arcade_result_grants_stars_and_career_money(self):
        from backend.services.career_service import record_arcade

        with self.db.session() as conn:
            user = register(conn, "arcade@example.com", "password123", "Pilote")["user"]
            first = record_arcade(conn, user["id"], {"event_id": "arcade-s1", "won": True, "seconds": 70, "tows": 0})
            self.assertEqual(first["stars"], [True, True, True])
            self.assertEqual(first["reward"], 15 + 40 + 3 * 30)
            again = record_arcade(conn, user["id"], {"event_id": "arcade-s1", "won": True, "seconds": 90, "tows": 1})
            self.assertEqual((again["new_stars"], again["reward"], again["best_time"]), (0, 55, 70))
            lost = record_arcade(conn, user["id"], {"won": False, "seconds": 120, "tows": 0})
            self.assertEqual(lost["reward"], 15)
            overview = career_overview(conn, user["id"])
            self.assertEqual(overview["garage"]["coins"], 145 + 55 + 15)
            self.assertEqual((overview["arcade"][0]["best_stars"], overview["arcade"][0]["plays"]), (3, 3))
            # Les étoiles arcade ne débloquent pas les épreuves et ne comptent pas dans le total de la saison.
            self.assertEqual(overview["total_stars"], 0)
            with self.assertRaises(ApiError):
                record_arcade(conn, user["id"], {"won": True, "seconds": 2})


if __name__ == "__main__":
    unittest.main()
