import { escapeHtml } from "../services/html.js";
import { displayCity, landmarkFor } from "./BoardArt.js";

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8Z"/></svg>';
const LEVEL_LABEL = { facile: "facile", normal: "normal", expert: "expert" };
const ROAD_COLOR = { autoroute: "#ef6b5b", nationale: "#3f80e0", departementale: "#66c04a" };

export function starRow(count, total = 3) {
  let html = "";
  for (let index = 0; index < total; index += 1) {
    html += '<span class="career-star' + (index < count ? " is-earned" : "") + '">' + STAR + "</span>";
  }
  return '<span class="career-stars" aria-label="' + count + " étoile" + (count > 1 ? "s" : "") + " sur " + total + '">' + html + "</span>";
}

// Carte de la saison : la région, ses routes, et les épreuves reliées dans l'ordre.
function seasonMap(season, map, selectedId) {
  const regionIds = new Set(season.region_nodes);
  const nodes = (map?.nodes || []).filter((node) => regionIds.has(node.id));
  if (!nodes.length) return "";
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  const pad = 70;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const width = Math.max(...xs) - minX + pad;
  const height = Math.max(...ys) - minY + pad;
  const roads = (map.board_routes || [])
    .filter((route) => regionIds.has(route.from_node_id) && regionIds.has(route.to_node_id))
    .map((route) => {
      const a = byId.get(route.from_node_id);
      const b = byId.get(route.to_node_id);
      return '<line class="season-road" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + (ROAD_COLOR[route.road_type] || "#999") + '"/>';
    }).join("");
  const eventCities = new Set(season.events.map((event) => event.city));
  // Grande région : pastilles et noms plus gros pour rester lisibles une fois la carte réduite.
  const big = nodes.length > 20;
  const scale = big ? 2.4 : 1;
  // Noms des villes : on essaie dessous, dessus, à droite puis à gauche pour éviter les chevauchements.
  const taken = season.events.map((event) => byId.get(event.city)).filter(Boolean)
    .map((node) => ({ x0: node.x - 34, x1: node.x + 34, y0: node.y - 36, y1: node.y + 64 }));
  const placeLabel = (node, label) => {
    const width = label.length * 8 + 6;
    const options = [[0, 22, "middle"], [0, -14, "middle"], [12, 5, "start"], [-12, 5, "end"]];
    const boxes = options.map(([dx, dy, anchor]) => {
      const x0 = anchor === "middle" ? node.x + dx - width / 2 : anchor === "start" ? node.x + dx : node.x + dx - width;
      return { dx, dy, anchor, box: { x0, x1: x0 + width, y0: node.y + dy - 14, y1: node.y + dy + 3 } };
    });
    const free = boxes.find((item) => !taken.some((box) => item.box.x0 < box.x1 && item.box.x1 > box.x0 && item.box.y0 < box.y1 && item.box.y1 > box.y0)) || boxes[0];
    taken.push(free.box);
    return '<text x="' + (node.x + free.dx) + '" y="' + (node.y + free.dy) + '" text-anchor="' + free.anchor + '">' + escapeHtml(label) + "</text>";
  };
  const towns = nodes.filter((node) => !eventCities.has(node.id)).map((node) => (
    '<g class="season-town"><circle cx="' + node.x + '" cy="' + node.y + '" r="' + 6 * scale + '"/>' + (big ? "" : placeLabel(node, displayCity(node.city))) + "</g>"
  )).join("");
  const path = season.events.map((event) => byId.get(event.city)).filter(Boolean);
  const trail = path.length > 1 ? '<polyline class="season-trail" points="' + path.map((node) => node.x + "," + node.y).join(" ") + '"/>' : "";
  const pins = season.events.map((event) => {
    const node = byId.get(event.city);
    if (!node) return "";
    const state = event.best_stars ? "is-done" : event.unlocked ? "is-open" : "is-locked";
    const landmark = landmarkFor(node.id);
    return '<g class="season-pin ' + state + (event.id === selectedId ? " is-selected" : "") + '" data-career-select="' + escapeHtml(event.id) + '" role="button" tabindex="0" transform="translate(' + node.x + " " + node.y + ") scale(" + scale + ')">' +
      "<title>" + escapeHtml(event.number + ". " + event.title) + "</title>" +
      '<circle class="season-pin-ring" r="23"/>' +
      (landmark ? '<image href="' + landmark + '" x="-18" y="-18" width="36" height="36" clip-path="url(#season-clip)"/>' : '<circle class="season-pin-fill" r="18"/>') +
      '<circle class="season-pin-badge" cx="18" cy="-17" r="10"/><text class="season-pin-number" x="18" y="-13">' + event.number + "</text>" +
      (event.unlocked ? "" : '<text class="season-pin-lock" x="0" y="6">🔒</text>') +
      '<text class="season-pin-label" y="40">' + escapeHtml(displayCity(node.city)) + "</text>" +
      '<g class="season-pin-stars" transform="translate(-22 46)">' + [0, 1, 2].map((index) => (
        '<path transform="translate(' + index * 15 + ' 0) scale(.6)" class="' + (index < event.best_stars ? "is-earned" : "") + '" d="m12 2.5 2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8Z"/>'
      )).join("") + "</g>" +
    "</g>";
  }).join("");
  return '<svg class="season-map' + (big ? " is-big" : "") + '" viewBox="' + minX + " " + minY + " " + width + " " + height + '" role="img" aria-label="Carte de la saison ' + season.number + '">' +
    '<defs><clipPath id="season-clip"><circle r="18"/></clipPath></defs>' +
    roads + trail + towns + pins +
  "</svg>";
}

