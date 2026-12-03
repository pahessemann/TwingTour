import { escapeHtml } from "../services/html.js";

// Illustrated board rendering: terrain decor, road tiles, city pins, player tokens.

export const ROAD_COLORS = {
  autoroute: { top: "#ef6b5b", lip: "#b8473b" },
  nationale: { top: "#3f80e0", lip: "#2a58a8" },
  departementale: { top: "#66c04a", lip: "#428b2e" },
};

const LANDMARK_IDS = new Set([
  "AMS", "ANK", "ATH", "BEL", "BER", "BRA", "BRU", "BUC", "BUD", "CHS", "CPH", "DUB", "HEL", "IST", "KYI", "LIS", "LJU", "LON",
  "MAD", "MIN", "MOS", "OSL", "PAR", "PRG", "RIG", "ROM", "SJJ", "SKP", "SOF", "STO", "TAL", "TIR", "VIE", "VIL", "WAR", "ZAG",
]);

const FRENCH_NAMES = {
  Athens: "Athènes", Belgrade: "Belgrade", Brussels: "Bruxelles", Bucharest: "Bucarest", Cologne: "Cologne", Copenhagen: "Copenhague",
  Geneva: "Genève", Gothenburg: "Göteborg", Hamburg: "Hambourg", Kyiv: "Kiev", Lisbon: "Lisbonne", London: "Londres", Milan: "Milan",
  Moscow: "Moscou", Munich: "Munich", Naples: "Naples", Odesa: "Odessa", Rome: "Rome", Seville: "Séville", "Saint Petersburg": "Saint-Pétersbourg",
  Valencia: "Valence", Venice: "Venise", Vienna: "Vienne", Warsaw: "Varsovie", Prague: "Prague", Turin: "Turin", Edinburgh: "Édimbourg",
  "Nizhny Novgorod": "Nijni Novgorod", "Veliky Novgorod": "Novgorod", "Rostov-on-Don": "Rostov", Krakow: "Cracovie", Gdansk: "Gdansk",
  Vilnius: "Vilnius", Chisinau: "Chisinau", Tirana: "Tirana", Skopje: "Skopje", Dublin: "Dublin", Glasgow: "Glasgow",
};

export function displayCity(name) {
  return FRENCH_NAMES[name] || name;
}

const FRENCH_COUNTRIES = {
  Albania: "Albanie", Austria: "Autriche", Belarus: "Biélorussie", Belgium: "Belgique", "Bosnia and Herzegovina": "Bosnie-Herzégovine",
  Bulgaria: "Bulgarie", Croatia: "Croatie", Czechia: "Tchéquie", Denmark: "Danemark", Estonia: "Estonie", Finland: "Finlande",
  France: "France", Germany: "Allemagne", Greece: "Grèce", Hungary: "Hongrie", Ireland: "Irlande", Italy: "Italie", Latvia: "Lettonie",
  Lithuania: "Lituanie", Moldova: "Moldavie", Netherlands: "Pays-Bas", "North Macedonia": "Macédoine du Nord", Norway: "Norvège",
  Poland: "Pologne", Portugal: "Portugal", Romania: "Roumanie", Russia: "Russie", Serbia: "Serbie", Slovakia: "Slovaquie",
  Slovenia: "Slovénie", Spain: "Espagne", Sweden: "Suède", Switzerland: "Suisse", Turkey: "Turquie", Ukraine: "Ukraine",
  "United Kingdom": "Royaume-Uni",
};

export function displayCountry(name) {
  return FRENCH_COUNTRIES[name] || name;
}

export function landmarkFor(nodeId) {
  return LANDMARK_IDS.has(nodeId) ? "/assets/landmarks/" + nodeId + ".webp" : null;
}

export function skinImage(skin) {
  return skin?.asset && !skin.asset.startsWith("data:") ? skin.asset : "/assets/cars/twingo-1.webp";
}

// ---------------------------------------------------------------------------
// SVG defs: sea, land, decor sprites

