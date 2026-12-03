// Prototype de conduite arcade, vue de dessus, sur la carte d'une région (saison 1).
// Tout tourne côté navigateur : le module monte son propre calque plein écran et le retire en sortant.
import { EUROPE_BOARD_PATHS } from "../assets/europeBoard.js";
import { boardDecor, boardDefs, displayCity, landmarkFor } from "./BoardArt.js";
import { escapeHtml } from "../services/html.js";

// Pixels de décor par unité de carte : 5 en région, moins pour l'Europe entière (mémoire du navigateur).
function rasterFor(bounds) { return Math.min(5, Math.sqrt(20e6 / (bounds.w * bounds.h))); }
const ROAD = {
  autoroute: { width: 16, max: 40, fuel: 0.095, border: "#e2574c", label: "Autoroute" },
  nationale: { width: 13, max: 32, fuel: 0.105, border: "#3f80e0", label: "Nationale" },
  departementale: { width: 10, max: 26, fuel: 0.12, border: "#5cb848", label: "Départementale" },
};
const BIOME_FILL = { west: "#9dd06a", south: "#c3d474", north: "#8cc781", forest: "#8bc565", steppe: "#cfd683", mountain: "#a9d27d" };
const CITY_RADIUS = 13;
const OFFROAD_MAX = 10;
const WATER_MAX = 4;
const CITY_MAX = 22;
const TANK = 35;
// Un arrêt au plein ou au garage dure 3 secondes, quelle que soit la quantité.
const SERVICE_SECONDS = 3;
// Le plein démarre sous cette vitesse (environ 30 km/h) si on lâche l'accélérateur.
const SERVICE_SPEED = 9;
// Tolérance radar, en km/h au-dessus de la limite.
const RADAR_TOLERANCE = 10;
// Autonomie ×1,5 : toutes les consommations sont divisées par 1,5 (joueur et rivaux).
const FUEL_FACTOR = 1 / 1.5;
const RESERVE = 7;
const AIRE_PRICE = 1.2;
const TOW_COST = 40;
const TOW_VP = 3;
const TOW_SPEED = 34;
const TOLL_PER_UNIT = 0.08;
const FUEL_PRICE = 0.8;
const TARGET_VP = 50;
// Rythme général des rivaux (1 = vitesse de base de chaque personnalité).
const RIVAL_PACE = 1.12;
const RIVAL_STYLE = {
  "Mamie Rallye": { color: "#d7263d", pace: 0.74, roads: { autoroute: 1.3, nationale: 1, departementale: 1.25 }, refuelBelow: 0.45, pick: "random", breakdown: 0 },
  "Jojo Diesel": { color: "#2f9e5b", pace: 0.78, roads: { autoroute: 0.85, nationale: 1.2, departementale: 1.6 }, refuelBelow: 0.05, pick: "random", breakdown: 0.18 },
  "Coco Capot": { color: "#8e44ad", pace: 0.75, roads: { autoroute: 1.1, nationale: 1, departementale: 1.1 }, refuelBelow: 0.3, pick: "random", breakdown: 0 },
  "Heidi Lacets": { color: "#e67e22", pace: 0.79, roads: { autoroute: 1.05, nationale: 1, departementale: 1.05 }, refuelBelow: 0.25, pick: "random", breakdown: 0 },
  "Dédé Démarreur": { color: "#795548", pace: 0.72, roads: { autoroute: 1, nationale: 1, departementale: 1.2 }, refuelBelow: 0.5, pick: "random", breakdown: 0 },
  "Olaf Verglas": { color: "#1e88e5", pace: 0.79, roads: { autoroute: 0.9, nationale: 1.1, departementale: 1.5 }, refuelBelow: 0.45, pick: "random", breakdown: 0 },
  "Nanou Nationale": { color: "#ec407a", pace: 0.74, roads: { autoroute: 1.25, nationale: 0.95, departementale: 1.3 }, refuelBelow: 0.35, pick: "random", breakdown: 0 },
  "Dragan Nitro": { color: "#37474f", pace: 0.8, roads: { autoroute: 0.95, nationale: 1.05, departementale: 1.3 }, refuelBelow: 0.15, pick: "random", breakdown: 0.18 },
  "Titi Turbo": { color: "#00897b", pace: 0.79, roads: { autoroute: 0.9, nationale: 1.15, departementale: 1.45 }, refuelBelow: 0.2, pick: "random", breakdown: 0.18 },
  "Baronne Bitume": { color: "#5e35b1", pace: 0.81, roads: { autoroute: 0.95, nationale: 1.1, departementale: 1.4 }, refuelBelow: 0.3, pick: "random", breakdown: 0 },
};

// ---------------------------------------------------------------------------
// Monde : routes, villes, graphe

function buildWorld(map, regionIds) {
  const region = new Set(regionIds);
  const nodes = map.nodes.filter((node) => region.has(node.id));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const routes = map.board_routes.filter((route) => region.has(route.from_node_id) && region.has(route.to_node_id))
    .map((route) => {
      const points = route.cases.map((item) => ({ x: item.x, y: item.y }));
      const xs = points.map((p) => p.x); const ys = points.map((p) => p.y);
      return { ...route, points, bbox: { x0: Math.min(...xs) - 12, x1: Math.max(...xs) + 12, y0: Math.min(...ys) - 12, y1: Math.max(...ys) + 12 } };
    });
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const route of routes) for (const p of route.points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  for (const node of nodes) { minX = Math.min(minX, node.x); maxX = Math.max(maxX, node.x); minY = Math.min(minY, node.y); maxY = Math.max(maxY, node.y); }
  const pad = 90;
  const bounds = { x: Math.floor(minX - pad), y: Math.floor(minY - pad), w: Math.ceil(maxX - minX + 2 * pad), h: Math.ceil(maxY - minY + 2 * pad) };
  // Grille pour retrouver vite la route sous la voiture.
  const cell = 30;
  const grid = new Map();
  const segments = [];
  for (const route of routes) {
    for (let i = 0; i < route.points.length - 1; i += 1) {
      const a = route.points[i];
      const b = route.points[i + 1];
      const segment = { a, b, route, len: Math.hypot(b.x - a.x, b.y - a.y) };
      segments.push(segment);
      const pad2 = 12;
      for (let x = Math.floor((Math.min(a.x, b.x) - pad2) / cell); x <= Math.floor((Math.max(a.x, b.x) + pad2) / cell); x += 1) {
        for (let y = Math.floor((Math.min(a.y, b.y) - pad2) / cell); y <= Math.floor((Math.max(a.y, b.y) + pad2) / cell); y += 1) {
          const key = x + ":" + y;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(segment);
        }
      }
    }
  }
  const adjacency = new Map();
  for (const route of routes) {
    for (const [from, to, points] of [[route.from_node_id, route.to_node_id, route.points], [route.to_node_id, route.from_node_id, [...route.points].reverse()]]) {
      if (!adjacency.has(from)) adjacency.set(from, []);
      let length = 0;
      for (let i = 0; i < points.length - 1; i += 1) length += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
      adjacency.get(from).push({ to, route, points, length, km: route.distance_km });
    }
  }
  // Masque terre / mer, pour ralentir la Twingo dans l'eau.
  const ox = map.terrain_offset_x || 0;
  const oy = map.terrain_offset_y || 0;
  const sx = map.terrain_scale_x || 1;
  const sy = map.terrain_scale_y || 1;
  const testContext = document.createElement("canvas").getContext("2d");
  const shapes = [];
  for (const country of EUROPE_BOARD_PATHS) {
    for (const d of country.paths) {
      const numbers = d.match(/-?\d+(\.\d+)?/g).map(Number);
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (let i = 0; i < numbers.length; i += 2) { x0 = Math.min(x0, numbers[i]); x1 = Math.max(x1, numbers[i]); y0 = Math.min(y0, numbers[i + 1]); y1 = Math.max(y1, numbers[i + 1]); }
      const bx0 = x0 * sx + ox; const bx1 = x1 * sx + ox; const by0 = y0 * sy + oy; const by1 = y1 * sy + oy;
      if (bx1 < bounds.x || bx0 > bounds.x + bounds.w || by1 < bounds.y || by0 > bounds.y + bounds.h) continue;
      shapes.push({ path: new Path2D(d), x0, y0, x1, y1 });
    }
  }
  const onLand = (x, y) => {
    const tx = (x - ox) / sx;
    const ty = (y - oy) / sy;
    return shapes.some((shape) => tx >= shape.x0 && tx <= shape.x1 && ty >= shape.y0 && ty <= shape.y1 && testContext.isPointInPath(shape.path, tx, ty));
  };
  return { map, nodes, byId, routes, bounds, grid, cell, segments, adjacency, onLand, kmCache: new Map() };
}

function surfaceAt(world, x, y) {
  for (const node of world.nodes) if (Math.hypot(x - node.x, y - node.y) < CITY_RADIUS) return { kind: "city", node };
  let best = null;
  for (const segment of world.grid.get(Math.floor(x / world.cell) + ":" + Math.floor(y / world.cell)) || []) {
    const { a, b } = segment;
    const dx = b.x - a.x; const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const distance = Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
    const half = ROAD[segment.route.road_type].width / 2 + 1.5;
    if (distance <= half && (!best || distance < best.distance)) best = { kind: "road", type: segment.route.road_type, distance, route: segment.route };
  }
  if (best) return best;
  return world.onLand(x, y) ? { kind: "grass" } : { kind: "water" };
}

function shortest(world, from, to, weight) {
  const best = new Map([[from, 0]]);
  const previous = new Map();
  const queue = [[0, from]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, node] = queue.shift();
    if (node === to) break;
    if (cost > (best.get(node) ?? Infinity)) continue;
    for (const edge of world.adjacency.get(node) || []) {
      const next = cost + weight(edge);
      if (next < (best.get(edge.to) ?? Infinity)) {
        best.set(edge.to, next);
        previous.set(edge.to, { edge, from: node });
        queue.push([next, edge.to]);
      }
    }
  }
  if (!previous.has(to) && from !== to) return null;
  const edges = [];
  let node = to;
  while (node !== from) {
    const step = previous.get(node);
    edges.unshift(step.edge);
    node = step.from;
  }
  return edges;
}

function tripKm(world, from, to) {
  const edges = shortest(world, from, to, (edge) => edge.km) || [];
  return edges.reduce((sum, edge) => sum + edge.km, 0);
}

function kmFrom(world, from) {
  const best = new Map([[from, 0]]);
  const queue = [[0, from]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, node] = queue.shift();
    if (cost > best.get(node)) continue;
    for (const edge of world.adjacency.get(node) || []) {
      const next = cost + edge.km;
      if (next < (best.get(edge.to) ?? Infinity)) { best.set(edge.to, next); queue.push([next, edge.to]); }
    }
  }
  return best;
}