function eventDetail(event) {
  if (!event) return "";
  const rivals = event.rivals.map((rival) => "<li><strong>" + escapeHtml(rival.name) + "</strong> <em>" + escapeHtml(rival.style || LEVEL_LABEL[rival.level] || rival.level) + "</em></li>").join("");
  return '<article class="career-event' + (event.unlocked ? "" : " is-locked") + '">' +
    '<div class="career-event-head"><span class="career-event-number">' + event.number + "</span>" +
      "<div><strong>" + escapeHtml(event.title) + "</strong>" + starRow(event.best_stars) + "</div></div>" +
    '<p class="career-rule">' + escapeHtml(event.rule) + "</p>" +
    (event.modifiers?.length ? '<div class="career-modifiers">' + event.modifiers.map((item) => "<span>" + escapeHtml(item) + "</span>").join("") + "</div>" : "") +
    "<p>" + escapeHtml(event.briefing) + "</p>" +
    rewardCard(event.reward_skin, event.best_stars > 0) +
    '<ul class="career-objectives">' + event.stars.map((label, index) => '<li class="' + (index < event.best_stars ? "is-done" : "") + '">' + escapeHtml(label) + "</li>").join("") + "</ul>" +
    '<div class="career-rivals"><span>Rivaux</span><ul>' + rivals + "</ul></div>" +
    '<div class="career-event-foot">' +
      (event.plays ? "<span>" + event.plays + " course" + (event.plays > 1 ? "s" : "") + (event.best_rounds ? " · record " + event.best_rounds + " manches" : "") + "</span>" : "<span>" + (event.unlocked ? "Jamais courue" : event.number === 1 ? "Gagne la finale de la saison précédente" : "Gagne l'épreuve précédente pour la débloquer") + "</span>") +
      '<button class="primary-button" data-career-briefing="' + escapeHtml(event.id) + '" ' + (event.unlocked ? "" : "disabled") + ' type="button">' + (event.plays ? "Rejouer" : "Prendre le départ") + "</button>" +
    "</div>" +
  "</article>";
}

function initials(name) {
  return String(name || "?").split(/\s+/).map((part) => part[0] || "").join("").slice(0, 2).toUpperCase();
}

function duelLine(record) {
  if (!record || (!record.wins && !record.losses)) return "Premier duel";
  const last = record.last_won === null || record.last_won === undefined ? "" : (record.last_won ? " · dernier duel gagné" : " · dernier duel perdu") + (record.last_event_title ? " (" + record.last_event_title + ")" : "");
  return "Duels : " + record.wins + " gagné" + (record.wins > 1 ? "s" : "") + ", " + record.losses + " perdu" + (record.losses > 1 ? "s" : "") + last;
}