export function boardDefs() {
  return `
    <linearGradient id="sea-gradient" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#5cc6d8" />
      <stop offset=".55" stop-color="#3aaecb" />
      <stop offset="1" stop-color="#2b90b8" />
    </linearGradient>
    <filter id="soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#1b3340" flood-opacity=".28" />
    </filter>
    <filter id="reach-glow" x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#fff6b0" flood-opacity=".95" />
    </filter>
    <clipPath id="medallion-clip" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5" /></clipPath>
    <radialGradient id="medallion-sky" cx=".5" cy=".35" r=".7">
      <stop offset="0" stop-color="#e9f8ff" />
      <stop offset="1" stop-color="#a8dcf2" />
    </radialGradient>
    <symbol id="d-wave" viewBox="0 0 34 10"><path d="M2 7c4-5 8-5 11 0s8 5 11 0 7-5 8-2" fill="none" stroke="#e9fbff" stroke-width="2.2" stroke-linecap="round" opacity=".7"/></symbol>
    <symbol id="d-pine" viewBox="0 0 40 54"><ellipse cx="21" cy="49" rx="12" ry="3.5" fill="#1d3b24" opacity=".22"/><rect x="18.2" y="38" width="4" height="10" rx="1.5" fill="#7b5535"/><path d="M20 3 33 25h-7l9 15H5l9-15H7Z" fill="#4c9b55" stroke="#25502f" stroke-width="1.8" stroke-linejoin="round"/><path d="M20 3 33 25h-7l9 15H20Z" fill="#2f7341" opacity=".85"/><path d="M16 14l-4 7M14 30l-4 6" stroke="#7cc47a" stroke-width="1.6" stroke-linecap="round"/></symbol>
    <symbol id="d-snow-pine" viewBox="0 0 40 54"><ellipse cx="21" cy="49" rx="12" ry="3.5" fill="#1d3b24" opacity=".2"/><rect x="18.2" y="38" width="4" height="10" rx="1.5" fill="#7b5535"/><path d="M20 3 33 25h-7l9 15H5l9-15H7Z" fill="#3f8a55" stroke="#25502f" stroke-width="1.8" stroke-linejoin="round"/><path d="M20 3 33 25h-7l9 15H20Z" fill="#2b6942" opacity=".85"/><path d="M20 3l6 10c-3 2-9 2-12 0Z M10 25c4 2 16 2 20 0l-2-3H12Z" fill="#f4fbff"/></symbol>
    <symbol id="d-oak" viewBox="0 0 40 46"><ellipse cx="21" cy="42" rx="12" ry="3.5" fill="#1d3b24" opacity=".22"/><rect x="18" y="28" width="5" height="13" rx="2" fill="#7b5535"/><circle cx="20.5" cy="19" r="14" fill="#5fae4e" stroke="#2c5a2c" stroke-width="1.8"/><path d="M28 9a14 14 0 0 1-2 23 14 14 0 0 1-12 1c8-2 14-10 14-24Z" fill="#3f8a3c" opacity=".7"/><circle cx="15" cy="14" r="4" fill="#8bd06f" opacity=".8"/></symbol>
    <symbol id="d-olive" viewBox="0 0 40 42"><ellipse cx="21" cy="38" rx="11" ry="3" fill="#3b3a1d" opacity=".2"/><path d="M19 37c0-6-1-10-4-13M21 37c0-5 2-9 5-11" stroke="#7b5535" stroke-width="3.2" stroke-linecap="round" fill="none"/><ellipse cx="20" cy="17" rx="15" ry="11" fill="#9ab765" stroke="#4c5f2c" stroke-width="1.8"/><ellipse cx="25" cy="20" rx="9" ry="6" fill="#7c9a4d" opacity=".75"/></symbol>
    <symbol id="d-field" viewBox="0 0 52 32"><path d="M3 18 27 6l22 10-24 13Z" fill="#e7cf6a" stroke="#a88b36" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 18l19-9M16 21l19-9M22 24l19-9" stroke="#c9ac48" stroke-width="1.6" stroke-linecap="round"/></symbol>
    <symbol id="d-meadow" viewBox="0 0 52 32"><path d="M3 18 27 6l22 10-24 13Z" fill="#b7da73" stroke="#6e9b3c" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 18l19-9M16 21l19-9M22 24l19-9" stroke="#98c35a" stroke-width="1.6" stroke-linecap="round"/></symbol>
    <symbol id="d-tuft" viewBox="0 0 30 20"><path d="M6 17c1-6 0-9-2-12M10 17c0-5 2-9 5-12M15 17c0-4-1-7-3-9M20 17c1-5 3-7 6-9M24 17c0-3 0-5-2-7" stroke="#9e9a3e" stroke-width="2" stroke-linecap="round" fill="none"/></symbol>
    <symbol id="d-mountain" viewBox="0 0 60 48"><ellipse cx="31" cy="44" rx="25" ry="3.5" fill="#2a3326" opacity=".2"/><path d="M3 43 24 9l9 12 6-8 18 30Z" fill="#a6aeb6" stroke="#566069" stroke-width="1.8" stroke-linejoin="round"/><path d="M24 9l9 12-5 22h29L39 13l-6 8Z" fill="#7d8790" opacity=".85"/></symbol>
    <symbol id="d-snow-mountain" viewBox="0 0 60 48"><ellipse cx="31" cy="44" rx="25" ry="3.5" fill="#2a3326" opacity=".2"/><path d="M3 43 24 7l9 13 6-8 18 31Z" fill="#a1aab3" stroke="#566069" stroke-width="1.8" stroke-linejoin="round"/><path d="M24 7l9 13-5 23h29L39 12l-6 8Z" fill="#78838d" opacity=".85"/><path d="M24 7l7 10-3 2-3-3-4 4-3-2Z M39 12l6 10-3 1-3-3-3 2-2-2Z" fill="#f6fbff" stroke="#566069" stroke-width="1" stroke-linejoin="round"/></symbol>
    <symbol id="d-hill" viewBox="0 0 60 40"><ellipse cx="31" cy="36" rx="25" ry="3" fill="#2a3326" opacity=".16"/><path d="M4 35c6-14 16-24 26-24s21 10 26 24Z" fill="#c2b277" stroke="#7a6d3c" stroke-width="1.8"/><path d="M30 11c10 0 21 10 26 24H34c4-8 2-17-4-24Z" fill="#a79659" opacity=".8"/></symbol>
  `;
}

