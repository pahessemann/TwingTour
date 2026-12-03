import { escapeHtml } from "../services/html.js";
import { EUROPE_BOARD_LABELS, EUROPE_BOARD_PATHS } from "../assets/europeBoard.js";
import { boardDecor, boardDefs, cityPin, displayCity, displayCountry, landmarkFor, sameSpot, medallionLayout, playerToken, reachableSteps, routeTiles, skinImage, tripRouteIds } from "./BoardArt.js";

const NODE_TYPES = {
  card: "card",
  tasks: "task",
  bonus: "bonus",
  station: "fuel",
  garage: "garage",
  peage: "toll",
  event: "event",
  resource: "bonus",
  weather: "weather",
};

const ROAD_SPEED_LABEL = { autoroute: "faible conso, péage élevé", nationale: "conso et usure moyennes", departementale: "forte conso, forte usure" };
const ROAD_DURABILITY_COST = { autoroute: 3, nationale: 7, departementale: 13 };
const CASE_LABEL = { city: "Ville", bonus: "Bonus", malus: "Malus", event: "Événement", bifurcation: "Bifurcation", empty: "Route" };
const FEATURE_LABELS = {
  card: "Bonus/Malus",
  tasks: "Missions",
  bonus: "Bonus",
  station: "Station",
  garage: "Garage",
  peage: "Péage",
  weather: "Météo",
};


function pinScale(zoom) {
  return Math.max(0.55, Math.min(0.95, 1.05 / Math.pow(zoom, 0.55)));
}


function tasksForNode(node, cityStates, canAct, isCurrent, session, collapsed) {
  const tasks = cityStates[node.id]?.tasks || [];
  if (!tasks.length) return "";
  const currentUserId = session?.me?.user_id;
  const hasActiveMission = Boolean(session?.missions?.active?.length);
  const hiddenCount = tasks.length;
  return `
    <div class="node-tasks ${collapsed ? "is-collapsed" : ""}">
      <div class="node-tasks-header">
        <strong>Missions disponibles</strong>
        <button class="mini-button" data-action="toggle-city-missions" type="button">${collapsed ? "Afficher" : "Réduire"}</button>
      </div>
      ${collapsed ? `
        <p class="node-tasks-summary">${hiddenCount} mission${hiddenCount > 1 ? "s" : ""} disponible${hiddenCount > 1 ? "s" : ""} dans cette ville.</p>
      ` : tasks.map((task) => {
        const activeByMe = String(task.active_by) === String(currentUserId);
        const activeByOther = task.active_by && !activeByMe;
        const enabled = canAct && isCurrent && !task.completed_by && !activeByOther && (!hasActiveMission || activeByMe);
        const status = task.completed_by ? "Finie" : activeByMe ? "Active" : activeByOther ? "Prise" : `${task.reward_coins} pièces · ${task.duration_turns || 1} tour${(task.duration_turns || 1) > 1 ? "s" : ""}`;
        return `
          <button class="task-row" data-activate-task="${task.difficulty}" ${enabled ? "" : "disabled"} type="button">
            <span>${task.title}</span>
            <em>${status}</em>
          </button>
        `;
      }).join("")}
    </div>
  `;
}


function nodeName(nodesById, nodeId) {
  const city = nodesById.get(nodeId)?.city;
  return city ? displayCity(city) : nodeId;
}


const ROAD_LABEL = { autoroute: "Autoroute", nationale: "Nationale", departementale: "Départementale" };
const WEATHER_LABEL = { clear: "Ensoleillé", sun: "Ensoleillé", rain: "Pluie", snow: "Neige", fog: "Brouillard", wind: "Vent", storm: "Orage", cloudy: "Nuageux" };


// Une direction est risquée si, après l'avoir parcourue, il ne reste pas assez
// de carburant pour rejoindre la station la plus proche depuis la ville d'arrivée.
function fuelRisk(session, fuel, targetNodeId, litersToTarget) {
  const toStation = session?.fuel_to_station?.[targetNodeId];
  if (!toStation) return "";
  if (fuel < litersToTarget) return "empty";
  return fuel < litersToTarget + toStation[0] ? "risky" : "";
}

function riskLabel(risk) {
  if (risk === "empty") return '<em class="fuel-risk">Panne sèche sur cette route</em>';
  if (risk === "risky") return '<em class="fuel-risk">Plus assez pour rejoindre une station ensuite</em>';
  return "";
}

