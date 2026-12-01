import { displayCity, landmarkFor, ROAD_COLORS } from "./BoardArt.js";
import { escapeHtml } from "../services/html.js";
import { cityName } from "../services/state.js";

const COIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="13" rx="8.5" ry="7.5" fill="#d99a14"/><ellipse cx="12" cy="11.5" rx="8.5" ry="7.5" fill="#ffd23f"/><ellipse cx="12" cy="11.5" rx="5.2" ry="4.4" fill="none" stroke="#d99a14" stroke-width="1.6"/></svg>';
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8Z" fill="#ffd23f" stroke="#c98a00" stroke-width="1.2" stroke-linejoin="round"/></svg>';

function cityLabel(id) {
  return escapeHtml(displayCity(cityName(id)));
}

function medallion(id) {
  const src = landmarkFor(id);
  return '<span class="medallion' + (src ? "" : " is-town") + '">' + (src ? '<img src="' + src + '" alt="" />' : "") + "</span>";
}

export function tripRibbon(card, tiles = 4) {
  const ids = card?.trajet?.city_ids || [];
  if (ids.length < 2) return "";
  const long = card.trajet.kind === "long";
  const colors = long ? ["autoroute", "autoroute", "nationale", "autoroute", "nationale"] : ["autoroute", "nationale", "departementale", "nationale"];
  const strip = colors.slice(0, tiles).map((road) => '<i style="background:' + ROAD_COLORS[road].top + ";box-shadow:0 3px 0 " + ROAD_COLORS[road].lip + '"></i>').join("");
  return '<div class="trip-ribbon">' +
    '<div class="trip-end">' + medallion(ids[0]) + "<small>" + cityLabel(ids[0]) + "</small></div>" +
    '<div class="trip-strip">' + strip + "</div>" +
    '<div class="trip-end">' + medallion(ids[ids.length - 1]) + "<small>" + cityLabel(ids[ids.length - 1]) + "</small></div>" +
  "</div>";
}

// Même barème que le serveur : 1 PV par 120 km (5 à 30 PV), 10 pièces par PV.
export function tripPoints(card) {
  return Math.max(5, Math.min(30, Math.round((card?.trajet?.distance_hint || 0) / 120)));
}

function trajetXp(card) {
  return card?.trajet?.reward_xp || Math.max(1, Math.round((card?.trajet?.distance_hint || 0) / 100));
}

function tripTitle(card) {
  const ids = card?.trajet?.city_ids || [];
  return ids.length >= 2 ? cityLabel(ids[0]) + " &rarr; " + cityLabel(ids[ids.length - 1]) : escapeHtml(card.name);
}

function cardArt(card) {
  if (card.type === "trajet") return '<div class="collect-art trip-art">' + tripRibbon(card) + "</div>";
  const src = card.type === "malus" ? "/assets/art/radar.webp" : card.type === "bonus" ? "/assets/art/bonus.webp" : "/assets/art/event.webp";
  return '<div class="collect-art"><img src="' + src + '" alt="" /></div>';
}

export function CardPopup(card) {
  if (!card) return "";
  const kind = card.type === "trajet" ? "trajet" : card.type === "malus" ? "malus" : "bonus";
  const kicker = card.type === "trajet" ? (card.trajet?.kind === "long" ? "Long trajet" : "Trajet court") : card.type === "malus" ? "Malus" : "Bonus";
  return '<div class="modal-backdrop" data-action="close-card-popup">' +
    '<aside class="collect-card ' + kind + '" role="dialog" aria-modal="true">' +
      '<span class="collect-kicker">' + kicker + " &middot; " + escapeHtml(card.rarity || "") + "</span>" +
      "<h2>" + (card.type === "trajet" ? tripTitle(card) : escapeHtml(card.name)) + "</h2>" +
      cardArt(card) +
      "<p>" + escapeHtml(card.description || "") + "</p>" +
      (card.type === "trajet" ? '<div class="chip-row"><span class="chip">' + (card.trajet?.distance_hint || 0) + ' km</span><span class="chip xp">' + STAR + tripPoints(card) + " PV</span></div>" : "") +
      '<button class="primary-button" data-action="close-card-popup" type="button">Mettre dans l\'inventaire</button>' +
    "</aside>" +
  "</div>";
}