// ---------------------------------------------------------------------------
// Procedural decor: forests, fields, steppe and mountain ranges on land only

const MOUNTAIN_RANGES = [
  { type: "d-snow-mountain", points: [[478, 902], [520, 914], [560, 920], [600, 926], [632, 936]] },
  { type: "d-snow-mountain", points: [[742, 868], [764, 846], [792, 832], [826, 826], [862, 812], [900, 806], [940, 808], [978, 822], [1010, 838]] },
  { type: "d-mountain", points: [[1088, 768], [1130, 752], [1180, 750], [1232, 768], [1280, 800], [1302, 846], [1296, 896], [1262, 930]] },
  { type: "d-mountain", points: [[1040, 905], [1076, 930], [1110, 990], [1148, 1020]] },
  { type: "d-mountain", points: [[1190, 1000], [1232, 996], [1284, 998]] },
  { type: "d-mountain", points: [[880, 905], [905, 940], [935, 985], [968, 1030], [1004, 1078]] },
  { type: "d-snow-mountain", points: [[952, 292], [978, 240], [1012, 190], [1060, 146], [1112, 112], [1170, 84], [1230, 64]] },
  { type: "d-mountain", points: [[1958, 500], [1968, 560], [1976, 620], [1984, 690], [1990, 760], [1994, 820]] },
  { type: "d-snow-mountain", points: [[1690, 1006], [1740, 1022], [1790, 1040], [1840, 1060]] },
  { type: "d-hill", points: [[1470, 1150], [1530, 1180], [1600, 1190], [1660, 1170]] },
  { type: "d-hill", points: [[400, 940], [440, 945], [500, 960]] },
  { type: "d-mountain", points: [[572, 330], [600, 312], [626, 300]] },
  { type: "d-hill", points: [[650, 830], [672, 852], [690, 870]] },
];