function routeDirection(route, currentNodeId, nodesById, canAct, diceRemaining, session = null, fuel = 35) {
  const targetNodeId = route.from_node_id === currentNodeId ? route.to_node_id : route.from_node_id;
  const risk = fuelRisk(session, fuel, targetNodeId, route.fuel_cost);
  return `
    <button class="direction-button route-${route.road_type} ${risk ? "is-risky" : ""}" data-move-to="${targetNodeId}" data-route-id="${route.id}" ${canAct && diceRemaining ? "" : "disabled"} type="button">
      <strong>${nodeName(nodesById, targetNodeId)}</strong>
      <span>${ROAD_LABEL[route.road_type] || route.road_type} · ${route.case_count} cases · ${route.fuel_cost} L${route.cost_coins ? " · " + route.cost_coins * (session?.toll_multiplier || 1) + " pièces" : ""}</span>
      ${riskLabel(risk)}
    </button>
  `;
}

// Rencontre : quand on partage la ville ou la case d'un autre pilote pendant son tour.
function encounterBlock(session, canAct) {
  const me = session?.me;
  if (!me || !session.is_my_turn) return "";
  const others = (session.players || []).filter((player) => player.user_id !== me.user_id && sameSpot(me, player));
  if (!others.length) return "";
  const used = Number(me.last_interaction_turn || 0) === Number(session.turn_number);
  const names = others.map((player) => escapeHtml(player.display_name)).join(", ");
  if (used) return `<div class="encounter-card is-done"><strong>Tu croises ${names}</strong><span>Rencontre déjà faite ce tour.</span></div>`;
  return `
    <div class="encounter-card">
      <strong>Tu croises ${names} !</strong>
      ${others.map((player) => `
        <div class="encounter-actions">
          ${others.length > 1 ? `<em>${escapeHtml(player.display_name)}</em>` : ""}
          <button class="ghost-button" data-player-interaction="gift_coins" data-target-user-id="${player.user_id}" ${canAct ? "" : "disabled"} type="button" title="Offrir 10 pièces">+10 pièces</button>
          <button class="ghost-button" data-player-interaction="gift_fuel" data-target-user-id="${player.user_id}" ${canAct ? "" : "disabled"} type="button" title="Partager 5 L d'essence">+5 L</button>
          <button class="ghost-button" data-player-interaction="twingo_challenge" data-target-user-id="${player.user_id}" ${canAct ? "" : "disabled"} type="button" title="Mise de 10 pièces : le plus gros dé gagne">Défi Twingo</button>
        </div>
      `).join("")}
    </div>
  `;
}

function reserveBanner(progression, nodesById) {
  const reserve = progression.fuel_reserve;
  if (!reserve?.alert) return "";
  const station = nodeName(nodesById, reserve.station_id);
  const body = reserve.critical
    ? `Il faut ${reserve.needed} L pour rejoindre ${station}, il t'en reste ${progression.fuel}. La dépanneuse coûte deux pleins.`
    : `Plus que ${progression.fuel} L : la station la plus proche (${station}) en demande ${reserve.needed}. Fais le plein.`;
  return `<div class="reserve-alert ${reserve.critical ? "is-critical" : ""}" role="status"><strong>${reserve.critical ? "Panne imminente" : "Réserve"}</strong><span>${body}</span></div>`;
}


function diceFace(value) {
  const spots = {
    1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
  }[value] || [];
  return '<svg class="dice-face" viewBox="0 0 100 100" aria-hidden="true"><rect x="6" y="10" width="88" height="86" rx="20" fill="#d9d2c4"/><rect x="6" y="4" width="88" height="86" rx="20" fill="#fffdf7" stroke="#cfc6b4" stroke-width="2.5"/>' +
    spots.map(([x, y]) => '<circle cx="' + x + '" cy="' + (y - 3) + '" r="8.5" fill="#2d2a26"/>').join("") +
    (value ? "" : '<text x="50" y="62" text-anchor="middle" font-size="40" font-weight="700" fill="#b9ae98">?</text>') + "</svg>";
}


function playerInitials(player) {
  const label = player.display_name || player.email || "Joueur";
  return escapeHtml(label.trim().slice(0, 2).toUpperCase() || "J");
}


