import { displayCity } from "./BoardArt.js";
import { escapeHtml } from "../services/html.js";
import { cityName } from "../services/state.js";

const ICONS = {
  fuel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h9a1 1 0 0 1 1 1v16H4V4a1 1 0 0 1 1-1Zm2 3v4h5V6H7Zm9 2 3 3v7a1.5 1.5 0 0 1-3 0v-4h-1v-2h2.5v-3l-2.5-2.5Z" fill="#e8594a"/></svg>',
  wrench: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 7a5 5 0 0 1-6.6 4.7L6.5 19.6a2 2 0 0 1-2.8-2.8l7.9-7.9A5 5 0 0 1 17.6 2l-3 3 1.9 2.6 2.9.5 1.4-2.7c.1.5.2 1 .2 1.6Z" fill="#5d6b7a"/></svg>',
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="13" rx="8.5" ry="7.5" fill="#d99a14"/><ellipse cx="12" cy="11.5" rx="8.5" ry="7.5" fill="#ffd23f"/><ellipse cx="12" cy="11.5" rx="5.2" ry="4.4" fill="none" stroke="#d99a14" stroke-width="1.6"/></svg>',
  road: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l5 18H4Z" fill="#5d6b7a"/><path d="M12 5v3M12 11v3M12 17v3" stroke="#fff" stroke-width="1.6"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8Z" fill="#ffd23f" stroke="#c98a00" stroke-width="1.2" stroke-linejoin="round"/></svg>',
};

function segments(value, max, tone, count = 8) {
  const filled = Math.round(Math.max(0, Math.min(1, value / Math.max(1, max))) * count);
  let html = "";
  for (let i = 0; i < count; i += 1) html += '<i class="' + (i < filled ? "on" : "") + '"></i>';
  return '<span class="gauge-bar ' + tone + '">' + html + "</span>";
}

function gauge(icon, label, value, max, tone, suffix = "") {
  return '<div class="gauge ' + tone + '">' + ICONS[icon] +
    '<div><span class="gauge-label">' + label + '<b>' + value + suffix + "</b></span>" + segments(value, max, tone) + "</div></div>";
}

export function HUD(user, progression, session = null, drawer = null, activeTrajets = 0) {
  if (!user || !progression) {
    return "";
  }
  const fuelCapacity = progression.fuel_capacity || 35;
  const durability = progression.durability ?? 100;
  const city = displayCity(cityName(progression.current_node_id));
  const turnName = session?.current_player?.display_name || "";
  return '<header class="hud">' +
    '<div class="brand-badge"><img src="/assets/cars/twingo-1.webp" alt="" /><span>Euro<b>Twingo</b></span></div>' +
    '<div class="hud-gauges">' +
      gauge("fuel", progression.fuel_reserve?.alert ? "R&eacute;serve" : "Carburant", progression.fuel, fuelCapacity, progression.fuel_reserve?.alert ? "fuel danger reserve" : "fuel", " L") +
      gauge("wrench", "Durabilit&eacute;", durability, 100, durability < 30 ? "durability danger" : "durability", "%") +
      '<div class="hud-chip coins">' + ICONS.coin + '<div><span>Pi&egrave;ces</span><b>' + progression.coins + "</b></div></div>" +
      '<div class="hud-chip km">' + ICONS.road + '<div><span>Km</span><b>' + (progression.distance_km || 0) + "</b></div></div>" +
      '<div class="hud-chip level">' + ICONS.star + '<div><span>Niveau ' + (progression.level || 1) + '</span><b>' + (progression.xp || 0) + " XP</b></div></div>" +
    "</div>" +
    '<div class="hud-turn' + (session?.is_my_turn ? " is-mine" : "") + '">' +
      '<span class="turn-badge">Tour ' + (session?.turn_number || 1) + "</span>" +
      '<span class="turn-who">' + (session?.is_my_turn ? "&Agrave; toi de jouer" : escapeHtml(turnName ? "Tour de " + turnName : "En attente")) + "</span>" +
      '<span class="turn-where">' + escapeHtml(city) + (progression.repairs_needed ? " &middot; panne" : "") + "</span>" +
    "</div>" +
    '<nav class="hud-actions">' +
      '<button class="hud-button' + (drawer === "partie" ? " is-active" : "") + '" data-drawer="partie" type="button">Partie</button>' +
      '<button class="hud-button' + (drawer === "inventaire" ? " is-active" : "") + '" data-drawer="inventaire" type="button">Inventaire<span class="count">' + activeTrajets + "</span></button>" +
      '<button class="icon-button" title="Quitter la partie" aria-label="Quitter la partie" data-action="close-session-or-logout" type="button">&times;</button>' +
    "</nav>" +
  "</header>";
}