const BIOME_DECOR = {
  west: { chance: 0.36, pool: [["d-meadow", 0.32], ["d-field", 0.18], ["d-oak", 0.38], ["d-pine", 0.12]] },
  south: { chance: 0.32, pool: [["d-olive", 0.45], ["d-field", 0.3], ["d-hill", 0.12], ["d-oak", 0.13]] },
  north: { chance: 0.5, pool: [["d-pine", 0.78], ["d-snow-pine", 0.16], ["d-oak", 0.06]] },
  forest: { chance: 0.44, pool: [["d-pine", 0.62], ["d-oak", 0.18], ["d-meadow", 0.12], ["d-field", 0.08]] },
  steppe: { chance: 0.34, pool: [["d-field", 0.48], ["d-tuft", 0.34], ["d-olive", 0.08], ["d-hill", 0.1]] },
  mountain: { chance: 0.5, pool: [["d-snow-mountain", 0.5], ["d-pine", 0.35], ["d-meadow", 0.15]] },
};

const SPRITE_SIZE = {
  "d-pine": [24, 32], "d-snow-pine": [24, 32], "d-oak": [26, 30], "d-olive": [26, 27], "d-field": [44, 27], "d-meadow": [44, 27],
  "d-tuft": [22, 15], "d-mountain": [58, 46], "d-snow-mountain": [62, 50], "d-hill": [54, 36], "d-wave": [30, 9],
};

let decorCache = { key: null, html: "" };

function rng(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(pool, roll) {
  let total = 0;
  for (const [type, weight] of pool) {
    total += weight;
    if (roll <= total) return type;
  }
  return pool[pool.length - 1][0];
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function buildObstacleGrid(map) {
  const cell = 60;
  const grid = new Map();
  const add = (cx, cy, item) => {
    const key = cx + ":" + cy;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(item);
  };
  for (const route of map.board_routes || []) {
    for (let i = 0; i < route.cases.length - 1; i += 1) {
      const a = route.cases[i];
      const b = route.cases[i + 1];
      const segment = { kind: "road", a, b };
      const minX = Math.floor(Math.min(a.x, b.x) / cell) - 1;
      const maxX = Math.floor(Math.max(a.x, b.x) / cell) + 1;
      const minY = Math.floor(Math.min(a.y, b.y) / cell) - 1;
      const maxY = Math.floor(Math.max(a.y, b.y) / cell) + 1;
      for (let x = minX; x <= maxX; x += 1) for (let y = minY; y <= maxY; y += 1) add(x, y, segment);
    }
  }
  for (const node of map.nodes || []) {
    for (let x = -2; x <= 2; x += 1) for (let y = -2; y <= 2; y += 1) add(Math.floor(node.x / cell) + x, Math.floor(node.y / cell) + y, { kind: "city", node });
  }
  return (x, y) => {
    let road = Infinity;
    let city = Infinity;
    for (const item of grid.get(Math.floor(x / cell) + ":" + Math.floor(y / cell)) || []) {
      if (item.kind === "road") road = Math.min(road, segmentDistance(x, y, item.a.x, item.a.y, item.b.x, item.b.y));
      else city = Math.min(city, Math.hypot(x - item.node.x, y - item.node.y));
    }
    return { road, city };
  };
}

function buildLandTester(countries, map) {
  if (typeof document === "undefined") return () => null;
  const context = document.createElement("canvas").getContext("2d");
  const ox = map.terrain_offset_x || 0;
  const oy = map.terrain_offset_y || 0;
  const sx = map.terrain_scale_x || 1;
  const sy = map.terrain_scale_y || 1;
  const shapes = [];
  for (const country of countries) {
    for (const d of country.paths) {
      const numbers = d.match(/-?\d+(\.\d+)?/g).map(Number);
      let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
      for (let i = 0; i < numbers.length; i += 2) {
        minX = Math.min(minX, numbers[i]); maxX = Math.max(maxX, numbers[i]);
        minY = Math.min(minY, numbers[i + 1]); maxY = Math.max(maxY, numbers[i + 1]);
      }
      shapes.push({ path: new Path2D(d), minX, minY, maxX, maxY, country });
    }
  }
  return (x, y) => {
    const tx = (x - ox) / sx;
    const ty = (y - oy) / sy;
    for (const shape of shapes) {
      if (tx < shape.minX || tx > shape.maxX || ty < shape.minY || ty > shape.maxY) continue;
      if (context.isPointInPath(shape.path, tx, ty)) return shape.country;
    }
    return null;
  };
}

function sprite(type, x, y, scale = 1) {
  const [w, h] = SPRITE_SIZE[type];
  const width = w * scale;
  const height = h * scale;
  return '<use href="#' + type + '" x="' + (x - width / 2).toFixed(1) + '" y="' + (y - height).toFixed(1) + '" width="' + width.toFixed(1) + '" height="' + height.toFixed(1) + '"/>';
}

export function boardDecor(map, countries) {
  const key = (map.board_routes || []).length + ":" + (map.nodes || []).length + ":" + countries.length;
  if (decorCache.key === key) return decorCache.html;
  const landAt = buildLandTester(countries, map);
  const obstacles = buildObstacleGrid(map);
  const random = rng(1993);
  const items = [];
  const width = map.width || 2300;
  const height = map.height || 1400;

  for (const range of MOUNTAIN_RANGES) {
    for (let i = 0; i < range.points.length - 1; i += 1) {
      const [ax, ay] = range.points[i];
      const [bx, by] = range.points[i + 1];
      const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 24));
      for (let s = 0; s < steps; s += 1) {
        const t = s / steps;
        const x = ax + (bx - ax) * t + (random() - 0.5) * 16;
        const y = ay + (by - ay) * t + (random() - 0.5) * 18;
        const near = obstacles(x, y);
        if (near.road < 20 || near.city < 46 || !landAt(x, y - 4)) continue;
        items.push([y, sprite(range.type, x, y, 0.95 + random() * 0.5)]);
      }
    }
  }

  const step = 30;
  for (let gy = step / 2; gy < height; gy += step) {
    for (let gx = step / 2; gx < width; gx += step) {
      const x = gx + (random() - 0.5) * step * 0.8;
      const y = gy + (random() - 0.5) * step * 0.8;
      const roll = random();
      const country = landAt(x, y);
      if (!country) {
        if (roll < 0.05 && !landAt(x + 26, y) && !landAt(x - 26, y) && !landAt(x, y + 22) && !landAt(x, y - 22)) {
          items.push([y - 400, sprite("d-wave", x, y, 0.8 + random() * 0.6)]);
        }
        continue;
      }
      let biome = BIOME_DECOR[country.biome] || BIOME_DECOR.west;
      if (country.biome === "north" && y < 260) biome = { chance: 0.5, pool: [["d-snow-pine", 0.7], ["d-pine", 0.3]] };
      if (roll > biome.chance) continue;
      const near = obstacles(x, y);
      if (near.road < 19 || near.city < 52) continue;
      const type = pick(biome.pool, random());
      if ((type === "d-field" || type === "d-meadow" || type === "d-hill") && near.road < 28) continue;
      items.push([y, sprite(type, x, y, 1.05 + random() * 0.4)]);
    }
  }
  items.sort((a, b) => a[0] - b[0]);
  decorCache = { key, html: items.map((item) => item[1]).join("") };
  return decorCache.html;
}