function playerBoardPoint(player, nodesById, routes) {
  const board = player.board_position || { kind: "city", node_id: player.current_node_id };
  if (board.kind === "route") {
    if (Number.isFinite(Number(board.x)) && Number.isFinite(Number(board.y))) {
      return { x: Number(board.x), y: Number(board.y) };
    }
    const route = routes.find((item) => item.id === board.route_id);
    const routeCase = route?.cases?.find((item) => Number(item.index) === Number(board.index));
    if (routeCase) {
      return { x: routeCase.x, y: routeCase.y };
    }
  }
  const node = nodesById.get(board.node_id || player.current_node_id);
  return node ? { x: node.x, y: node.y } : null;
}


function playerMarkers(session, skins, nodesById, routes, zoom) {
  const players = session?.players || [];
  if (!players.length) return "";
  const placed = new Map();
  const scale = pinScale(zoom);
  const tokens = players.map((player) => {
    const point = playerBoardPoint(player, nodesById, routes);
    if (!point) return null;
    const key = Math.round(point.x) + ":" + Math.round(point.y);
    const index = placed.get(key) || 0;
    placed.set(key, index + 1);
    const offset = index ? 26 * scale : 0;
    const angle = (index % 6) * Math.PI / 3 + Math.PI / 6;
    const skin = skins.find((item) => item.slug === player.equipped_skin_slug) || skins.find((item) => item.unlocked) || skins[0];
    const atCity = (player.board_position?.kind || "city") === "city" ? 1 : 0;
    return {
      y: point.y,
      html: playerToken(player, { x: point.x + atCity * 34 * scale + Math.cos(angle) * offset, y: point.y + atCity * 8 * scale + Math.sin(angle) * offset * 0.6 }, skin, {
        scale,
        me: player.user_id === session.me?.user_id,
        turn: player.user_id === session.current_turn_user_id,
      }),
    };
  }).filter(Boolean).sort((a, b) => a.y - b.y);
  return '<g class="player-tokens">' + tokens.map((item) => item.html).join("") + "</g>";
}


function dicePanel(map, progression, nodesById, canAct, session) {
  const board = progression.board_position || { kind: "city", node_id: progression.current_node_id };
  const locked = session?.me?.mission_locked_turns || 0;
  const myTurn = Boolean(session?.is_my_turn);
  const remaining = Number(progression.dice_remaining || 0);
  const canRoll = myTurn && !locked && !remaining;
  let directions = [];
  if (board.kind === "city") {
    directions = (map.board_routes || [])
      .filter((route) => route.from_node_id === progression.current_node_id || route.to_node_id === progression.current_node_id)
      .map((route) => routeDirection(route, progression.current_node_id, nodesById, canAct, remaining, session, Number(progression.fuel || 0)));
  } else {
    const route = (map.board_routes || []).find((item) => item.id === board.route_id);
    if (route) {
      const oppositeNodeId = board.target_node_id === route.to_node_id ? route.from_node_id : route.to_node_id;
      const continueRemaining = Math.abs((board.target_node_id === route.to_node_id ? route.case_count : 0) - board.index);
      const returnRemaining = Math.abs((oppositeNodeId === route.to_node_id ? route.case_count : 0) - board.index);
      const perCase = route.fuel_cost / Math.max(1, route.case_count);
      const fuelNow = Number(progression.fuel || 0);
      const continueRisk = fuelRisk(session, fuelNow, board.target_node_id, continueRemaining * perCase);
      const returnRisk = fuelRisk(session, fuelNow, oppositeNodeId, returnRemaining * perCase);
      directions = [
        `<button class="direction-button route-${route.road_type} ${continueRisk ? "is-risky" : ""}" data-move-to="${board.target_node_id}" data-route-id="${route.id}" ${canAct && remaining ? "" : "disabled"} type="button">
          <strong>Continuer vers ${nodeName(nodesById, board.target_node_id)}</strong>
          <span>${continueRemaining} cases restantes</span>
          ${riskLabel(continueRisk)}
        </button>`,
        `<button class="direction-button route-${route.road_type} ${returnRisk ? "is-risky" : ""}" data-move-to="${oppositeNodeId}" data-route-id="${route.id}" ${canAct && remaining ? "" : "disabled"} type="button">
          <strong>Demi-tour vers ${nodeName(nodesById, oppositeNodeId)}</strong>
          <span>${returnRemaining} cases restantes</span>
          ${riskLabel(returnRisk)}
        </button>`,
      ];
    }
  }
  const title = locked ? "Mission en cours" : !myTurn ? "Patiente un peu" : remaining ? remaining + " case" + (remaining > 1 ? "s" : "") + " à parcourir" : "À toi de jouer";
  const hint = locked ? locked + " tour" + (locked > 1 ? "s" : "") + " d'immobilisation" : !myTurn ? "Un autre pilote joue son tour." : remaining ? "Clique une case numérotée ou une route." : "Lance le dé pour avancer.";
  return `
    <aside class="dice-panel ${myTurn ? "is-my-turn" : ""}">
      <div class="dice-row">
        ${diceFace(remaining ? progression.turn_roll : 0)}
        <div class="dice-info">
          <strong>${title}</strong>
          <span>${hint}</span>
        </div>
      </div>
      ${reserveBanner(progression, nodesById)}
      ${encounterBlock(session, canAct)}
      ${remaining && directions.length ? '<div class="direction-list">' + directions.join("") + "</div>" : ""}
      ${canRoll || myTurn ? '<div class="dice-actions">' +
        (canRoll ? '<button class="primary-button" data-action="roll-die" type="button">Lancer le dé</button>' : "") +
        (myTurn ? '<button class="end-turn-button" data-action="end-turn" type="button">Fin du tour</button>' : "") +
      "</div>" : ""}
    </aside>
  `;
}