function makeOffers(world, from, rng) {
  if (!world.kmCache.has(from)) world.kmCache.set(from, kmFrom(world, from));
  const distances = world.kmCache.get(from);
  let others = world.nodes.filter((node) => node.id !== from && distances.has(node.id)).map((node) => ({ to: node.id, km: distances.get(node.id) }));
  others.sort((a, b) => a.km - b.km);
  // Grandes régions : colis de proximité (15 villes en Europe entière, 9 ailleurs).
  if (world.nodes.length > 20) others = others.slice(0, 15);
  else if (world.nodes.length > 12) others = others.slice(0, 9);
  const third = Math.max(1, Math.floor(others.length / 3));
  const pickFrom = (list) => list[Math.floor(rng() * list.length)];
  const picks = [pickFrom(others.slice(0, third)), pickFrom(others.slice(third, 2 * third)), pickFrom(others.slice(2 * third))];
  return picks.filter(Boolean).map((item) => {
    // 1 PV par 100 km : un colis tiré au hasard vaut le temps qu'il demande.
    const points = Math.max(2, Math.min(20, Math.round(item.km / 100)));
    return { from, to: item.to, km: item.km, points, coins: points * 10 };
  });
}

// ---------------------------------------------------------------------------
// Décor fixe, dessiné une fois dans un canvas hors écran

function svgBackground(world) {
  const { map, bounds } = world;
  const t = "translate(" + (map.terrain_offset_x || 0) + " " + (map.terrain_offset_y || 0) + ") scale(" + (map.terrain_scale_x || 1) + " " + (map.terrain_scale_y || 1) + ")";
  const paths = (fill, stroke, width) => EUROPE_BOARD_PATHS.flatMap((country) => country.paths.map((d) => (
    '<path d="' + d + '" fill="' + (fill || BIOME_FILL[country.biome] || BIOME_FILL.west) + '" stroke="' + stroke + '" stroke-width="' + width + '" stroke-linejoin="round"/>'
  ))).join("");
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + Math.round(bounds.w * world.raster) + '" height="' + Math.round(bounds.h * world.raster) + '" viewBox="' + bounds.x + " " + bounds.y + " " + bounds.w + " " + bounds.h + '">' +
    "<defs>" + boardDefs() + "</defs>" +
    '<rect x="' + bounds.x + '" y="' + bounds.y + '" width="' + bounds.w + '" height="' + bounds.h + '" fill="url(#sea-gradient)"/>' +
    '<g transform="' + t + '">' + paths("#7fdcdf", "#7fdcdf", 11) + paths("#f1dc9c", "#f1dc9c", 4.2) + paths(null, "rgba(255,255,255,.55)", 1) + "</g>" +
    boardDecor(map, EUROPE_BOARD_PATHS) +
  "</svg>";
}

function strokeRoute(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i += 1) {
    const mx = (points[i].x + points[i + 1].x) / 2;
    const my = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function inView(box, view) { return !view || (box.x1 >= view.x0 && box.x0 <= view.x1 && box.y1 >= view.y0 && box.y0 <= view.y1); }

function drawRoads(ctx, world, view) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const order = ["departementale", "nationale", "autoroute"];
  for (const pass of ["shadow", "border", "asphalt", "line"]) {
    for (const type of order) {
      const style = ROAD[type];
      for (const route of world.routes.filter((item) => item.road_type === type && inView(item.bbox, view))) {
        if (pass === "shadow") { ctx.strokeStyle = "rgba(30,40,20,.25)"; ctx.lineWidth = style.width + 5; ctx.save(); ctx.translate(0, 1.6); strokeRoute(ctx, route.points); ctx.restore(); continue; }
        if (pass === "border") { ctx.strokeStyle = style.border; ctx.lineWidth = style.width + 2.6; }
        if (pass === "asphalt") { ctx.strokeStyle = "#5d6168"; ctx.lineWidth = style.width - 0.6; }
        if (pass === "line") {
          ctx.strokeStyle = type === "autoroute" ? "#f6f1d8" : "#ffffffcc";
          ctx.lineWidth = type === "autoroute" ? 0.9 : 0.7;
          ctx.setLineDash(type === "departementale" ? [2.5, 3.5] : [4, 3]);
        }
        strokeRoute(ctx, route.points);
        ctx.setLineDash([]);
      }
    }
  }
}

function isStation(node) { return node.node_type === "station" || node.is_capital; }
function isGarage(node) { return node.node_type === "garage" || node.is_capital; }