// ---------------------------------------------------------------------------
// Movement helpers

export function reachableSteps(map, progression, canAct) {
  const reach = new Map();
  const remaining = Number(progression.dice_remaining || 0);
  if (!canAct || remaining <= 0) return reach;
  const board = progression.board_position || { kind: "city", node_id: progression.current_node_id };
  const mark = (route, index, step, target) => {
    const key = route.id + ":" + index;
    if (!reach.has(key)) reach.set(key, { step, target, routeId: route.id });
  };
  for (const route of map.board_routes || []) {
    if (board.kind === "city") {
      if (route.from_node_id !== progression.current_node_id && route.to_node_id !== progression.current_node_id) continue;
      const forward = route.from_node_id === progression.current_node_id;
      const target = forward ? route.to_node_id : route.from_node_id;
      for (let step = 1; step <= Math.min(remaining, route.case_count); step += 1) {
        mark(route, forward ? step : route.case_count - step, step, target);
      }
    } else if (route.id === board.route_id) {
      const index = Number(board.index);
      for (const target of [route.to_node_id, route.from_node_id]) {
        const direction = target === route.to_node_id ? 1 : -1;
        for (let step = 1; step <= remaining; step += 1) {
          const next = index + direction * step;
          if (next < 0 || next > route.case_count) break;
          mark(route, next, step, target);
        }
      }
    }
  }
  return reach;
}