function mapLeaderboard(session, skins) {
  const rows = session?.leaderboard || [];
  const target = session?.victory_target || 50;
  const players = new Map((session?.players || []).map((player) => [String(player.user_id), player]));
  return `
    <aside class="map-leaderboard">
      <span class="eyebrow">${session?.career ? "Épreuve · " + escapeHtml(session.career.title) + " · " + target + " PV" : session?.game_mode === "tour_europe" ? "Classement" : "Course aux " + target + " PV"}</span>
      <div class="map-leaderboard-list">
        ${rows.length ? rows.slice(0, 6).map((row, index) => {
          const player = players.get(String(row.user_id));
          const skin = skins.find((item) => item.slug === player?.equipped_skin_slug);
          const turn = String(row.user_id) === String(session?.current_turn_user_id);
          return `
            <div class="map-leaderboard-row ${turn ? "is-current-turn" : ""}">
              <span class="rank">${index + 1}</span>
              <img src="${skinImage(skin)}" alt="" />
              <strong>${escapeHtml(row.display_name)}${row.is_bot ? ' <span class="bot-badge" title="Pilote IA">IA</span>' : ""}</strong>
              <em title="Score provisoire : ${row.score} pts">${row.victory_points ?? 0}<small>/${target} PV</small></em>
              <i class="vp-progress" aria-hidden="true"><b style="width:${Math.min(100, Math.round(100 * (row.victory_points || 0) / target))}%"></b></i>
            </div>
          `;
        }).join("") : '<span class="empty-inline">Aucun score</span>'}
      </div>
    </aside>
  `;
}


function selectedPanel(node, roads, boardRoutes, progression, cityStates, canAct, session, missionsCollapsed) {
  if (!node) {
    return "";
  }
  const feature = cityStates[node.id]?.feature_type || node.node_type;
  const payload = cityStates[node.id]?.feature_payload || {};
  const featureLabel = node.is_capital ? "Capitale - Missions" : (FEATURE_LABELS[feature] || feature);
  const neighbors = roads
    .filter((road) => road.from_node_id === progression.current_node_id || road.to_node_id === progression.current_node_id)
    .map((road) => {
      const target = road.from_node_id === progression.current_node_id ? road.to_node_id : road.from_node_id;
      return { ...road, target };
    })
    .filter((road) => road.target === node.id);
  const road = neighbors[0];
  const isCurrent = progression.current_node_id === node.id;
  const stationAvailable = isCurrent && (feature === "station" || node.is_capital);
  const garageAvailable = isCurrent && (feature === "garage" || node.is_capital);
  const fuel = Number(progression.fuel ?? 35);
  const capacity = Number(progression.fuel_capacity || 35);
  const tankFull = fuel >= capacity;
  const fuelPrice = Math.max(6, Math.round((capacity - fuel) * (payload.fuel_price || 38) / 35));
  const repairPrice = payload.repair_price || 26;
  const needsRepair = Boolean(progression.repairs_needed) || Number(progression.durability ?? 100) < 100;
  return `
    <aside class="node-panel">
      <div class="city-card-head">
        ${landmarkFor(node.id) ? '<img class="city-landmark" src="' + landmarkFor(node.id) + '" alt="" />' : ''}
        <div>
          <span class="eyebrow">${displayCountry(node.country)}</span>
          <h2>${displayCity(node.city)}</h2>
        </div>
      </div>
      <dl>
        <div><dt>Case</dt><dd>${featureLabel}</dd></div>
        <div><dt>Météo</dt><dd>${WEATHER_LABEL[node.weather] || node.weather}</dd></div>
        ${road ? `<div><dt>Route</dt><dd>${ROAD_LABEL[road.road_type] || road.road_type}</dd></div>` : ""}
        ${road ? `<div><dt>Coût</dt><dd>${road.cost_coins} pièces / ${road.fuel_cost} L</dd></div>` : ""}
        ${road ? `<div><dt>Usure</dt><dd>${ROAD_DURABILITY_COST[road.road_type] || 10} durabilité</dd></div>` : ""}
        ${road ? `<div><dt>Profil</dt><dd>${ROAD_SPEED_LABEL[road.road_type] || "route lente"}</dd></div>` : ""}
      </dl>
      ${stationAvailable || garageAvailable ? `
        <div class="service-actions">
          ${stationAvailable ? `<button class="service-button fuel" data-use-service="station" ${canAct && !tankFull ? "" : "disabled"} type="button">Plein <small>${tankFull ? "réservoir plein" : fuelPrice + " pièces"}</small></button>` : ""}
          ${garageAvailable ? `<button class="service-button repair" data-use-service="garage" ${canAct && needsRepair ? "" : "disabled"} type="button">Réparer <small>${needsRepair ? repairPrice + " pièces" : "en pleine forme"}</small></button>` : ""}
        </div>
      ` : ""}
      ${tasksForNode(node, cityStates, canAct, isCurrent, session, missionsCollapsed)}
    </aside>
  `;
}