function rivalCard(rival) {
  return '<article class="rival-card">' +
    '<span class="rival-avatar" aria-hidden="true">' + escapeHtml(initials(rival.name)) + "</span>" +
    '<div class="rival-body">' +
      '<div class="rival-head"><strong>' + escapeHtml(rival.name) + "</strong><em>" + escapeHtml(rival.style || "") + " · " + (LEVEL_LABEL[rival.level] || rival.level) + "</em></div>" +
      "<p>" + escapeHtml(rival.trait || "") + "</p>" +
      (rival.intro ? '<blockquote>«\u00a0' + escapeHtml(rival.intro) + "\u00a0»</blockquote>" : "") +
      '<span class="rival-record">' + escapeHtml(duelLine(rival.record)) + "</span>" +
    "</div>" +
  "</article>";
}

// Briefing d'avant-course : règle, objectifs, rivaux et souvenirs des duels.
function careerBriefing(event) {
  if (!event) return "";
  return '<div class="modal-backdrop career-briefing-backdrop">' +
    '<aside class="career-briefing" role="dialog" aria-modal="true" aria-label="Briefing de l\'épreuve">' +
      '<div class="career-briefing-head"><span class="career-event-number">' + event.number + "</span>" +
        '<div><span class="eyebrow">Briefing</span><h2>' + escapeHtml(event.title) + "</h2></div>" +
        '<button class="icon-button" data-action="close-career-briefing" aria-label="Fermer le briefing" type="button">&times;</button></div>' +
      '<p class="career-rule">' + escapeHtml(event.rule) + "</p>" +
      (event.modifiers?.length ? '<div class="career-modifiers">' + event.modifiers.map((item) => "<span>" + escapeHtml(item) + "</span>").join("") + "</div>" : "") +
      "<p>" + escapeHtml(event.briefing) + "</p>" +
      rewardCard(event.reward_skin, event.best_stars > 0) +
      '<div class="career-briefing-goals"><span>Objectifs</span><ul class="career-objectives">' + event.stars.map((label, index) => '<li class="' + (index < event.best_stars ? "is-done" : "") + '">' + escapeHtml(label) + "</li>").join("") + "</ul></div>" +
      '<div class="career-briefing-rivals"><span>Sur la ligne de départ</span>' + event.rivals.map(rivalCard).join("") + "</div>" +
      '<div class="career-briefing-actions">' +
        '<button class="ghost-button" data-action="close-career-briefing" type="button">Retour à la carte</button>' +
        '<button class="primary-button" data-career-start="' + escapeHtml(event.id) + '" type="button">C\'est parti !</button>' +
      "</div>" +
    "</aside>" +
  "</div>";
}

function garagePanel(garage, rewards) {
  if (!garage) return "";
  const pips = (upgrade) => {
    let html = "";
    for (let index = 0; index < upgrade.max_level; index += 1) html += '<i class="' + (index < upgrade.level ? "is-on" : "") + '"></i>';
    return '<span class="career-pips" aria-label="Niveau ' + upgrade.level + " sur " + upgrade.max_level + '">' + html + "</span>";
  };
  return '<div class="career-garage">' +
    '<div class="career-garage-head"><div><span class="eyebrow">Garage de carrière</span><h3>Prépare ta Twingo</h3>' +
      "<p>Ces améliorations ne servent qu'en carrière : les parties entre amis restent à armes égales.</p></div>" +
      '<div class="career-wallet"><strong>' + garage.coins + "</strong><span>pièces de carrière</span></div>" +
    "</div>" +
    '<div class="career-upgrades">' + garage.upgrades.map((upgrade) => (
      '<article class="career-upgrade' + (upgrade.next_price === null ? " is-maxed" : "") + '">' +
        "<strong>" + escapeHtml(upgrade.title) + "</strong>" + pips(upgrade) +
        "<p>" + escapeHtml(upgrade.description) + "</p>" +
        '<span class="career-upgrade-effect">Actuel : ' + escapeHtml(upgrade.current_effect) + "</span>" +
        (upgrade.next_price === null
          ? '<button class="ghost-button" disabled type="button">Niveau maximum</button>'
          : '<button class="primary-button" data-career-upgrade="' + escapeHtml(upgrade.id) + '" ' + (upgrade.affordable ? "" : "disabled") + ' type="button">Améliorer · ' + upgrade.next_price + " pièces</button>") +
      "</article>"
    )).join("") + "</div>" +
    (rewards ? '<p class="career-rewards">Primes : ' + rewards.participation + " pièces par course, +" + rewards.win + " pour une victoire, +" + rewards.new_star + " par nouvelle étoile.</p>" : "") +
  "</div>";
}