export function tripRouteIds(map, inventory, sessionId) {
  const trips = (inventory || []).filter((card) => card.trajet && card.status === "active" && (!sessionId || !card.session_id || card.session_id === sessionId));
  const ids = new Set();
  if (!trips.length) return ids;
  const adjacency = new Map();
  for (const route of map.board_routes || []) {
    for (const [a, b] of [[route.from_node_id, route.to_node_id], [route.to_node_id, route.from_node_id]]) {
      if (!adjacency.has(a)) adjacency.set(a, []);
      adjacency.get(a).push({ to: b, cost: route.case_count, id: route.id });
    }
  }
  const shortest = (start, goal) => {
    const dist = new Map([[start, 0]]);
    const previous = new Map();
    const open = new Set([start]);
    while (open.size) {
      let current = null;
      for (const node of open) if (current === null || dist.get(node) < dist.get(current)) current = node;
      open.delete(current);
      if (current === goal) break;
      for (const edge of adjacency.get(current) || []) {
        const candidate = dist.get(current) + edge.cost;
        if (candidate < (dist.has(edge.to) ? dist.get(edge.to) : Infinity)) {
          dist.set(edge.to, candidate);
          previous.set(edge.to, { from: current, id: edge.id });
          open.add(edge.to);
        }
      }
    }
    let node = goal;
    while (previous.has(node)) {
      const step = previous.get(node);
      ids.add(step.id);
      node = step.from;
    }
  };
  for (const trip of trips) {
    const cities = trip.trajet.city_ids || [];
    for (let i = 0; i < cities.length - 1; i += 1) shortest(cities[i], cities[i + 1]);
  }
  return ids;
}

// ---------------------------------------------------------------------------
// Road tiles

// context.layer :
//   "base"    -> cases nues, sans surbrillance (dessinées une fois, gardées dans la page) ;
//   "overlay" -> seulement les cases atteignables ou de la route en cours, posées par-dessus ;
//   absent    -> dessin complet (fond du salon).
export function routeTiles(route, context) {
  const colors = ROAD_COLORS[route.road_type] || ROAD_COLORS.nationale;
  const layer = context.layer || "full";
  const onTrip = layer !== "base" && context.tripRoutes.has(route.id);
  const current = layer !== "base" && context.currentRouteId === route.id;
  const height = { autoroute: 17, nationale: 15.5, departementale: 14 }[route.road_type] || 15;
  const parts = [];
  const trip = [];
  for (let i = 1; i < route.cases.length - 1; i += 1) {
    const item = route.cases[i];
    const previous = route.cases[i - 1];
    const next = route.cases[i + 1];
    const angle = Math.atan2(next.y - previous.y, next.x - previous.x) * 180 / Math.PI;
    const spacing = (Math.hypot(item.x - previous.x, item.y - previous.y) + Math.hypot(next.x - item.x, next.y - item.y)) / 2;
    const width = Math.max(height * 1.2, Math.min(58, spacing - 5));
    const x = item.x.toFixed(1);
    const y = item.y.toFixed(1);
    const rect = 'x="' + (-width / 2).toFixed(1) + '" y="' + (-height / 2).toFixed(1) + '" width="' + width.toFixed(1) + '" height="' + height.toFixed(1) + '" rx="' + (height * 0.42).toFixed(1) + '"';
    const rotate = ' rotate(' + angle.toFixed(1) + ')';
    const reach = layer === "base" ? null : context.reach.get(route.id + ":" + i);
    if (layer === "overlay" && !reach && !current) continue;
    const marker = item.kind && item.kind !== "empty" ? '<circle class="tile-marker marker-' + item.kind + '" cx="' + x + '" cy="' + y + '" r="3.3"/>' : "";
    const attrs = reach ? ' data-move-to="' + reach.target + '" data-route-id="' + route.id + '" role="button" tabindex="0"' : "";
    parts.push(
      '<g class="tile' + (reach ? " is-reach" : "") + (current ? " is-current-route" : "") + '"' + attrs + '>' +
        (layer === "overlay" ? "" : '<rect class="tile-lip" fill="' + colors.lip + '" transform="translate(' + x + ' ' + (item.y + 3.2).toFixed(1) + ')' + rotate + '" ' + rect + '/>') +
        '<rect class="tile-top" fill="' + colors.top + '" transform="translate(' + x + ' ' + y + ')' + rotate + '" ' + rect + '/>' +
        marker +
        (reach ? '<text class="tile-step" x="' + x + '" y="' + (item.y + 5).toFixed(1) + '">' + reach.step + '</text>' : "") +
        '<title>' + escapeHtml((context.caseLabels[item.kind] || "Case") + " - case " + item.index + "/" + route.case_count) + '</title>' +
      '</g>',
    );
  }
  if (onTrip) {
    const points = route.cases.map((item) => item.x.toFixed(1) + "," + item.y.toFixed(1)).join(" ");
    trip.push('<polyline class="trip-edge" points="' + points + '"/><polyline class="trip-band" points="' + points + '"/>');
  }
  return { trip: trip.join(""), tiles: parts.join("") };
}