function countryPaths(layerClass, includeTitle = false) {
  return EUROPE_BOARD_PATHS.flatMap((country) => (
    country.paths.map((path) => (
      '<path class="' + layerClass + ' biome-' + country.biome + '" d="' + path + '">' + (includeTitle ? "<title>" + country.name + "</title>" : "") + "</path>"
    ))
  )).join("");
}


function countryLabels() {
  return '<g class="country-labels">' + EUROPE_BOARD_LABELS.map(([label, x, y, size]) => (
    '<text class="country-name' + (size === "large" ? " country-name-large" : "") + '" x="' + x + '" y="' + y + '">' + label + "</text>"
  )).join("") + "</g>";
}


// Fond de plateau (côtes, relief, décor, noms de pays) : environ 90 % du poids de la carte
// et identique pendant toute la partie. Il est construit une seule fois puis gardé dans la
// page (voir mountBoardStatic dans GamePage) au lieu d'être réanalysé à chaque rendu.
let boardStaticCache = { key: null, html: "" };

export function boardStaticKey(map) {
  return (map.nodes || []).length + ":" + (map.board_routes || []).length + ":" + (map.width || 0) + "x" + (map.height || 0);
}

const BASE_TILE_CONTEXT = { layer: "base", reach: new Map(), tripRoutes: new Set(), currentRouteId: null, caseLabels: {} };

export function boardStaticLayer(map, part = "terrain") {
  const key = boardStaticKey(map);
  if (boardStaticCache.key !== key) boardStaticCache = { key, html: "", tiles: "" };
  if (part === "tiles") {
    // Cases de route nues : la surbrillance est une couche à part, redessinée à chaque tour.
    if (!boardStaticCache.tiles) {
      const context = { ...BASE_TILE_CONTEXT, caseLabels: CASE_LABEL };
      boardStaticCache.tiles = (map.board_routes || []).map((route) => routeTiles(route, context).tiles).join("");
    }
    return boardStaticCache.tiles;
  }
  if (boardStaticCache.html) return boardStaticCache.html;
  const terrainTransform = `translate(${map.terrain_offset_x || 0} ${map.terrain_offset_y || 0}) scale(${map.terrain_scale_x || 1} ${map.terrain_scale_y || 1})`;
  boardStaticCache.html = (
    '<g class="landmass" transform="' + terrainTransform + '">' +
      countryPaths("shore-water") + countryPaths("shore-sand") + countryPaths("country-land", true) + countryLabels() +
      "</g>" +
      '<g class="board-decor">' + boardDecor(map, EUROPE_BOARD_PATHS) + "</g>"
  );
  return boardStaticCache.html;
}

export const MIN_ZOOM = 0.75;
export const MAX_ZOOM = 3.2;

// Point suivi par la caméra : la Twingo du joueur (ville ou case de route).
export function mapFocus(map, progression) {
  const boardPosition = progression?.board_position || { kind: "city", node_id: progression?.current_node_id };
  if (boardPosition.kind === "route" && boardPosition.x !== undefined) return boardPosition;
  return (map.nodes || []).find((node) => node.id === progression?.current_node_id) || null;
}