function drawCities(ctx, world, images, view) {
  for (const node of world.nodes) {
    if (view && (node.x < view.x0 - 40 || node.x > view.x1 + 40 || node.y < view.y0 - 40 || node.y > view.y1 + 40)) continue;
    ctx.fillStyle = "rgba(40,30,10,.22)";
    ctx.beginPath(); ctx.arc(node.x, node.y + 1.8, CITY_RADIUS, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f4ead0";
    ctx.strokeStyle = "#a07a48";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(node.x, node.y, CITY_RADIUS, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#dccaa2"; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(node.x, node.y, CITY_RADIUS - 5, 0, Math.PI * 2); ctx.stroke();
    const image = images.get(node.id);
    if (image) {
      ctx.save();
      ctx.beginPath(); ctx.arc(node.x, node.y, 6.5, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = "#cbeaf7"; ctx.fill();
      ctx.drawImage(image, node.x - 6.5, node.y - 6.5, 13, 13);
      ctx.restore();
      ctx.strokeStyle = "#c9543f"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(node.x, node.y, 6.5, 0, Math.PI * 2); ctx.stroke();
    }
    const badges = [isStation(node) ? ["#ffd23f", "⛽"] : null, isGarage(node) ? ["#7fb6ff", "🔧"] : null].filter(Boolean);
    badges.forEach(([color, glyph], index) => {
      const bx = node.x + CITY_RADIUS * 0.75 - index * 7.5;
      const by = node.y - CITY_RADIUS * 0.72;
      ctx.fillStyle = color; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(bx, by, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = "4px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(glyph, bx, by + 0.3);
    });
    ctx.font = "800 6px Fredoka, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.lineWidth = 2.4; ctx.strokeStyle = "#fffdf6"; ctx.fillStyle = "#3a2c1c";
    const label = displayCity(node.city);
    ctx.strokeText(label, node.x, node.y + CITY_RADIUS + 1.5);
    ctx.fillText(label, node.x, node.y + CITY_RADIUS + 1.5);
  }
}

function loadImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

async function buildStaticLayer(world) {
  const { bounds } = world;
  world.raster = rasterFor(bounds);
  // Sous 4 px par unité, routes et villes seraient floues : on les dessine à chaque image.
  world.dynamic = world.raster < 4;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bounds.w * world.raster);
  canvas.height = Math.round(bounds.h * world.raster);
  const ctx = canvas.getContext("2d");
  const url = URL.createObjectURL(new Blob([svgBackground(world)], { type: "image/svg+xml" }));
  const [background, ...landmarks] = await Promise.all([loadImage(url), ...world.nodes.map((node) => (landmarkFor(node.id) ? loadImage(landmarkFor(node.id)) : Promise.resolve(null)))]);
  URL.revokeObjectURL(url);
  if (background) ctx.drawImage(background, 0, 0, canvas.width, canvas.height);
  else { ctx.fillStyle = "#9dd06a"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  world.landmarks = new Map(world.nodes.map((node, index) => [node.id, landmarks[index]]));
  if (!world.dynamic) {
    const r = world.raster;
    ctx.setTransform(r, 0, 0, r, -bounds.x * r, -bounds.y * r);
    drawRoads(ctx, world);
    drawCities(ctx, world, world.landmarks);
  }
  return canvas;
}

// ---------------------------------------------------------------------------
// Twingo vue de dessus

function drawTwingo(ctx, car, scale = 1.3) {
  const palette = car.palette || ["#ffd84d", "#ff8f3d", "#9ee8f6"];
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.scale(scale, scale);
  // ombre
  ctx.fillStyle = "rgba(20,25,15,.3)";
  roundRect(ctx, -4.3, -2.6, 9.2, 5.6, 2.2); ctx.fill();
  // roues
  ctx.fillStyle = "#1d2229";
  for (const [wx, wy] of [[-2.6, -2.75], [-2.6, 2.05], [2.2, -2.75], [2.2, 2.05]]) { roundRect(ctx, wx, wy, 1.7, 0.75, 0.3); ctx.fill(); }
  // caisse : la Twingo 1 est un œuf, avant très arrondi
  ctx.fillStyle = palette[0];
  ctx.strokeStyle = "rgba(40,30,20,.55)"; ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(-4, -2.2);
  ctx.quadraticCurveTo(-4.4, 0, -4, 2.2);
  ctx.lineTo(1.6, 2.4);
  ctx.quadraticCurveTo(4.6, 2.3, 4.6, 0);
  ctx.quadraticCurveTo(4.6, -2.3, 1.6, -2.4);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // pare-brise et toit
  ctx.fillStyle = "#2b3c55";
  ctx.beginPath(); ctx.moveTo(1.9, -1.9); ctx.quadraticCurveTo(3, 0, 1.9, 1.9); ctx.lineTo(0.6, 1.7); ctx.quadraticCurveTo(1.2, 0, 0.6, -1.7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = palette[1] || palette[0];
  roundRect(ctx, -2.6, -1.6, 3.1, 3.2, 1); ctx.fill();
  ctx.fillStyle = "#2b3c55";
  roundRect(ctx, -3.6, -1.5, 0.8, 3, 0.4); ctx.fill();
  // yeux de grenouille
  for (const ey of [-1.45, 1.45]) {
    ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.arc(3.75, ey, 0.75, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1d2229"; ctx.beginPath(); ctx.arc(4.05, ey, 0.32, 0, Math.PI * 2); ctx.fill();
  }
  if (car.braking) {
    ctx.fillStyle = "#ff3b30";
    for (const ey of [-1.7, 1.7]) { ctx.beginPath(); ctx.arc(-4.05, ey, 0.4, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Radars et bouchons

function segmentDistance(x, y, a, b) {
  const dx = b.x - a.x; const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}

function pickSegment(world, rng, types) {
  const routes = world.routes.filter((route) => types.includes(route.road_type) && route.points.length >= 4);
  if (!routes.length) return null;
  const route = routes[Math.floor(rng() * routes.length)];
  const index = 1 + Math.floor(rng() * (route.points.length - 3));
  return { route, a: route.points[index], b: route.points[index + 1] };
}

function farFromCities(world, x, y, margin) {
  return !world.nodes.some((node) => Math.hypot(node.x - x, node.y - y) < CITY_RADIUS + margin);
}

function createRadars(world, rng) {
  const radars = [];
  const wanted = Math.max(5, Math.min(30, Math.round(world.routes.length * 0.28)));
  for (let guard = 0; radars.length < wanted && guard < 60 * wanted; guard += 1) {
    const picked = pickSegment(world, rng, ["autoroute", "nationale"]);
    if (!picked) break;
    const { route, a, b } = picked;
    const x = (a.x + b.x) / 2; const y = (a.y + b.y) / 2;
    if (radars.some((radar) => Math.hypot(radar.x - x, radar.y - y) < 70) || !farFromCities(world, x, y, 12)) continue;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const offset = ROAD[route.road_type].width / 2 + 5;
    radars.push({ x, y, px: x + Math.cos(angle + Math.PI / 2) * offset, py: y + Math.sin(angle + Math.PI / 2) * offset, limit: route.road_type === "autoroute" ? 110 : 80, cooldown: 0, rivalCooldown: 0, route, angle, width: ROAD[route.road_type].width });
  }
  return radars;
}

const JAM_COLORS = ["#e76f51", "#2a9d8f", "#e9c46a", "#8ab17d", "#9b5de5", "#f4f1de", "#457b9d", "#d62828"];

function spawnJam(world, rng, jams, player) {
  for (let guard = 0; guard < 40; guard += 1) {
    const picked = pickSegment(world, rng, ["autoroute", "nationale", "departementale"]);
    if (!picked) return null;
    const { route, a, b } = picked;
    const x = (a.x + b.x) / 2; const y = (a.y + b.y) / 2;
    if (jams.some((jam) => Math.hypot(jam.x - x, jam.y - y) < 60) || !farFromCities(world, x, y, 8)) continue;
    if (player && Math.hypot(player.x - x, player.y - y) < 30) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const cars = [];
    for (let d = 3; d < length - 3; d += 5.5) cars.push({ t: d / length, color: JAM_COLORS[Math.floor(rng() * JAM_COLORS.length)], lane: cars.length % 2 ? 1.8 : -1.8, phase: rng() * 6 });
    return { route, a, b, x, y, cars, life: 25 + rng() * 20, angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  return null;
}

function jamAt(jams, x, y) {
  return jams.find((jam) => segmentDistance(x, y, jam.a, jam.b) < ROAD[jam.route.road_type].width / 2 + 2);
}

function drawHazards(ctx, jams, radars, time) {
  for (const jam of jams) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 140, 0, " + (0.28 + 0.12 * Math.sin(time * 4)) + ")";
    ctx.lineWidth = ROAD[jam.route.road_type].width + 6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(jam.a.x, jam.a.y); ctx.lineTo(jam.b.x, jam.b.y); ctx.stroke();
    for (const car of jam.cars) {
      const x = jam.a.x + (jam.b.x - jam.a.x) * car.t - Math.sin(jam.angle) * car.lane;
      const y = jam.a.y + (jam.b.y - jam.a.y) * car.t + Math.cos(jam.angle) * car.lane;
      ctx.save(); ctx.translate(x, y + Math.sin(time * 3 + car.phase) * 0.15); ctx.rotate(jam.angle);
      ctx.fillStyle = "rgba(20,25,15,.3)"; roundRect(ctx, -2.2, -1.1, 4.6, 2.5, 0.8); ctx.fill();
      ctx.fillStyle = car.color; roundRect(ctx, -2.3, -1.25, 4.6, 2.5, 0.9); ctx.fill();
      ctx.fillStyle = "#2b3c55"; roundRect(ctx, 0.4, -1, 1.1, 2, 0.4); ctx.fill();
      if (Math.sin(time * 6 + car.phase) > 0) { ctx.fillStyle = "#ff3b30"; ctx.fillRect(-2.4, -1.1, 0.5, 0.6); ctx.fillRect(-2.4, 0.5, 0.5, 0.6); }
      ctx.restore();
    }
    const mx = (jam.a.x + jam.b.x) / 2; const my = (jam.a.y + jam.b.y) / 2;
    ctx.translate(mx, my - ROAD[jam.route.road_type].width / 2 - 6);
    ctx.fillStyle = "#ffb703"; ctx.strokeStyle = "#7a4a00"; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.lineTo(3.4, 2.4); ctx.lineTo(-3.4, 2.4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#3a2c1c"; ctx.font = "800 3.6px Fredoka, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", 0, 0.5);
    ctx.restore();
  }
  for (const radar of radars) {
    ctx.save();
    ctx.translate(radar.px, radar.py);
    ctx.fillStyle = "rgba(20,25,15,.3)"; ctx.fillRect(-0.4, 0.6, 2.6, 1.2);
    ctx.fillStyle = "#6b7280"; ctx.fillRect(-0.35, -2, 0.7, 3.5);
    ctx.fillStyle = "#374151"; roundRect(ctx, -1.8, -4.4, 3.6, 2.6, 0.5); ctx.fill();
    ctx.fillStyle = radar.flash > 0 ? "#ffffff" : "#9ca3af"; ctx.beginPath(); ctx.arc(0, -3.1, 0.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#d62828"; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.arc(0, -7.6, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#1f2937"; ctx.font = "800 2.3px Fredoka, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(radar.limit), 0, -7.5);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Stations (villes et aires de service) et dépanneuse

function createStations(world, rng, radars) {
  const stations = world.nodes.filter(isStation).map((node) => ({ kind: "city", node, x: node.x, y: node.y, price: FUEL_PRICE, name: displayCity(node.city) }));
  let aires = 0;
  const wantedAires = Math.max(4, Math.min(24, Math.round(world.routes.length * 0.22)));
  for (let guard = 0; aires < wantedAires && guard < 70 * wantedAires; guard += 1) {
    const picked = pickSegment(world, rng, ["autoroute", "nationale"]);
    if (!picked) break;
    const { route, a, b } = picked;
    const x = (a.x + b.x) / 2; const y = (a.y + b.y) / 2;
    if (!farFromCities(world, x, y, 25) || stations.some((s) => Math.hypot(s.x - x, s.y - y) < 75) || radars.some((r) => Math.hypot(r.x - x, r.y - y) < 30)) continue;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const offset = ROAD[route.road_type].width / 2 + 6;
    const from = displayCity(world.byId.get(route.from_node_id).city);
    const to = displayCity(world.byId.get(route.to_node_id).city);
    stations.push({ kind: "aire", x, y, px: x + Math.sin(angle) * offset, py: y - Math.cos(angle) * offset, angle, price: AIRE_PRICE, name: "Aire " + from + "-" + to, width: ROAD[route.road_type].width });
    aires += 1;
  }
  return stations;
}

function stationAt(stations, x, y) {
  // Zones larges : toute la place de la ville (et ses abords), ou toute l'aire et la chaussée qui la longe.
  return stations.find((s) => (s.kind === "city" ? Math.hypot(s.x - x, s.y - y) < CITY_RADIUS + 5 : Math.hypot(s.x - x, s.y - y) < s.width / 2 + 10 || Math.hypot(s.px - x, s.py - y) < 14));
}

function nearest(list, x, y) {
  let best = null;
  for (const item of list) { const d = Math.hypot(item.x - x, item.y - y); if (!best || d < best.d) best = { item, d }; }
  return best;
}

function drawStations(ctx, stations, time) {
  for (const s of stations) {
    if (s.kind === "city") {
      ctx.save(); ctx.translate(s.x + CITY_RADIUS * 0.75, s.y - CITY_RADIUS * 0.75 - 6.5);
      ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = "#c98a00"; ctx.lineWidth = 0.5;
      roundRect(ctx, -5.2, -2, 10.4, 4, 1.4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#7a5a00"; ctx.font = "800 2.8px Fredoka, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(s.price).replace(".", ",") + " /L", 0, 0.2);
      ctx.restore();
      continue;
    }
    ctx.save();
    ctx.translate(s.px, s.py); ctx.rotate(s.angle);
    ctx.fillStyle = "rgba(20,25,15,.25)"; roundRect(ctx, -9, -3.6, 18, 8, 2.4); ctx.fill();
    ctx.fillStyle = "#9aa1a9"; ctx.strokeStyle = "#5d6168"; ctx.lineWidth = 0.6;
    roundRect(ctx, -9, -4, 18, 8, 2.4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffd23f"; roundRect(ctx, -7, -6.5, 14, 2.6, 0.8); ctx.fill();
    for (const px of [-3.5, 3.5]) {
      ctx.fillStyle = "#d62828"; roundRect(ctx, px - 1.2, -2.2, 2.4, 3.4, 0.5); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillRect(px - 0.7, -1.6, 1.4, 0.9);
    }
    ctx.restore();
    ctx.save(); ctx.translate(s.px, s.py);
    ctx.fillStyle = "#2e57b8"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.6;
    roundRect(ctx, -9, -13.5, 18, 6, 1.6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "800 3px Fredoka, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("⛽🔧 " + String(s.price).replace(".", ",") + " /L", 0, -10.4);
    ctx.restore();
    void time;
  }
}

function drawTowTruck(ctx, truck, time) {
  ctx.save();
  ctx.translate(truck.x, truck.y); ctx.rotate(truck.angle);
  ctx.fillStyle = "rgba(20,25,15,.3)"; roundRect(ctx, -6.5, -2.6, 13.5, 5.8, 1.4); ctx.fill();
  ctx.fillStyle = "#1d2229";
  for (const [wx, wy] of [[-4.6, -3], [-4.6, 2.2], [3, -3], [3, 2.2]]) { roundRect(ctx, wx, wy, 2, 0.8, 0.3); ctx.fill(); }
  ctx.fillStyle = "#f08a24"; ctx.strokeStyle = "#7a3d00"; ctx.lineWidth = 0.35;
  roundRect(ctx, -6.5, -2.6, 8.5, 5.2, 0.9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffb703"; roundRect(ctx, 2, -2.4, 4.6, 4.8, 1.4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2b3c55"; roundRect(ctx, 4.4, -1.9, 1.5, 3.8, 0.5); ctx.fill();
  ctx.strokeStyle = "#3a2c1c"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-6.3, 0); ctx.lineTo(-1, 0); ctx.stroke();
  ctx.fillStyle = Math.sin(time * 14) > 0 ? "#ffea00" : "#ff6a00";
  ctx.beginPath(); ctx.arc(3, 0, 0.9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function startTow(car, cityStations) {
  const target = nearest(cityStations, car.x, car.y).item;
  car.tow = { phase: "coming", target, truck: { x: target.x, y: target.y, angle: Math.atan2(car.y - target.y, car.x - target.x) }, started: 0 };
  car.speed = 0;
  return target;
}

// Renvoie true quand la Twingo est arrivée à la station.
function updateTow(car, dt) {
  const tow = car.tow;
  tow.started += dt;
  const truck = tow.truck;
  if (tow.phase === "coming") {
    const dx = car.x - truck.x; const dy = car.y - truck.y; const d = Math.hypot(dx, dy);
    truck.angle = Math.atan2(dy, dx);
    if (d < 9) { tow.phase = "towing"; return false; }
    const move = Math.min(d - 8.5, TOW_SPEED * dt);
    truck.x += dx / d * move; truck.y += dy / d * move;
    return false;
  }
  const dx = tow.target.x - truck.x; const dy = tow.target.y - truck.y; const d = Math.hypot(dx, dy);
  if (d > 0.5) truck.angle = Math.atan2(dy, dx);
  const move = Math.min(d, TOW_SPEED * 0.8 * dt);
  if (d > 0.01) { truck.x += dx / d * move; truck.y += dy / d * move; }
  car.angle = truck.angle;
  car.x = truck.x - Math.cos(truck.angle) * 10.5;
  car.y = truck.y - Math.sin(truck.angle) * 10.5;
  if (d < 1) { car.x = tow.target.x; car.y = tow.target.y; return true; }
  return false;
}

// ---------------------------------------------------------------------------
// Rivaux : ils suivent les routes vers leurs propres livraisons

function rivalEdgeWeight(style) {
  return (edge) => edge.length / (ROAD[edge.route.road_type].max * (style.roads[edge.route.road_type] ? 1 / style.roads[edge.route.road_type] : 1));
}

function rivalRoute(world, rival) {
  rival.path = [];
  const edges = shortest(world, rival.city, rival.job.to, rivalEdgeWeight(rival.style)) || [];
  for (const edge of edges) rival.path.push({ points: edge.points, type: edge.route.road_type, to: edge.to });
  rival.leg = 0; rival.point = 0;
  return edges;
}

function rivalNextJob(world, rival, rng, now) {
  const offers = makeOffers(world, rival.city, rng);
  const job = rival.style.pick === "far" ? offers[offers.length - 1] : rival.style.pick === "near" ? offers[0] : offers[Math.floor(rng() * offers.length)];
  rival.job = job;
  const edges = rivalRoute(world, rival);
  job.deadline = now + jobSeconds(edges);
}

// Délai d'une livraison : 72 % de la vitesse maximale sur chaque route, plus 5 secondes.
function jobSeconds(edges) {
  return Math.round(edges.reduce((sum, edge) => sum + edge.length / (ROAD[edge.route.road_type].max * 0.72), 0) + 5);
}

function updateRival(world, rival, dt, rng, game) {
  rival.bubbleTime = (rival.bubbleTime || 0) - dt;
  if (rival.tow) {
    if (updateTow(rival, dt)) {
      const node = rival.tow.target.node;
      rival.tow = null;
      rival.fuel = TANK; rival.vp = Math.max(0, rival.vp - TOW_VP); rival.tows = (rival.tows || 0) + 1;
      rival.city = node.id; rival.wait = 1.5; rival.bubble = "⛽"; rival.bubbleTime = 1.5;
      if (rival.job) rivalRoute(world, rival);
      game.toast(rival.name + " repart de " + displayCity(node.city) + " après la dépanneuse (−" + TOW_VP + " PV)", rival.style.color);
    }
    return;
  }
  if (rival.wait > 0) { rival.wait -= dt; rival.speed = 0; return; }
  if (rival.fuel <= 0) {
    const target = startTow(rival, game.cityStations);
    rival.bubble = "💨"; rival.bubbleTime = 99;
    game.toast(rival.name + " tombe en panne sèche ! Dépanneuse depuis " + target.name, rival.style.color);
    return;
  }
  if (!rival.job) rivalNextJob(world, rival, rng, game.now());
  const leg = rival.path[rival.leg];
  if (!leg) {
    // arrivé
    const late = game.now() > rival.job.deadline;
    const points = late ? Math.ceil(rival.job.points / 2) : rival.job.points;
    rival.vp += points;
    rival.deliveries += 1;
    game.toast(rival.name + " livre à " + displayCity(world.byId.get(rival.job.to).city) + " (+" + points + " PV" + (late ? ", en retard" : "") + ")", rival.style.color);
    rival.city = rival.job.to;
    rival.job = null;
    const node = world.byId.get(rival.city);
    if (isStation(node) && rival.fuel < TANK * rival.style.refuelBelow + 8) { rival.fuel = TANK; rival.wait = SERVICE_SECONDS; rival.bubble = "⛽"; rival.bubbleTime = SERVICE_SECONDS; }
    else rival.wait = 1.4;
    return;
  }
  const target = leg.points[Math.min(rival.point + 1, leg.points.length - 1)];
  let max = ROAD[leg.type].max * rival.style.pace * RIVAL_PACE * (rival.style.roads[leg.type] > 1.2 ? 0.92 : 1);
  if (jamAt(game.jams, rival.x, rival.y)) max = Math.min(max, 7);
  for (const radar of game.radars) {
    radar.rivalCooldown -= dt / game.rivalCount;
    if (rival.style.breakdown && radar.rivalCooldown <= 0 && Math.hypot(radar.x - rival.x, radar.y - rival.y) < 10 && rival.speed * 3.3 > radar.limit + 5) {
      radar.rivalCooldown = 6; radar.flash = 0.3;
      game.toast(rival.name + " se fait flasher !", rival.style.color);
    }
  }
  // Virage serré devant : le rival freine comme un joueur.
  const ahead = leg.points[Math.min(rival.point + 2, leg.points.length - 1)];
  if (ahead && target) {
    let bend = Math.atan2(ahead.y - target.y, ahead.x - target.x) - Math.atan2(target.y - rival.y, target.x - rival.x);
    while (bend > Math.PI) bend -= Math.PI * 2;
    while (bend < -Math.PI) bend += Math.PI * 2;
    max *= 1 - Math.min(0.25, Math.abs(bend) * 0.3);
  }
  rival.speed = Math.min(max, (rival.speed || 0) + 30 * dt);
  if (rival.speed > max) rival.speed = max;
  let move = rival.speed * dt;
  while (move > 0) {
    const goal = leg.points[rival.point + 1];
    if (!goal) {
      rival.leg += 1; rival.point = 0;
      // en traversant une ville : ralentir, faire le plein si besoin
      const node = world.byId.get(leg.to);
      if (node) {
        rival.speed *= 0.55;
        if (isStation(node) && rival.fuel < TANK * rival.style.refuelBelow + 6) { rival.fuel = TANK; rival.wait = SERVICE_SECONDS; rival.bubble = "⛽"; rival.bubbleTime = SERVICE_SECONDS; }
      }
      return;
    }
    const dx = goal.x - rival.x; const dy = goal.y - rival.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= move) { rival.x = goal.x; rival.y = goal.y; rival.point += 1; move -= distance; }
    else { rival.x += dx / distance * move; rival.y += dy / distance * move; move = 0; }
    const wanted = Math.atan2(dy, dx);
    let delta = wanted - rival.angle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    rival.angle += delta * Math.min(1, dt * 10);
  }
  rival.fuel -= rival.speed * dt * ROAD[leg.type].fuel * FUEL_FACTOR * game.mods.fuel;
  // Aire de service sur le chemin : arrêt si la jauge est basse.
  for (const s of game.stations) {
    if (s.kind !== "aire" || rival.lastAire === s || rival.fuel > TANK * rival.style.refuelBelow + 5) continue;
    if (Math.hypot(s.x - rival.x, s.y - rival.y) < 8) {
      rival.lastAire = s; rival.fuel = TANK; rival.wait = SERVICE_SECONDS; rival.bubble = "⛽"; rival.bubbleTime = SERVICE_SECONDS;
      game.toast(rival.name + " s'arrête à l'" + s.name.charAt(0).toLowerCase() + s.name.slice(1), rival.style.color);
    }
  }
  void target;
}

// ---------------------------------------------------------------------------
// Partie

export async function openArcade(options) {
  const { map, regionNodes, skin, playerName = "Toi", rivals = ["Mamie Rallye", "Jojo Diesel"], start = "PAR", rivalStarts = ["BRU", "AMS"], onExit, eventId = "arcade-s1", rule = "" } = options;
  const mods = { wear: 1, fuel: 1, toll: 1, ...(options.modifiers || {}) };
  const root = document.createElement("div");
  root.className = "arcade-root";
  root.innerHTML = '<canvas class="arcade-canvas"></canvas><div class="arcade-hud"></div><div class="arcade-loading">Chargement de la carte…</div>';
  document.body.appendChild(root);
  const canvas = root.querySelector("canvas");
  const hud = root.querySelector(".arcade-hud");
  const ctx = canvas.getContext("2d");
  const world = buildWorld(map, regionNodes);
  const layer = await buildStaticLayer(world);
  root.querySelector(".arcade-loading").remove();

  let seed = options.seed || Date.now() % 100000;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const startNode = world.byId.get(start) || world.nodes[0];
  const firstEdge = (world.adjacency.get(startNode.id) || [])[0];
  const startAngle = firstEdge ? Math.atan2(firstEdge.points[1].y - firstEdge.points[0].y, firstEdge.points[1].x - firstEdge.points[0].x) : 0;
  const player = {
    name: playerName, x: startNode.x, y: startNode.y, angle: startAngle, speed: 0, fuel: TANK, coins: 100, durability: 100, vp: 0,
    deliveries: 0, tows: 0, tolls: 0, late: 0, palette: skin?.palette, job: null, city: startNode.id, gps: [], coughClock: 1,
  };
  const rivalCars = rivals.map((name, index) => {
    const node = world.byId.get(rivalStarts[index]) || world.nodes[(index + 2) % world.nodes.length];
    return { name, style: RIVAL_STYLE[name] || RIVAL_STYLE["Mamie Rallye"], x: node.x, y: node.y, angle: 0, speed: 0, fuel: TANK, vp: 0, deliveries: 0, city: node.id, job: null, wait: 3, palette: [(RIVAL_STYLE[name] || {}).color || "#d7263d", "#ffffff"] };
  });
  const radars = createRadars(world, rng);
  const stations = createStations(world, rng, radars);
  const cityStations = stations.filter((s) => s.kind === "city");
  const jams = [];
  const jamCount = Math.max(3, Math.min(12, Math.round(world.routes.length * 0.12)));
  for (let i = 0; i < jamCount; i += 1) { const jam = spawnJam(world, rng, jams, null); if (jam) jams.push(jam); }
  let jamClock = 6;
  player.fines = 0; player.flashes = 0;
  const keys = new Set();
  const state = { phase: "countdown", countdown: 3.2, time: 0, paused: false, toasts: [], camera: { x: player.x, y: player.y }, bumpCooldown: 0, message: "", messageTime: 0, finished: null };
  const game = {
    jams, radars, stations, cityStations, rivalCount: rivalCars.length, mods,
    now: () => state.time,
    toast(text, color = "#2e57b8") { state.toasts.unshift({ text, color, time: 4 }); state.toasts.length = Math.min(state.toasts.length, 4); },
  };

  function say(text, seconds = 1.6) { state.message = text; state.messageTime = seconds; }

  // Le rush : chaque colis livré en déclenche un autre, avec un délai à tenir.
  function assignJob(fromId, index) {
    const offers = makeOffers(world, fromId, rng);
    const offer = offers[index ?? Math.floor(rng() * offers.length)] || offers[0];
    const edges = shortest(world, offer.from, offer.to, (edge) => edge.length / ROAD[edge.route.road_type].max) || [];
    const allowed = jobSeconds(edges);
    player.job = { ...offer, allowed, deadline: state.time + allowed };
    player.city = fromId;
    player.gps = edges.map((edge) => edge.points);
    // À l'arrêt en ville : la Twingo se tourne vers la bonne sortie.
    if (edges.length && Math.abs(player.speed) < 2) {
      const points = edges[0].points;
      const ahead = points[Math.min(2, points.length - 1)];
      player.angle = Math.atan2(ahead.y - player.y, ahead.x - player.x);
    }
    say("Colis pour " + displayCity(world.byId.get(offer.to).city) + " : " + allowed + " secondes !");
  }
  function choose(index) { assignJob(player.city, index); }

  function deliver(node) {
    const late = state.time > player.job.deadline;
    const points = late ? Math.ceil(player.job.points / 2) : player.job.points;
    const coins = late ? Math.round(player.job.coins / 2) : player.job.coins + 10;
    player.vp += points;
    player.coins += coins;
    player.deliveries += 1;
    if (late) player.late += 1;
    game.toast((late ? "En retard à " : "Livré à l'heure à ") + displayCity(node.city) + " : +" + points + " PV, +" + coins + " pièces", late ? "#e2574c" : "#2f9e5b");
    assignJob(node.id);
  }

  // Pilote automatique réservé aux tests d'équilibrage (options.autopilot). Jamais activé dans le jeu.
  function autopilot(dt) {
    const profile = options.autopilot;
    keys.clear();
    if (!player.job) return;
    const station = player.stationNear;
    const wantFuel = player.coins >= 3 && player.fuel < (profile === "prudent" ? 16 : 6);
    // Détour vers la station de ville la plus proche quand la jauge baisse (comme un joueur qui suit la flèche ⛽).
    if (wantFuel && !station && !player.autoDetour) {
      const from = nearest(world.nodes, player.x, player.y).item;
      const target = nearest(cityStations.filter((s) => s.node.id !== from.id || true), player.x, player.y).item;
      const edges = target.node.id === from.id ? [] : shortest(world, from.id, target.node.id, (edge) => edge.length) || [];
      player.autoDetour = [[{ x: from.x, y: from.y }], ...edges.map((edge) => edge.points)].flat();
    }
    if (!wantFuel || player.autoFilling) player.autoDetour = null;
    if (!player.autoGps || player.autoGps !== player.gps) { player.autoGps = player.gps; player.autoMain = player.gps.flat(); }
    const route = player.autoDetour || player.autoMain;
    if (!route.length) return;
    if (player.autoRoute !== route) { player.autoRoute = route; player.autoIndex = 0; }
    if (player.autoFilling) {
      if (player.fuel >= TANK - 0.5 || !player.refueling && Math.abs(player.speed) < 0.5 && player.autoFillTime > 0.6) player.autoFilling = false;
      else { player.autoFillTime += dt; keys.add("brake"); return; }
    }
    if (station && wantFuel && player.coins > 2) { player.autoFilling = true; player.autoFillTime = 0; keys.add("brake"); return; }
    // Garage sur le chemin quand la carrosserie fatigue.
    const garageHere = (player.surface?.kind === "city" && isGarage(player.surface.node)) || player.stationNear?.kind === "aire";
    if (player.autoRepairing) {
      if (player.durability >= 95 || !player.repairing && Math.abs(player.speed) < 0.5 && player.autoRepairTime > 0.6) player.autoRepairing = false;
      else { player.autoRepairTime += dt; keys.add("brake"); return; }
    }
    if (garageHere && player.durability < 40 && player.coins > 2) { player.autoRepairing = true; player.autoRepairTime = 0; keys.add("brake"); return; }
    // Suivre le tracé : position projetée sur la ligne, point de visée un peu plus loin.
    if (!route.cum) {
      route.cum = [0];
      for (let i = 1; i < route.length; i += 1) route.cum.push(route.cum[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y));
    }
    let bestSeg = player.autoIndex; let bestD = Infinity; let bestS = route.cum[player.autoIndex] || 0;
    for (let i = Math.max(0, player.autoIndex - 2); i < Math.min(route.length - 1, player.autoIndex + 20); i += 1) {
      const a = route[i]; const b2 = route[i + 1];
      const dx = b2.x - a.x; const dy = b2.y - a.y; const len2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((player.x - a.x) * dx + (player.y - a.y) * dy) / len2));
      const d = Math.hypot(player.x - (a.x + u * dx), player.y - (a.y + u * dy));
      if (d < bestD) { bestD = d; bestSeg = i; bestS = route.cum[i] + u * Math.sqrt(len2); }
    }
    player.autoIndex = bestSeg;
    const look = Math.max(6, Math.min(18, 4 + Math.abs(player.speed) * 0.4));
    const goalS = Math.min(route.cum[route.length - 1], bestS + look);
    let target = route[route.length - 1];
    for (let i = bestSeg; i < route.length - 1; i += 1) {
      if (route.cum[i + 1] >= goalS) {
        const f = (goalS - route.cum[i]) / Math.max(0.001, route.cum[i + 1] - route.cum[i]);
        target = { x: route[i].x + (route[i + 1].x - route[i].x) * f, y: route[i].y + (route[i + 1].y - route[i].y) * f };
        break;
      }
    }
    let delta = Math.atan2(target.y - player.y, target.x - player.x) - player.angle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    if (delta > 0.06) keys.add("right");
    if (delta < -0.06) keys.add("left");
    const sharp = (Math.abs(delta) > 0.7 && player.speed > 16) || (Math.abs(delta) > 1.4 && player.speed > 10);
    const radarSlow = profile === "prudent" && player.radarNear && player.speed * 3.3 > player.radarNear.limit + RADAR_TOLERANCE - 4;
    if (sharp || radarSlow) keys.add("down"); else keys.add("up");
  }

  function towArrived() {
    const target = player.tow.target;
    const lost = Math.round(player.tow.started);
    player.tow = null;
    const cost = Math.min(player.coins, TOW_COST);
    const vp = Math.min(player.vp, TOW_VP);
    player.coins -= cost; player.vp -= vp; player.fuel = TANK; player.tows += 1; player.lostToTow = (player.lostToTow || 0) + lost;
    const bill = [lost + " s perdues", cost ? "−" + cost + " pièces" : "", vp ? "−" + vp + " PV" : ""].filter(Boolean).join(", ");
    say("Dépanneuse : " + bill + ". Le dépanneur a fait le plein à " + target.name + ".", 3.5);
  }

  function finish(winner) {
    state.phase = "finished";
    const ranking = [{ name: player.name, vp: player.vp, you: true }, ...rivalCars.map((rival) => ({ name: rival.name, vp: rival.vp }))].sort((a, b) => b.vp - a.vp);
    state.finished = { winner, ranking };
    if (options.onFinish) {
      state.reward = "pending";
      Promise.resolve(options.onFinish({ event_id: eventId, won: winner === player, seconds: Math.round(state.time), tows: player.tows, vp: player.vp }))
        .then((reward) => { state.reward = reward || null; lastHud = ""; renderHud(); })
        .catch((error) => { state.reward = { error: error.message }; lastHud = ""; renderHud(); });
    }
  }

  function updatePlayer(dt) {
    if (player.tow) { if (updateTow(player, dt)) towArrived(); return; }
    if (options.autopilot) autopilot(dt);
    const up = keys.has("up"); const down = keys.has("down"); const left = keys.has("left"); const right = keys.has("right"); const brake = keys.has("brake");
    const surface = surfaceAt(world, player.x, player.y);
    let max = surface.kind === "road" ? ROAD[surface.type].max : surface.kind === "city" ? CITY_MAX : surface.kind === "water" ? WATER_MAX : OFFROAD_MAX;
    if (surface.kind === "road" && surface.type === "autoroute" && player.coins <= 0) { max = ROAD.nationale.max; if (state.messageTime <= 0) say("Pas de quoi payer le péage : l'autoroute est au ralenti"); }
    const jam = jamAt(jams, player.x, player.y);
    if (jam) max = Math.min(max, 7);
    player.jam = Boolean(jam);
    if (player.durability < 30) max *= 0.75;
    if (player.fuel > 0 && player.fuel < 3) {
      // Réserve à sec : le moteur tousse et cale par à-coups.
      max *= 0.55;
      player.coughClock -= dt;
      if (player.coughClock <= 0) { player.speed *= 0.45; player.coughClock = 0.45 + rng() * 0.5; state.cough = 0.3; }
    }
    if (player.fuel <= 0) max = 0;
    if (up) player.speed += (player.speed < 0 ? 60 : 34) * dt;
    else if (down) player.speed -= (player.speed > 0 ? 60 : 20) * dt;
    else player.speed -= player.speed * Math.min(1, 1.1 * dt);
    if (brake) player.speed -= Math.sign(player.speed) * Math.min(Math.abs(player.speed), 60 * dt);
    if (player.speed > max) player.speed = Math.max(max, player.speed - 55 * dt);
    if (player.speed < -8) player.speed = -8;
    const grip = Math.min(1, Math.abs(player.speed) / 8);
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    player.angle += steer * 3 * grip * dt * Math.sign(player.speed || 1) * (brake ? 1.35 : 1);
    const distance = player.speed * dt;
    const prevX = player.x; const prevY = player.y;
    const nx = player.x + Math.cos(player.angle) * distance;
    const ny = player.y + Math.sin(player.angle) * distance;
    const b = world.bounds;
    player.x = Math.max(b.x + 10, Math.min(b.x + b.w - 10, nx));
    player.y = Math.max(b.y + 10, Math.min(b.y + b.h - 10, ny));
    player.braking = down || brake;
    player.radarNear = null;
    // Radars : seul compte le franchissement de la ligne du radar, sur sa route, à la vitesse mesurée.
    for (const radar of radars) {
      radar.flash = (radar.flash || 0) - dt;
      const cos = Math.cos(radar.angle); const sin = Math.sin(radar.angle);
      const along = (player.x - radar.x) * cos + (player.y - radar.y) * sin;
      const before = (prevX - radar.x) * cos + (prevY - radar.y) * sin;
      const lateral = Math.abs(-(player.x - radar.x) * sin + (player.y - radar.y) * cos);
      const onRoad = lateral < radar.width / 2 + 3;
      const heading = Math.cos(player.angle - radar.angle) >= 0 ? 1 : -1;
      if (onRoad && along * heading < 0 && along * heading > -60 && (!player.radarNear || -along * heading < player.radarNear.d)) {
        player.radarNear = { limit: radar.limit, d: -along * heading };
      }
      if (onRoad && Math.sign(along) !== Math.sign(before) && Math.abs(along - before) < 20) {
        const kmh = Math.round(Math.abs(player.speed) * 3.3);
        if (kmh > radar.limit + RADAR_TOLERANCE) {
          const fine = Math.min(player.coins, 15);
          const lostVp = Math.min(player.vp, 1);
          player.coins -= fine; player.fines += fine; player.flashes += 1; player.vp -= lostVp;
          state.flash = 0.35; radar.flash = 0.4;
          game.toast("Flashé à " + kmh + " km/h (limite " + radar.limit + ", tolérance " + RADAR_TOLERANCE + ") : −" + fine + " pièces" + (lostVp ? ", −1 PV" : ""), "#e2574c");
        } else {
          game.toast("Radar " + radar.limit + " passé à " + kmh + " km/h ✔", "#2f9e5b");
        }
      }
    }
    const travelled = Math.abs(distance);
    const fuelRate = surface.kind === "road" ? ROAD[surface.type].fuel : surface.kind === "city" ? 0.07 : 0.16;
    player.fuel = Math.max(0, player.fuel - travelled * fuelRate * FUEL_FACTOR * mods.fuel);
    if (surface.kind === "road" && surface.type === "autoroute" && player.coins > 0) {
      const toll = travelled * TOLL_PER_UNIT * mods.toll;
      player.tollDebt = (player.tollDebt || 0) + toll;
      if (player.tollDebt >= 1) { const paid = Math.min(player.coins, Math.floor(player.tollDebt)); player.coins -= paid; player.tolls += paid; player.tollDebt -= paid; }
    }
    if (surface.kind === "grass") player.durability = Math.max(0, player.durability - travelled * 0.12 * mods.wear);
    if (surface.kind === "road") player.durability = Math.max(0, player.durability - travelled * (surface.type === "departementale" ? 0.02 : 0.004) * mods.wear);
    player.surface = surface;
    // Station (ville ou aire) : il faut s'arrêter pour faire le plein.
    const station = stationAt(stations, player.x, player.y);
    player.stationNear = station;
    player.refueling = false;
    const canService = station && Math.abs(player.speed) < SERVICE_SPEED && !up;
    if (!canService) player.fuelRate = 0;
    if (canService && player.fuel < TANK - 0.3) {
      if (!player.fuelRate) player.fuelRate = (TANK - player.fuel) / SERVICE_SECONDS;
      const affordable = Math.max(0, player.coins - (player.coinsFrac || 0)) / station.price;
      const liters = Math.min(TANK - player.fuel, player.fuelRate * dt, affordable);
      if (liters > 0.0001) {
        player.fuel += liters;
        player.coinsFrac = (player.coinsFrac || 0) + liters * station.price;
        player.refuelStop = player.refuelStop || { liters: 0, cost: 0, name: station.name };
        player.refuelStop.liters += liters; player.refuelStop.cost += liters * station.price;
        player.fuelSpent = (player.fuelSpent || 0) + liters * station.price; player.litres = (player.litres || 0) + liters;
        player.refueling = true;
      } else if (state.messageTime <= 0) say("Plus une pièce pour payer l'essence…");
    }
    if (!player.refueling && player.refuelStop && (!canService || player.fuel >= TANK - 0.3)) {
      game.toast("Plein à " + player.refuelStop.name + " : " + Math.round(player.refuelStop.liters) + " L pour " + Math.round(player.refuelStop.cost) + " pièces", "#c98a00");
      player.refuelStop = null;
    }
    if (surface.kind === "city" && player.job && surface.node.id === player.job.to) deliver(surface.node);
    // Réparation : villes à garage et ateliers des aires de service.
    const canRepair = (surface.kind === "city" && isGarage(surface.node)) || station?.kind === "aire";
    if (canRepair && Math.abs(player.speed) < SERVICE_SPEED && !up && player.durability < 99.5 && player.coins > 0) {
      if (!player.repairRate) player.repairRate = (100 - player.durability) / SERVICE_SECONDS;
      const points = Math.min(100 - player.durability, player.repairRate * dt);
      player.durability += points;
      player.coinsFrac = (player.coinsFrac || 0) + points * 0.5;
      player.repairing = true;
    } else player.repairing = false;
    if (!player.repairing) player.repairRate = 0;
    // Arrêt assisté pendant le plein ou la réparation ; réaccélérer pour repartir.
    if ((player.refueling || player.repairing) && !up) player.speed -= Math.sign(player.speed) * Math.min(Math.abs(player.speed), 30 * dt);
    if ((player.coinsFrac || 0) >= 1) { const paid = Math.min(player.coins, Math.floor(player.coinsFrac)); player.coins -= paid; player.coinsFrac -= paid; }
    if (player.fuel <= 0 && Math.abs(player.speed) < 0.5 && state.phase === "race") {
      startTow(player, cityStations);
      state.messageTime = 0;
    }
    // Accrochages avec les rivaux
    state.bumpCooldown -= dt;
    for (const rival of rivalCars) {
      const d = Math.hypot(rival.x - player.x, rival.y - player.y);
      if (d < 7) {
        const push = (7 - d) / Math.max(d, 0.1);
        player.x -= (rival.x - player.x) * push * 0.6;
        player.y -= (rival.y - player.y) * push * 0.6;
        if (state.bumpCooldown <= 0) {
          player.speed *= 0.4;
          player.durability = Math.max(0, player.durability - 4 * mods.wear);
          state.bumpCooldown = 1.2;
          game.toast("Pouet ! Accrochage avec " + rival.name, rival.style.color);
        }
      }
    }
  }

  // ---- rendu
  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    canvas.style.width = window.innerWidth + "px";
    canvas.style.height = window.innerHeight + "px";
    state.ratio = ratio;
  }

  function drawFrame() {
    const ratio = state.ratio || 1;
    const W = canvas.width; const H = canvas.height;
    const zoom = Math.max(3, Math.min(5.5, Math.min(window.innerWidth, window.innerHeight) / 175)) * ratio * (1 - Math.min(0.2, Math.abs(player.speed) / 40 * 0.2));
    const lead = 24 * Math.max(0, player.speed) / 40;
    const tx = player.x + Math.cos(player.angle) * lead;
    const ty = player.y + Math.sin(player.angle) * lead;
    state.camera.x += (tx - state.camera.x) * 0.12;
    state.camera.y += (ty - state.camera.y) * 0.12;
    const b = world.bounds;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#3aaecb";
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(zoom, 0, 0, zoom, W / 2 - state.camera.x * zoom, H / 2 - state.camera.y * zoom);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(layer, b.x, b.y, b.w, b.h);
    if (world.dynamic) {
      const view = { x0: state.camera.x - W / 2 / zoom, x1: state.camera.x + W / 2 / zoom, y0: state.camera.y - H / 2 / zoom, y1: state.camera.y + H / 2 / zoom };
      drawRoads(ctx, world, view);
      drawCities(ctx, world, world.landmarks, view);
    }
    drawHazards(ctx, jams, radars, state.time);
    drawStations(ctx, stations, state.time);
    // Réserve : la station la plus proche clignote sur la carte.
    if (player.fuel < 12 && !player.tow) {
      const close = nearest(stations, player.x, player.y).item;
      ctx.strokeStyle = "rgba(255, 140, 0, .9)"; ctx.lineWidth = 2 + Math.sin(state.time * 6);
      ctx.beginPath(); ctx.arc(close.kind === "city" ? close.x : close.px, close.kind === "city" ? close.y : close.py, (close.kind === "city" ? CITY_RADIUS : 10) + 4, 0, Math.PI * 2); ctx.stroke();
    }
    // GPS : pointillés dorés jusqu'à la livraison
    if (player.gps.length) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 214, 64, .9)"; ctx.lineWidth = 2.2; ctx.setLineDash([2, 3.2]); ctx.lineCap = "round";
      ctx.lineDashOffset = -state.time * 8;
      for (const points of player.gps) strokeRoute(ctx, points);
      ctx.restore();
      const goal = world.byId.get(player.job.to);
      ctx.strokeStyle = "rgba(255, 214, 64, .95)"; ctx.lineWidth = 2 + Math.sin(state.time * 5);
      ctx.beginPath(); ctx.arc(goal.x, goal.y, CITY_RADIUS + 3, 0, Math.PI * 2); ctx.stroke();
    }
    for (const car of [player, ...rivalCars]) if (car.tow) drawTowTruck(ctx, car.tow.truck, state.time);
    for (const rival of rivalCars) {
      drawTwingo(ctx, rival);
      // Jauge au-dessus du rival, et bulle quand il fait le plein ou tombe en panne.
      const pct = Math.max(0, rival.fuel / TANK);
      ctx.fillStyle = "rgba(255,253,246,.9)"; roundRect(ctx, rival.x - 6, rival.y - 13.6, 12, 2, 0.8); ctx.fill();
      ctx.fillStyle = pct < 0.2 ? "#e2574c" : pct < 0.45 ? "#f4a51c" : "#5cb848"; roundRect(ctx, rival.x - 5.6, rival.y - 13.2, 11.2 * pct, 1.2, 0.5); ctx.fill();
      if (rival.bubbleTime > 0 && rival.bubble) {
        ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = rival.style.color; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.arc(rival.x + 8, rival.y - 9, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = "4px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(rival.bubble, rival.x + 8, rival.y - 8.8);
      }
      ctx.font = "800 4.4px Fredoka, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.lineWidth = 1.4; ctx.strokeStyle = "#fffdf6"; ctx.fillStyle = rival.style.color;
      ctx.strokeText(rival.name, rival.x, rival.y - 7.5); ctx.fillText(rival.name, rival.x, rival.y - 7.5);
    }
    drawTwingo(ctx, player);
    if (player.fuel < 3 && !player.tow) {
      for (let i = 0; i < 3; i += 1) {
        const phase = (state.time * 1.6 + i / 3) % 1;
        ctx.fillStyle = "rgba(70,70,70," + (0.45 * (1 - phase)) + ")";
        ctx.beginPath(); ctx.arc(player.x - Math.cos(player.angle) * (6 + phase * 6), player.y - Math.sin(player.angle) * (6 + phase * 6), 1.4 + phase * 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (player.durability < 30) {
      ctx.fillStyle = "rgba(90,90,90," + (0.25 + 0.2 * Math.sin(state.time * 9)) + ")";
      ctx.beginPath(); ctx.arc(player.x - Math.cos(player.angle) * 5, player.y - Math.sin(player.angle) * 5, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    // Flèche au bord de l'écran vers la livraison
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (player.job) {
      const goal = world.byId.get(player.job.to);
      const gx = W / 2 + (goal.x - state.camera.x) * zoom;
      const gy = H / 2 + (goal.y - state.camera.y) * zoom;
      const margin = 60 * ratio;
      if (gx < margin || gy < margin || gx > W - margin || gy > H - margin) {
        const angle = Math.atan2(gy - H / 2, gx - W / 2);
        const ex = Math.max(margin, Math.min(W - margin, W / 2 + Math.cos(angle) * W));
        const ey = Math.max(margin, Math.min(H - margin, H / 2 + Math.sin(angle) * H));
        const t = Math.min((W / 2 - margin) / Math.abs(Math.cos(angle) || 1e-6), (H / 2 - margin) / Math.abs(Math.sin(angle) || 1e-6));
        const px = W / 2 + Math.cos(angle) * t; const py = H / 2 + Math.sin(angle) * t;
        void ex; void ey;
        ctx.save(); ctx.translate(px, py); ctx.rotate(angle);
        ctx.fillStyle = "#ffd23f"; ctx.strokeStyle = "#7a5a00"; ctx.lineWidth = 2 * ratio;
        ctx.beginPath(); ctx.moveTo(18 * ratio, 0); ctx.lineTo(-10 * ratio, -12 * ratio); ctx.lineTo(-4 * ratio, 0); ctx.lineTo(-10 * ratio, 12 * ratio); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }
    if (player.fuel < 12 && !player.tow) {
      const close = nearest(stations, player.x, player.y).item;
      const sx = W / 2 + ((close.kind === "city" ? close.x : close.px) - state.camera.x) * zoom;
      const sy = H / 2 + ((close.kind === "city" ? close.y : close.py) - state.camera.y) * zoom;
      const margin = 70 * ratio;
      if (sx < margin || sy < margin || sx > W - margin || sy > H - margin) {
        const angle = Math.atan2(sy - H / 2, sx - W / 2);
        const t = Math.min((W / 2 - margin) / Math.abs(Math.cos(angle) || 1e-6), (H / 2 - margin) / Math.abs(Math.sin(angle) || 1e-6)) * 0.86;
        ctx.save(); ctx.translate(W / 2 + Math.cos(angle) * t, H / 2 + Math.sin(angle) * t);
        ctx.fillStyle = "#ff8c00"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 3 * ratio;
        ctx.beginPath(); ctx.arc(0, 0, 17 * ratio, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.rotate(angle); ctx.beginPath(); ctx.moveTo(26 * ratio, 0); ctx.lineTo(17 * ratio, -7 * ratio); ctx.lineTo(17 * ratio, 7 * ratio); ctx.closePath(); ctx.fill();
        ctx.rotate(-angle); ctx.font = (16 * ratio) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("⛽", 0, 1 * ratio);
        ctx.restore();
      }
    }
    if (player.fuel < RESERVE && !player.tow) {
      const pulse = 0.18 + 0.12 * Math.sin(state.time * (player.fuel < 3 ? 12 : 5));
      const gradient = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
      gradient.addColorStop(0, "rgba(214,40,40,0)"); gradient.addColorStop(1, "rgba(214,40,40," + pulse + ")");
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, W, H);
    }
    if (player.tow) { ctx.fillStyle = "rgba(20,25,35,.28)"; ctx.fillRect(0, 0, W, H); }
    drawMinimap(W, H, ratio);
    if (state.flash > 0) { ctx.fillStyle = "rgba(255,255,255," + Math.min(0.75, state.flash * 2.2) + ")"; ctx.fillRect(0, 0, W, H); }
  }

  function drawMinimap(W, H, ratio) {
    const b = world.bounds;
    const size = Math.min(190, window.innerWidth * 0.22) * ratio;
    const scale = size / Math.max(b.w, b.h);
    const mw = b.w * scale; const mh = b.h * scale;
    const x0 = W - mw - 16 * ratio; const y0 = H - mh - 16 * ratio;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = "#fffdf6"; roundRect(ctx, x0 - 6 * ratio, y0 - 6 * ratio, mw + 12 * ratio, mh + 12 * ratio, 12 * ratio); ctx.fill();
    ctx.drawImage(layer, x0, y0, mw, mh);
    ctx.globalAlpha = 1;
    if (world.dynamic) {
      ctx.lineWidth = 1.2 * ratio; ctx.lineCap = "round";
      for (const route of world.routes) {
        ctx.strokeStyle = ROAD[route.road_type].border;
        ctx.beginPath();
        route.points.forEach((pt, i) => { const mx = x0 + (pt.x - b.x) * scale; const my = y0 + (pt.y - b.y) * scale; if (i) ctx.lineTo(mx, my); else ctx.moveTo(mx, my); });
        ctx.stroke();
      }
    }
    const dot = (x, y, color, r) => { ctx.fillStyle = color; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5 * ratio; ctx.beginPath(); ctx.arc(x0 + (x - b.x) * scale, y0 + (y - b.y) * scale, r * ratio, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
    if (player.job) { const g = world.byId.get(player.job.to); ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 3 * ratio; ctx.beginPath(); ctx.arc(x0 + (g.x - b.x) * scale, y0 + (g.y - b.y) * scale, 7 * ratio, 0, Math.PI * 2); ctx.stroke(); }
    for (const jam of jams) dot(jam.x, jam.y, "#ff8c00", 2.6);
    for (const s of stations) if (s.kind === "aire") dot(s.px, s.py, "#ffd23f", 2.4);
    for (const rival of rivalCars) dot(rival.x, rival.y, rival.style.color, 4);
    dot(player.x, player.y, (player.palette && player.palette[0]) || "#ffd84d", 5);
    ctx.restore();
  }

  function gauge(label, value, max, color, text) {
    const pct = Math.max(0, Math.min(100, 100 * value / max));
    return '<div class="arcade-gauge"><span>' + label + '</span><div class="arcade-bar"><i style="width:' + pct.toFixed(0) + "%;background:" + color + '"></i></div><b>' + text + "</b></div>";
  }

  let lastHud = "";
  function rewardBlock(reward) {
    if (!reward) return "";
    if (reward === "pending") return '<div class="arcade-reward">Enregistrement de la course…</div>';
    if (reward.error) return '<div class="arcade-reward is-error">Récompenses non enregistrées : ' + escapeHtml(reward.error) + "</div>";
    const stars = reward.stars.map((ok) => '<span class="' + (ok ? "is-on" : "") + '">★</span>').join("");
    return '<div class="arcade-reward"><div class="arcade-reward-stars">' + stars + "</div>" +
      '<ul>' + reward.labels.map((label, index) => '<li class="' + (reward.stars[index] ? "is-done" : "") + '">' + escapeHtml(label) + "</li>").join("") + "</ul>" +
      "<strong>+" + reward.reward + " pièces de carrière" + (reward.new_stars ? " · " + reward.new_stars + " nouvelle" + (reward.new_stars > 1 ? "s" : "") + " étoile" + (reward.new_stars > 1 ? "s" : "") : "") + "</strong>" +
      (reward.best_time ? "<em>Record : " + reward.best_time + " s</em>" : "") + "</div>";
  }
  function renderHud() {
    const surface = player.surface;
    const where = !surface ? "" : surface.kind === "road" ? ROAD[surface.type].label : surface.kind === "city" ? displayCity(surface.node.city) : surface.kind === "water" ? "Dans l'eau !" : "Hors piste";
    const standings = [{ name: player.name, vp: player.vp, color: (player.palette && player.palette[0]) || "#ffd84d", you: true }, ...rivalCars.map((rival) => ({ name: rival.name, vp: rival.vp, color: rival.style.color }))].sort((a, b) => b.vp - a.vp);
    let job = '<div class="arcade-job"><span>Prépare-toi</span><strong>Premier colis au départ</strong></div>';
    if (player.job) {
      const left = player.job.deadline - state.time;
      const late = left < 0;
      const pct = Math.max(0, Math.min(100, 100 * left / player.job.allowed));
      job = '<div class="arcade-job' + (late ? " is-late" : left < 6 ? " is-hurry" : "") + '"><span>' + (late ? "En retard : PV divisés par deux" : "Colis urgent") + "</span><strong>" +
        escapeHtml(displayCity(world.byId.get(player.job.from).city)) + " → " + escapeHtml(displayCity(world.byId.get(player.job.to).city)) + "</strong>" +
        '<div class="arcade-timer"><i style="width:' + pct.toFixed(0) + '%"></i></div>' +
        "<em>⏱ " + (late ? "+" + Math.ceil(-left) : Math.ceil(left)) + " s · +" + (late ? Math.ceil(player.job.points / 2) : player.job.points) + " PV</em></div>";
    }
    const services = [player.repairing ? "🔧 Réparation…" : ""].filter(Boolean).join(" ");
    const autonomy = Math.round(player.fuel / (0.1 * FUEL_FACTOR) * 3.3);
    const close = nearest(stations, player.x, player.y);
    let fuelPanel = "";
    if (player.refueling && player.refuelStop) {
      const remaining = player.fuelRate ? Math.max(0, (TANK - player.fuel) / player.fuelRate) : 0;
      fuelPanel = '<div class="arcade-fuel is-filling"><b>⛽ Plein en cours · ' + escapeHtml(player.refuelStop.name) + " · " + remaining.toFixed(1).replace(".", ",") + " s</b>" +
        '<div class="arcade-bar big"><i style="width:' + (100 * player.fuel / TANK).toFixed(0) + '%;background:#5cb848"></i></div>' +
        "<span>+" + player.refuelStop.liters.toFixed(1) + " L · −" + Math.round(player.refuelStop.cost) + " pièces · " + String(player.stationNear?.price || FUEL_PRICE).replace(".", ",") + " pièce/L</span></div>";
    } else if (player.stationNear && player.fuel < TANK - 2 && !player.tow) {
      fuelPanel = '<div class="arcade-fuel"><b>⛽ ' + escapeHtml(player.stationNear.name) + "</b><span>Lâche l'accélérateur sous 30 km/h pour faire le plein (" + String(player.stationNear.price).replace(".", ",") + " pièce/L, 3 s)</span></div>";
    } else if (player.fuel > 0 && player.fuel < RESERVE && !player.tow) {
      fuelPanel = '<div class="arcade-fuel is-reserve"><b>' + (player.fuel < 3 ? "Le moteur tousse !" : "Réserve !") + "</b><span>Station la plus proche : " + escapeHtml(close.item.name) + " à " + Math.round(close.d * 3.3) + " km · autonomie " + autonomy + " km</span></div>";
    }
    let towPanel = "";
    if (player.tow) {
      towPanel = '<div class="arcade-tow"><b>PANNE SÈCHE</b><span>' + (player.tow.phase === "coming" ? "La dépanneuse arrive de " + escapeHtml(player.tow.target.name) + "…" : "Remorquage jusqu'à " + escapeHtml(player.tow.target.name) + "…") + "</span>" +
        "<em>" + Math.round(player.tow.started) + " s perdues · facture : −" + TOW_COST + " pièces, −" + TOW_VP + " PV · plein offert</em></div>";
    }
    let overlay = "";
    if (state.phase === "countdown") overlay = '<div class="arcade-center big">' + Math.max(1, Math.ceil(state.countdown - 0.2)) + "</div>";
    if (state.phase === "race" && state.time < 1.2) overlay = '<div class="arcade-center big">Partez !</div>';
    if (state.paused) overlay = '<div class="arcade-modal"><h2>Pause</h2><p>' + (rule ? "<b>" + escapeHtml(rule) + "</b> " : "") + 'Premier à ' + TARGET_VP + ' PV. Les colis s\'enchaînent sans pause : chacun a un délai, et en retard il ne rapporte que la moitié des points.</p><p>Surveille la jauge : un plein tient deux ou trois livraisons. Arrête-toi dans une station (villes ⛽ ou aires, plus chères) pour faire le plein. En panne sèche, tu attends la dépanneuse : des secondes perdues, −' + TOW_COST + ' pièces et −' + TOW_VP + ' PV. Radars : 110 sur autoroute, 80 sur nationale ; un flash coûte 15 pièces et 1 PV. Les bouchons ralentissent tout le monde.</p><p>Étoiles de carrière : gagner, gagner en 75 secondes ou moins, gagner sans remorquage.</p><div class="arcade-actions"><button class="primary-button" data-arcade="resume" type="button">Reprendre</button><button class="ghost-button" data-arcade="quit" type="button">Quitter</button></div></div>';
    if (state.finished) {
      const won = state.finished.winner === player;
      overlay = '<div class="arcade-modal"><span class="eyebrow">' + (won ? "Victoire !" : "Course terminée") + "</span><h2>" + (won ? "Tu gagnes la course arcade" : escapeHtml(state.finished.winner.name) + " gagne") + "</h2>" +
        '<ol class="arcade-ranking">' + state.finished.ranking.map((row) => '<li class="' + (row.you ? "is-you" : "") + '"><strong>' + escapeHtml(row.name) + "</strong><span>" + row.vp + " PV</span></li>").join("") + "</ol>" +
        "<p>" + player.deliveries + " livraison" + (player.deliveries > 1 ? "s" : "") + " · " + Math.round(state.time) + " s · " + player.tolls + " pièces de péage · " + player.flashes + " flash" + (player.flashes > 1 ? "s" : "") + " (" + player.fines + " pièces) · " + player.tows + " panne" + (player.tows > 1 ? "s" : "") + " sèche" + (player.tows > 1 ? "s" : "") + (player.lostToTow ? " (" + player.lostToTow + " s perdues)" : "") + " · " + player.late + " retard" + (player.late > 1 ? "s" : "") + "</p>" +
        rewardBlock(state.reward) +
        '<div class="arcade-actions"><button class="primary-button" data-arcade="restart" type="button">Rejouer</button><button class="ghost-button" data-arcade="quit" type="button">Retour à la carrière</button></div></div>';
    }
    const html =
      '<div class="arcade-top">' +
        '<div class="arcade-card arcade-gauges">' +
          gauge("Carburant", player.fuel, TANK, player.fuel < RESERVE ? "#e2574c" : player.fuel < 14 ? "#f4a51c" : "#5cb848", player.fuel.toFixed(0) + " L") +
          '<div class="arcade-autonomy' + (player.fuel < RESERVE ? " is-low" : "") + '">Autonomie ~' + autonomy + " km · ⛽ " + escapeHtml(close.item.name) + " à " + Math.round(close.d * 3.3) + " km</div>" +
          gauge("Durabilité", player.durability, 100, player.durability < 30 ? "#e2574c" : "#3f80e0", player.durability.toFixed(0) + " %") +
          '<div class="arcade-stats"><span>🪙 <b>' + player.coins + "</b></span><span>★ <b>" + player.vp + "</b> / " + TARGET_VP + " PV</span><span>" + Math.round(Math.abs(player.speed) * 3.3) + " km/h</span></div>" +
        "</div>" +
        job +
        '<div class="arcade-card arcade-standings">' + standings.map((row) => '<div class="' + (row.you ? "is-you" : "") + '"><i style="background:' + row.color + '"></i><strong>' + escapeHtml(row.name) + "</strong><span>" + row.vp + " PV</span></div>").join("") +
          '<button class="arcade-quit" data-arcade="pause" type="button" title="Pause (Échap)">❚❚</button></div>' +
      "</div>" +
      '<div class="arcade-where">' + escapeHtml(where) + (services ? " · " + services : "") + (player.jam ? " · 🚗 Bouchon !" : "") + "</div>" + fuelPanel + towPanel +
      (player.radarNear ? (() => {
        const kmh = Math.round(Math.abs(player.speed) * 3.3);
        const level = kmh > player.radarNear.limit + RADAR_TOLERANCE ? "is-over" : kmh > player.radarNear.limit ? "is-near" : "is-ok";
        return '<div class="arcade-radar ' + level + '"><b>' + player.radarNear.limit + "</b><span>Tu es à " + kmh + " km/h</span><em>Radar à " + Math.round(player.radarNear.d * 3.3) + " m</em></div>";
      })() : "") +
      (state.messageTime > 0 ? '<div class="arcade-message">' + escapeHtml(state.message) + "</div>" : "") +
      '<div class="arcade-toasts">' + state.toasts.map((toast) => '<div style="border-color:' + toast.color + '">' + escapeHtml(toast.text) + "</div>").join("") + "</div>" +
      '<div class="arcade-help">ZQSD ou flèches : conduire · Espace : frein à main · Échap : pause</div>' +
      '<div class="arcade-touch"><button data-key="left" type="button">◀</button><button data-key="right" type="button">▶</button><button data-key="down" type="button">▼</button><button data-key="up" type="button">▲</button></div>' +
      overlay;
    if (html !== lastHud) { hud.innerHTML = html; lastHud = html; }
  }

  // ---- boucle
  let last = performance.now();
  let running = true;
  let hudClock = 0;
  function simulate(dt) {
    if (!state.paused && state.phase !== "finished") {
      if (state.phase === "countdown") { state.countdown -= dt; if (state.countdown <= 0) { state.phase = "race"; state.time = 0; assignJob(player.city); if (rule) game.toast("Règle de la saison : " + rule, "#c9543f"); } }
      else {
        state.time += dt;
        state.flash = (state.flash || 0) - dt;
        for (const jam of jams) jam.life -= dt;
        for (let i = jams.length - 1; i >= 0; i -= 1) if (jams[i].life <= 0) jams.splice(i, 1);
        jamClock -= dt;
        if (jams.length < jamCount && jamClock <= 0) {
          const jam = spawnJam(world, rng, jams, player);
          if (jam) {
            jams.push(jam);
            game.toast("Bouchon signalé entre " + displayCity(world.byId.get(jam.route.from_node_id).city) + " et " + displayCity(world.byId.get(jam.route.to_node_id).city), "#ff8c00");
          }
          jamClock = 5 + rng() * 6;
        }
        updatePlayer(dt);
        for (const rival of rivalCars) updateRival(world, rival, dt, rng, game);
        const winner = [player, ...rivalCars].find((car) => car.vp >= TARGET_VP);
        if (winner) finish(winner);
      }
      state.messageTime -= dt;
      for (const toast of state.toasts) toast.time -= dt;
      state.toasts = state.toasts.filter((toast) => toast.time > 0);
    }
  }
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    simulate(dt);
    drawFrame();
    hudClock -= dt;
    if (hudClock <= 0) { renderHud(); hudClock = 0.1; }
    requestAnimationFrame(frame);
  }
  // Avance synchrone, utilisée par les tests de rendu (Chrome sans écran).
  function step(seconds) {
    for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) simulate(1 / 60);
    for (let i = 0; i < 40; i += 1) drawFrame();
    renderHud();
  }

  const KEYMAP = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Space: "brake" };
  const LETTERS = { z: "up", s: "down", q: "left", d: "right", w: "up", a: "left" };
  function onKey(event) {
    const action = KEYMAP[event.code] || LETTERS[(event.key || "").toLowerCase()];
    event.stopImmediatePropagation();
    if (event.type === "keydown" && event.key === "Escape") { if (!state.finished) { state.paused = !state.paused; lastHud = ""; } event.preventDefault(); return; }
    if (!action) return;
    event.preventDefault();
    if (event.type === "keydown") keys.add(action); else keys.delete(action);
  }
  function onClick(event) {
    const button = event.target.closest("[data-arcade]");
    if (!button) return;
    const action = button.dataset.arcade;
    if (action === "pause") { state.paused = true; lastHud = ""; }
    if (action === "resume") { state.paused = false; lastHud = ""; }
    if (action === "quit") close();
    if (action === "restart") { close(); openArcade(options); }
  }
  function onTouch(event) {
    const button = event.target.closest("[data-key]");
    if (!button) return;
    event.preventDefault();
    if (event.type === "pointerdown") keys.add(button.dataset.key); else keys.delete(button.dataset.key);
  }
  function close() {
    running = false;
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKey, true);
    window.removeEventListener("resize", resize);
    root.remove();
    onExit?.();
  }
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);
  window.addEventListener("resize", resize);
  hud.addEventListener("click", onClick);
  hud.addEventListener("pointerdown", onTouch);
  hud.addEventListener("pointerup", onTouch);
  hud.addEventListener("pointerleave", onTouch, true);
  resize();
  requestAnimationFrame(frame);
  return { close, step, keys, choose, player, rivals: rivalCars, state, radars, jams, stations };
}