// ---------------------------------------------------------------------------
// Medallion layout: push overlapping capital medallions apart (Balkans, Benelux, Baltics)

const MEDALLION_Y = -56;
const layoutCache = new Map();

export function medallionLayout(nodes, scale) {
  const key = nodes.length + ":" + scale.toFixed(3);
  if (layoutCache.has(key)) return layoutCache.get(key);
  const radius = 37 * scale;
  const gap = 4 * scale;
  const items = nodes.filter((node) => node.is_capital && LANDMARK_IDS.has(node.id)).map((node) => ({
    id: node.id,
    homeX: node.x,
    homeY: node.y + (MEDALLION_Y + 8) * scale,
    x: node.x,
    y: node.y + (MEDALLION_Y + 8) * scale,
  }));
  for (let iteration = 0; iteration < 80; iteration += 1) {
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i];
        const b = items[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = Math.hypot(dx, dy);
        const minimum = radius * 2 + gap;
        if (distance >= minimum) continue;
        if (distance < 0.01) {
          dx = a.homeX <= b.homeX ? 1 : -1;
          dy = 0;
          distance = 1;
        }
        const push = (minimum - distance) / 2;
        const ux = dx / distance;
        const uy = dy / distance;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
    for (const item of items) {
      item.x += (item.homeX - item.x) * 0.04;
      item.y += (item.homeY - item.y) * 0.04;
    }
  }
  const offsets = new Map();
  for (const item of items) {
    const dx = (item.x - item.homeX) / scale;
    const dy = (item.y - item.homeY) / scale;
    if (Math.hypot(dx, dy) > 3) offsets.set(item.id, { dx, dy });
  }
  layoutCache.set(key, offsets);
  return offsets;
}

// ---------------------------------------------------------------------------
// City pins