// Cadrage de la carte (viewBox) pour un zoom et un décalage donnés. Partagé avec les
// gestes souris/tactile de GamePage pour bouger la carte sans reconstruire la page.
export function computeMapView(map, zoom, panX, panY, focusPoint) {
  const mapWidth = map.width || 980;
  const mapHeight = map.height || 980;
  const aspect = typeof window !== "undefined" && window.innerWidth ? window.innerHeight / window.innerWidth : mapHeight / mapWidth;
  let viewWidth = Math.min(mapWidth, mapWidth / zoom);
  let viewHeight = viewWidth * aspect;
  if (viewHeight > mapHeight) {
    viewHeight = mapHeight / Math.max(1, zoom * 0.85);
    viewWidth = viewHeight / aspect;
  }
  const maxViewX = Math.max(0, mapWidth - viewWidth);
  const maxViewY = Math.max(0, mapHeight - viewHeight);
  const portraitShift = aspect > 1.2 ? viewHeight * 0.22 : 0;
  const x = focusPoint ? Math.max(0, Math.min(maxViewX, focusPoint.x + panX - viewWidth / 2)) : 0;
  const y = focusPoint ? Math.max(0, Math.min(maxViewY, focusPoint.y + panY - viewHeight / 2 + portraitShift)) : 0;
  // Décalage effectivement appliqué une fois les bords de carte atteints.
  const clampedPanX = focusPoint ? x - focusPoint.x + viewWidth / 2 : panX;
  const clampedPanY = focusPoint ? y - focusPoint.y + viewHeight / 2 - portraitShift : panY;
  return { x, y, width: viewWidth, height: viewHeight, panX: clampedPanX, panY: clampedPanY };
}

export function zoomBandFor(zoom) {
  return zoom < 1.15 ? "zoom-wide" : zoom < 1.85 ? "zoom-mid" : "zoom-close";
}