function rewardCard(skin, owned) {
  if (!skin) return "";
  return '<div class="career-reward' + (owned ? " is-owned" : "") + '">' +
    '<img src="' + escapeHtml(skin.asset) + '" alt="" />' +
    "<div><span>" + (owned ? "Récompense obtenue" : "Récompense de la finale") + "</span><strong>" + escapeHtml(skin.name) + "</strong>" +
    "<em>" + escapeHtml(skin.rarity) + " · " + escapeHtml(skin.inspired_by || "") + "</em></div>" +
  "</div>";
}

function arcadeCard(arcade) {
  if (!arcade) return "";
  const rivals = arcade.rivals.map((rival) => rival.name).join(", ").replace(/, ([^,]*)$/, " et $1");
  return '<div class="career-arcade' + (arcade.unlocked ? "" : " is-locked") + '"><div><strong>Conduite arcade · ' + escapeHtml(arcade.title.replace("Course arcade : ", "")) + "</strong>" +
    "<span>" + escapeHtml(arcade.rule ? arcade.rule + " " : "") + "Livraisons chronométrées au clavier (ZQSD ou flèches) contre " + escapeHtml(rivals) + ".</span>" +
    arcadeRecord(arcade) + "</div>" +
    '<button class="primary-button" data-action="open-arcade" data-arcade-event="' + escapeHtml(arcade.id) + '" ' + (arcade.unlocked ? "" : "disabled") + ' type="button">' + (arcade.unlocked ? "Prendre le volant" : "🔒 Saison fermée") + "</button></div>";
}

function arcadeRecord(arcade) {
  if (!arcade) return "";
  const stars = "★".repeat(arcade.best_stars) + "☆".repeat(3 - arcade.best_stars);
  return '<span class="career-arcade-record">' + stars + (arcade.plays ? " · " + arcade.plays + " course" + (arcade.plays > 1 ? "s" : "") : " · jamais courue") + (arcade.best_time ? " · record " + arcade.best_time + " s" : "") + "</span>";
}

function seasonStrip(seasons, current) {
  return '<nav class="career-season-strip" aria-label="Saisons">' + seasons.map((season) => {
    const target = season.events.find((event) => event.unlocked && !event.best_stars) || season.events.filter((event) => event.unlocked).pop() || season.events[0];
    return '<button class="career-season-tab' + (season.id === current.id ? " is-active" : "") + (season.unlocked ? "" : " is-locked") + (season.completed ? " is-done" : "") + '" ' +
      (season.unlocked ? 'data-career-select="' + escapeHtml(target.id) + '"' : "disabled") + ' type="button">' +
      (season.reward_skin ? '<img src="' + escapeHtml(season.reward_skin.asset) + '" alt="" />' : "") +
      "<span>Saison " + season.number + (season.unlocked ? "" : " 🔒") + "</span><strong>" + escapeHtml(season.title) + "</strong>" +
      "<em>" + season.stars + " / " + season.max_stars + " ★</em>" +
    "</button>";
  }).join("") + "</nav>";
}