export function cityPin(node, state) {
  const scale = state.scale;
  const label = escapeHtml(displayCity(node.city));
  const landmark = node.is_capital ? landmarkFor(node.id) : null;
  const move = state.moveRoute ? ' data-move-to="' + node.id + '" data-route-id="' + state.moveRoute + '"' : "";
  const classes = ["pin", node.is_capital ? "is-capital" : "is-town", state.current ? "is-current" : "", state.reachable ? "is-reachable" : "", state.visited ? "is-visited" : "", state.outside ? "is-outside" : "", state.showLabel ? "" : "hide-label"].filter(Boolean).join(" ");
  const labelWidth = Math.max(44, label.length * 8.6 + 20);
  const reachBadge = state.reachStep ? '<g class="pin-step"><circle cx="16" cy="-14" r="10"/><text x="16" y="-10">' + state.reachStep + '</text></g>' : "";
  const featureIcon = state.icon ? '<use class="pin-icon" href="#icon-' + state.icon + '" x="-6.5" y="-6.5" width="13" height="13"/>' : "";
  if (landmark) {
    const offset = state.offset || { dx: 0, dy: 0 };
    const moved = offset.dx || offset.dy;
    const cx = offset.dx.toFixed(1);
    const cy = (MEDALLION_Y + offset.dy).toFixed(1);
    const stem = moved ? '<path class="pin-stem" d="M0 -6 L' + cx + " " + (MEDALLION_Y + offset.dy + 28).toFixed(1) + '"/>' : "";
    return '<g class="' + classes + (moved ? " is-offset" : "") + '" data-node-id="' + node.id + '"' + move + ' tabindex="0" role="button" aria-label="' + label + '" transform="translate(' + node.x + ' ' + node.y + ') scale(' + scale.toFixed(3) + ')">' +
      stem +
      '<circle class="pin-dot" r="9"/>' +
      '<g transform="translate(' + cx + " " + (offset.dy).toFixed(1) + ')">' +
        '<g class="pin-medallion" filter="url(#soft-shadow)"><circle class="pin-ring" cy="' + MEDALLION_Y + '" r="30"/><circle cy="' + MEDALLION_Y + '" r="25.5" fill="url(#medallion-sky)"/>' +
        '<image href="' + landmark + '" x="-25.5" y="' + (MEDALLION_Y - 25.5) + '" width="51" height="51" clip-path="url(#medallion-clip)"/></g>' +
        '<g class="pin-label"><rect x="' + (-labelWidth / 2).toFixed(1) + '" y="-30" width="' + labelWidth.toFixed(1) + '" height="21" rx="7"/><text y="-15">' + label + '</text></g>' +
      '</g>' +
      reachBadge + '</g>';
  }
  return '<g class="' + classes + '" data-node-id="' + node.id + '"' + move + ' tabindex="0" role="button" aria-label="' + label + '" transform="translate(' + node.x + ' ' + node.y + ') scale(' + scale.toFixed(3) + ')">' +
    '<circle class="pin-town" r="' + (node.is_capital ? 14 : 11) + '"/>' + featureIcon +
    '<g class="pin-label"><rect x="' + (-labelWidth / 2).toFixed(1) + '" y="15" width="' + labelWidth.toFixed(1) + '" height="20" rx="7"/><text y="29.5">' + label + '</text></g>' +
    reachBadge + '</g>';
}

// ---------------------------------------------------------------------------
// Player tokens

export function sameSpot(a, b) {
  if (!a || !b) return false;
  const pa = a.board_position || { kind: "city", node_id: a.current_node_id };
  const pb = b.board_position || { kind: "city", node_id: b.current_node_id };
  if ((pa.kind || "city") === "city" && (pb.kind || "city") === "city") return a.current_node_id === b.current_node_id;
  return pa.kind === "route" && pb.kind === "route" && pa.route_id === pb.route_id && Number(pa.index) === Number(pb.index);
}

export function playerToken(player, point, skin, state) {
  const name = escapeHtml(player.display_name || player.email || "Joueur");
  const size = 86 * state.scale;
  const classes = ["token", state.me ? "is-me" : "", state.turn ? "is-turn" : ""].filter(Boolean).join(" ");
  const board = player.board_position || { kind: "city", node_id: player.current_node_id };
  const data = ' data-user-id="' + player.user_id + '" data-x="' + point.x.toFixed(1) + '" data-y="' + point.y.toFixed(1) + '" data-kind="' + (board.kind || "city") + '"' +
    ' data-node="' + escapeHtml(board.node_id || player.current_node_id || "") + '" data-route="' + escapeHtml(board.route_id || "") + '" data-index="' + Number(board.index || 0) + '"';
  return '<g class="' + classes + '"' + data + ' transform="translate(' + point.x.toFixed(1) + ' ' + point.y.toFixed(1) + ')">' +
    '<title>' + name + '</title>' +
    '<ellipse class="token-shadow" cx="0" cy="0" rx="' + (size * 0.36).toFixed(1) + '" ry="' + (size * 0.11).toFixed(1) + '"/>' +
    (state.me ? '<ellipse class="token-ring" cx="0" cy="0" rx="' + (size * 0.44).toFixed(1) + '" ry="' + (size * 0.15).toFixed(1) + '"/>' : "") +
    '<g class="token-car"><image href="' + skinImage(skin) + '" x="' + (-size / 2).toFixed(1) + '" y="' + (-size * 0.68).toFixed(1) + '" width="' + size.toFixed(1) + '" height="' + (size * 0.72).toFixed(1) + '" preserveAspectRatio="xMidYMax meet"/></g>' +
    '</g>';
}