export function MapView(map, progression, skins, selectedNodeId, zoom, cityStates = {}, canAct = true, panX = 0, panY = 0, session = null, missionsCollapsed = false, inventory = [], panelsHidden = false) {
  const nodesById = new Map(map.nodes.map((node) => [node.id, node]));
  const current = nodesById.get(progression.current_node_id);
  const boardPosition = progression.board_position || { kind: "city", node_id: progression.current_node_id };
  const focusPoint = boardPosition.kind === "route" ? boardPosition : current;
  const selected = nodesById.get(selectedNodeId) || current;
  const adjacentIds = new Set();
  if (boardPosition.kind === "city") {
    for (const road of map.roads) {
      if (road.from_node_id === progression.current_node_id) adjacentIds.add(road.to_node_id);
      if (road.to_node_id === progression.current_node_id) adjacentIds.add(road.from_node_id);
    }
  }
  const mapWidth = map.width || 980;
  const mapHeight = map.height || 980;
  const view = computeMapView(map, zoom, panX, panY, focusPoint);
  const viewX = Math.round(view.x);
  const viewY = Math.round(view.y);
  const viewWidth = Math.round(view.width);
  const viewHeight = Math.round(view.height);
  const zoomBand = zoomBandFor(zoom);
  const terrainTransform = `translate(${map.terrain_offset_x || 0} ${map.terrain_offset_y || 0}) scale(${map.terrain_scale_x || 1} ${map.terrain_scale_y || 1})`;

  // Épreuve de carrière : seules les routes de la région sont jouables.
  const regionSet = session?.region_nodes?.length ? new Set(session.region_nodes) : null;
  const playMap = regionSet
    ? { ...map, board_routes: (map.board_routes || []).filter((route) => regionSet.has(route.from_node_id) && regionSet.has(route.to_node_id)) }
    : map;
  const reach = reachableSteps(playMap, progression, canAct);
  const tripRoutes = tripRouteIds(map, inventory, session?.id);
  const routeArt = (map.board_routes || []).map((route) => routeTiles(route, {
    layer: "overlay",
    reach,
    tripRoutes,
    currentRouteId: boardPosition.kind === "route" ? boardPosition.route_id : null,
    caseLabels: CASE_LABEL,
  }));
  const reachNodes = new Map();
  const reachRoutes = new Map();
  for (const [key, value] of reach) {
    const routeId = key.slice(0, key.lastIndexOf(":"));
    const index = Number(key.slice(key.lastIndexOf(":") + 1));
    const route = (map.board_routes || []).find((item) => item.id === routeId);
    if (route && (index === 0 || index === route.case_count)) {
      const nodeId = index === 0 ? route.from_node_id : route.to_node_id;
      if (!reachNodes.has(nodeId) || reachNodes.get(nodeId) > value.step) reachNodes.set(nodeId, value.step);
      if (!reachRoutes.has(nodeId) || reachNodes.get(nodeId) === value.step) reachRoutes.set(nodeId, routeId);
    }
  }
  const scale = pinScale(zoom);
  const offsets = medallionLayout(map.nodes, scale);
  const pins = [...map.nodes].sort((a, b) => a.y - b.y).map((node) => {
    const feature = cityStates[node.id]?.feature_type || node.node_type;
    const current = progression.current_node_id === node.id && boardPosition.kind === "city";
    const reachable = reachNodes.has(node.id);
    return cityPin(node, {
      scale,
      current,
      reachable,
      reachStep: reachNodes.get(node.id) || 0,
      moveRoute: reachRoutes.get(node.id) || null,
      offset: offsets.get(node.id),
      visited: (progression.visited_nodes || []).includes(node.id),
      showLabel: node.is_capital || current || reachable || zoom >= 1.7,
      icon: NODE_TYPES[feature] || null,
      outside: Boolean(regionSet && !regionSet.has(node.id)),
    });
  }).join("");

  return `
    <section class="map-workbench">
      <div class="map-toolbar">
        <div class="legend">
          <span><i class="legend-road autoroute"></i>Autoroute</span>
          <span><i class="legend-road nationale"></i>Nationale</span>
          <span><i class="legend-road departementale"></i>Départementale</span>
        </div>
        <div class="toolbar-buttons">
          <button class="icon-button" title="Zoom arrière" aria-label="Zoom arrière" data-action="zoom-out" type="button">−</button>
          <button class="icon-button" title="Centrer" aria-label="Centrer" data-action="zoom-reset" type="button">⌖</button>
          <button class="icon-button" title="Zoom avant" aria-label="Zoom avant" data-action="zoom-in" type="button">+</button>
          <button class="icon-button" title="Ouest" aria-label="Ouest" data-action="pan-west" type="button">←</button>
          <button class="icon-button" title="Nord" aria-label="Nord" data-action="pan-north" type="button">↑</button>
          <button class="icon-button" title="Sud" aria-label="Sud" data-action="pan-south" type="button">↓</button>
          <button class="icon-button" title="Est" aria-label="Est" data-action="pan-east" type="button">→</button>
          <button class="icon-button panel-toggle ${panelsHidden ? "is-active" : ""}" title="${panelsHidden ? "Afficher les panneaux (H)" : "Masquer les panneaux pour voir la carte (H)"}" aria-label="${panelsHidden ? "Afficher les panneaux" : "Masquer les panneaux"}" aria-pressed="${panelsHidden ? "true" : "false"}" data-action="toggle-panels" type="button">${panelsHidden ? '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5C6.5 5 2.7 9.2 1.5 12c1.2 2.8 5 7 10.5 7s9.3-4.2 10.5-7C21.3 9.2 17.5 5 12 5Zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8Z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 4.3 4.3 3 21 19.7 19.7 21l-3.1-3.1A11 11 0 0 1 12 19C6.5 19 2.7 14.8 1.5 12a13 13 0 0 1 4.3-5.3L3 4.3ZM12 5c5.5 0 9.3 4.2 10.5 7a12.6 12.6 0 0 1-3.2 4.4L16 13.1A4 4 0 0 0 10.9 8L8.6 5.7C9.7 5.3 10.8 5 12 5Z" fill="currentColor"/></svg>'}</button>
        </div>
      </div>
      <div class="map-stage">
        <svg class="europe-map board-map ${zoomBand}" preserveAspectRatio="xMidYMid slice" viewBox="${viewX} ${viewY} ${viewWidth} ${viewHeight}" role="img" aria-label="Carte EuroTwingo">
          <defs>
            ${boardDefs()}
            <symbol id="icon-fuel" viewBox="0 0 24 24"><path d="M6 3h8v18H5V4c0-.6.4-1 1-1Zm2 4h4V5H8v2Zm7 1 3 3v8c0 1.3 2 1.3 2 0v-5h-2v-3l-3-3Z"/></symbol>
            <symbol id="icon-garage" viewBox="0 0 24 24"><path d="M3 10 12 3l9 7v11h-4v-7H7v7H3V10Zm6 11v-5h6v5H9Z"/></symbol>
            <symbol id="icon-task" viewBox="0 0 24 24"><path d="M6 3h12v18H6V3Zm3 4h6v2H9V7Zm0 4h6v2H9v-2Zm0 4h4v2H9v-2Z"/></symbol>
            <symbol id="icon-card" viewBox="0 0 24 24"><path d="M6 4 18 2l3 16-12 2L6 4Zm-3 4h3l2 12h10v2H3V8Z"/></symbol>
            <symbol id="icon-toll" viewBox="0 0 24 24"><path d="M4 5h16v4H4V5Zm2 6h12v8H6v-8Zm2 2v4h2v-4H8Zm4 0v4h2v-4h-2Z"/></symbol>
            <symbol id="icon-weather" viewBox="0 0 24 24"><path d="M8 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11-2 5 5 0 0 0 1 10Zm1 3h2v-2H9v2Zm4 0h2v-2h-2v2Z"/></symbol>
            <symbol id="icon-bonus" viewBox="0 0 24 24"><path d="M12 2 9 9H2l6 4-3 8 7-5 7 5-3-8 6-4h-7l-3-7Z"/></symbol>
            <symbol id="icon-event" viewBox="0 0 24 24"><path d="M11 2h2v12h-2V2Zm1 20a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/></symbol>
            <symbol id="icon-city" viewBox="0 0 24 24"><path d="M4 21V7h5v14H4Zm7 0V3h6v18h-6Zm8 0V10h3v11h-3Z"/></symbol>
            <symbol id="icon-capital" viewBox="0 0 24 24"><path d="M12 2 15 8l7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6Z"/></symbol>
          </defs>
          <rect class="sea" x="0" y="0" width="${mapWidth}" height="${mapHeight}"></rect>
          <g class="board-static-slot" data-static-part="terrain" data-static-key="${boardStaticKey(map)}"></g>
          <g class="board-trip">${routeArt.map((item) => item.trip).join("")}</g>
          <g class="board-static-slot board-routes" data-static-part="tiles" data-static-key="${boardStaticKey(map)}"></g>
          <g class="board-routes board-highlights">${routeArt.map((item) => item.tiles).join("")}</g>
          <g class="board-pins">${pins}</g>
          ${playerMarkers(session, skins, nodesById, map.board_routes || [], zoom)}
        </svg>
        ${mapLeaderboard(session, skins)}
        ${selectedPanel(selected, map.roads, map.board_routes || [], progression, cityStates, canAct, session, missionsCollapsed)}
        ${dicePanel(playMap, progression, nodesById, canAct, session)}
      </div>
    </section>
  `;
}