export function CarpoolerPopup(carpooler, map) {
  if (!carpooler) return "";
  const start = map.nodes.find((node) => node.id === carpooler.start_node_id);
  const destination = map.nodes.find((node) => node.id === carpooler.destination_node_id);
  const reward = carpooler.reward_coins || carpooler.reward || 0;
  return '<div class="modal-backdrop">' +
    '<aside class="event-card carpool" role="dialog" aria-modal="true">' +
      '<div class="event-title"><span>Covoiturage</span></div>' +
      '<img class="event-art" src="/assets/art/carpool.webp" alt="" />' +
      "<h2>" + escapeHtml(carpooler.name) + "</h2>" +
      '<div class="chip-row">' +
        '<span class="chip">' + escapeHtml(displayCity(start?.city || carpooler.start_node_id)) + " &rarr; " + escapeHtml(displayCity(destination?.city || carpooler.destination_node_id)) + "</span>" +
        (reward ? '<span class="chip coin">' + COIN + "+" + reward + " pi&egrave;ces</span>" : '<span class="chip xp">' + STAR + "Gros bonus de score</span>") +
      "</div>" +
      '<div class="event-actions">' +
        '<button class="primary-button" data-accept-carpooler="' + carpooler.id + '" type="button">Embarquer</button>' +
        '<button class="ghost-button" data-action="dismiss-carpooler" type="button">Refuser</button>' +
      "</div>" +
      '<small class="event-note">1 passager maximum</small>' +
    "</aside>" +
  "</div>";
}

export function EventPopup(event) {
  if (!event) return "";
  const tow = event.kind === "tow";
  const art = tow ? "/assets/art/tow.webp" : event.kind === "malus" ? "/assets/art/radar.webp" : event.kind === "bonus" ? "/assets/art/bonus.webp" : "/assets/art/event.webp";
  return '<div class="modal-backdrop" data-action="close-event-popup">' +
    '<aside class="event-card ' + (tow ? "tow" : event.kind) + '" role="dialog" aria-modal="true">' +
      '<div class="event-title"><span>' + escapeHtml(tow ? "Panne s\u00e8che" : event.name) + "</span></div>" +
      '<img class="event-art" src="' + art + '" alt="" />' +
      "<p>" + escapeHtml(event.description || "") + "</p>" +
      (tow ? '<div class="chip-row"><span class="chip">D&eacute;panneuse &rarr; ' + cityLabel(event.to) + '</span><span class="chip danger">' + COIN + "-" + event.cost + " pi&egrave;ces</span></div>" : "") +
      '<div class="event-actions"><button class="primary-button" data-action="close-event-popup" type="button">Continuer</button></div>' +
    "</aside>" +
  "</div>";
}

export function StartingTrajetChoice(session, selection = []) {
  const choices = session?.starting_trajet_choices || [];
  if (!choices.length) return "";
  const selected = new Set(selection.map(Number));
  const selectedCount = choices.filter((card) => selected.has(Number(card.inventory_id))).length;
  return '<div class="modal-backdrop start-choice-backdrop">' +
    '<aside class="start-choice-modal" role="dialog" aria-modal="true">' +
      '<div class="start-choice-heading"><h2>Choisis 3 trajets</h2><strong class="count-badge">' + selectedCount + "/3</strong></div>" +
      "<p>Trois trajets courts et deux longs, avec au moins un trajet facile depuis ta capitale.</p>" +
      '<div class="start-choice-row">' +
        choices.map((card) => {
          const isSelected = selected.has(Number(card.inventory_id));
          return '<button class="ticket-card' + (isSelected ? " is-selected" : "") + (card.trajet?.kind === "long" ? " is-long" : "") + '" data-start-choice-card="' + card.inventory_id + '" type="button">' +
            (isSelected ? '<span class="ticket-check">&#10003;</span>' : "") +
            "<strong>" + tripTitle(card) + "</strong>" +
            tripRibbon(card, 3) +
            (card.trajet?.kind === "long" ? '<span class="ticket-long">Long</span>' : "") +
            '<span class="chip-row"><span class="chip">' + (card.trajet?.distance_hint || 0) + ' km</span><span class="chip xp">' + STAR + tripPoints(card) + " PV</span></span>" +
          "</button>";
        }).join("") +
      "</div>" +
      '<div class="start-choice-actions"><button class="primary-button" data-action="confirm-start-trajets" ' + (selectedCount === 3 ? "" : "disabled") + ' type="button">Valider mes trajets</button></div>' +
    "</aside>" +
  "</div>";
}