export function CareerPanel(career, map, selectedId, briefingId = null) {
  if (!career) {
    return '<section class="session-panel career-panel"><p class="empty-state">Chargement de la carrière…</p></section>';
  }
  const allEvents = career.seasons.flatMap((season) => season.events);
  // Par défaut : la première épreuve débloquée pas encore réussie, sinon la dernière débloquée.
  const fallback = allEvents.find((event) => event.unlocked && !event.best_stars) || allEvents.filter((event) => event.unlocked).pop() || allEvents[0];
  const selected = allEvents.find((event) => event.id === selectedId) || fallback;
  const season = career.seasons.find((item) => item.events.includes(selected)) || career.seasons[0];
  return '<section class="session-panel career-panel">' +
    '<div class="career-hero"><div><span class="eyebrow">Mode carrière</span><h2>De Lisbonne à Moscou</h2>' +
      "<p>Ta Twingo 1, des rivaux qui ne lâchent rien, une région après l'autre.</p></div>" +
      '<div class="career-total"><strong>' + career.total_stars + " / " + career.max_stars + "</strong><span>étoiles</span></div>" +
    "</div>" +
    seasonStrip(career.seasons, season) +
    '<div class="career-season">' +
      '<div class="career-season-head"><div><span class="eyebrow">Saison ' + season.number + " · " + escapeHtml(season.region_label) + "</span>" +
        "<h3>" + escapeHtml(season.title) + "</h3><p>" + escapeHtml(season.description) + "</p></div>" +
        '<div class="career-season-score">' + starRow(Math.round(3 * season.stars / Math.max(1, season.max_stars))) + "<span>" + season.stars + " / " + season.max_stars + "</span>" + (season.completed ? '<em class="career-badge">Saison bouclée</em>' : "") + "</div>" +
      "</div>" +
      arcadeCard((career.arcade || []).find((item) => item.season === season.id)) +
      '<div class="career-season-body">' +
        '<div class="career-map-card">' + seasonMap(season, map, selected?.id) + "</div>" +
        eventDetail(selected) +
      "</div>" +
    "</div>" +
    garagePanel(career.garage, career.rewards) +
    careerBriefing(allEvents.find((event) => event.id === briefingId && event.unlocked)) +
  "</section>";
}

// Bilan affiché à la fin d'une épreuve.
export function careerResult(session) {
  const result = session?.career?.result;
  if (!result) return "";
  const earned = result.stars.filter(Boolean).length;
  const stats = result.stats || {};
  const statItems = [
    [stats.rounds ?? result.rounds, "manches"],
    [stats.trajets, "trajets bouclés"],
    [stats.tows, "remorquage" + (stats.tows > 1 ? "s" : "")],
    [stats.durability === undefined ? undefined : stats.durability + " %", "durabilité"],
  ].filter(([value]) => value !== undefined && value !== null);
  const rank = result.rank ? (result.rank === 1 ? "1re place" : result.rank + "e place") : "";
  return '<div class="career-result' + (result.won ? " is-won" : "") + '">' +
    "<strong>" + (result.won ? "Épreuve gagnée !" : "Épreuve perdue") + "</strong>" +
    (rank ? '<span class="career-result-rank">' + rank + "</span>" : "") + starRow(earned) +
    '<ul class="career-objectives">' + result.labels.map((label, index) => '<li class="' + (result.stars[index] ? "is-done" : "") + '">' + escapeHtml(label) + "</li>").join("") + "</ul>" +
    (statItems.length ? '<div class="career-result-stats">' + statItems.map(([value, label]) => "<span><b>" + escapeHtml(String(value)) + "</b>" + label + "</span>").join("") + "</div>" : "") +
    (result.rivals?.length ? '<div class="career-result-rivals">' + result.rivals.map((rival) => (
      '<div class="rival-reaction' + (rival.beaten ? " is-beaten" : "") + '">' +
        '<span class="rival-avatar" aria-hidden="true">' + escapeHtml(initials(rival.name)) + "</span>" +
        "<div><strong>" + escapeHtml(rival.name) + "</strong> <em>" + (rival.beaten ? "battu" : "devant toi") + " · duels " + rival.wins + "–" + rival.losses + "</em>" +
        "<p>«\u00a0" + escapeHtml(rival.line) + "\u00a0»</p></div>" +
      "</div>"
    )).join("") + "</div>" : "") +
    '<span class="career-result-reward">' + (result.reward ? "+" + result.reward + " pièces de carrière" : "") + (result.new_stars ? " · " + result.new_stars + " nouvelle" + (result.new_stars > 1 ? "s" : "") + " étoile" + (result.new_stars > 1 ? "s" : "") : "") + "</span>" +
    (result.unlocked ? '<span class="career-result-unlock">Épreuve ' + result.unlocked.number + " débloquée : " + escapeHtml(result.unlocked.title) + "</span>" : "") +
    (result.season_done ? '<span class="career-result-unlock">Saison bouclée, bravo !</span>' : "") +
    (result.reward_skin ? '<div class="career-reward is-new"><img src="' + escapeHtml(result.reward_skin.asset) + '" alt="" /><div><span>Nouveau skin débloqué</span><strong>' + escapeHtml(result.reward_skin.name) + "</strong><em>" + escapeHtml(result.reward_skin.rarity) + "</em></div></div>" : "") +
  "</div>";
}