let backdropCache = { key: null, html: "" };

export function BoardBackdrop(map) {
  const key = (map.nodes || []).length + ":" + (map.board_routes || []).length;
  if (backdropCache.key === key) return backdropCache.html;
  const width = map.width || 2300;
  const height = map.height || 1400;
  const terrainTransform = "translate(" + (map.terrain_offset_x || 0) + " " + (map.terrain_offset_y || 0) + ") scale(" + (map.terrain_scale_x || 1) + " " + (map.terrain_scale_y || 1) + ")";
  const context = { reach: new Map(), tripRoutes: new Set(), currentRouteId: null, caseLabels: CASE_LABEL };
  const routes = (map.board_routes || []).map((route) => routeTiles(route, context).tiles).join("");
  const backdropOffsets = medallionLayout(map.nodes || [], 0.95);
  const pins = [...(map.nodes || [])].sort((a, b) => a.y - b.y).map((node) => cityPin(node, { scale: 0.95, showLabel: node.is_capital, icon: null, offset: backdropOffsets.get(node.id) })).join("");
  backdropCache = {
    key,
    html: '<svg class="europe-map board-map backdrop-map" viewBox="0 0 ' + width + " " + height + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' + boardDefs() + "</defs>" +
      '<rect class="sea" x="0" y="0" width="' + width + '" height="' + height + '"></rect>' +
      '<g class="landmass" transform="' + terrainTransform + '">' + countryPaths("shore-water") + countryPaths("shore-sand") + countryPaths("country-land") + "</g>" +
      '<g class="board-decor">' + boardDecor(map, EUROPE_BOARD_PATHS) + "</g>" +
      '<g class="board-routes">' + routes + "</g>" +
      '<g class="board-pins">' + pins + "</g></svg>",
  };
  return backdropCache.html;
}
