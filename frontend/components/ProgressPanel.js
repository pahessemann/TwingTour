import { escapeHtml } from "../services/html.js";

const BADGE_ART = {
  "premier-trajet": "roads",
  "routard-1000": "milestone",
  "anti-galere": "tow",
  voyageur: "capitals",
  corniche: "coast",
  "haute-montagne": "mountain",
  "bonne-compagnie": "carpool",
};

function badge(achievement, progression) {
  const value = Number(progression[achievement.condition_key] || 0);
  const unlocked = (progression.achievements || []).includes(achievement.slug) || value >= achievement.threshold;
  const ratio = Math.max(0, Math.min(1, value / Math.max(1, achievement.threshold)));
  const art = BADGE_ART[achievement.slug] || "milestone";
  const ring = unlocked || ratio <= 0 ? "" : '<svg class="badge-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="100" stroke-dasharray="' + (ratio * 100).toFixed(1) + ' 100"/></svg>';
  return '<article class="badge-card' + (unlocked ? " is-unlocked" : "") + '">' +
    '<div class="badge-medal"><img src="/assets/art/badge-' + art + '.webp" alt="" />' + ring + (unlocked ? "" : '<span class="badge-lock" aria-hidden="true"></span>') + "</div>" +
    "<strong>" + escapeHtml(achievement.name) + "</strong>" +
    "<span>" + escapeHtml(achievement.description) + "</span>" +
    "<em>" + (unlocked ? "D\u00e9bloqu\u00e9 \u00b7 +" + achievement.reward_xp + " XP" : Math.min(value, achievement.threshold) + " / " + achievement.threshold) + "</em>" +
  "</article>";
}

export function ProgressPanel(progression, history, achievements = [], skins = []) {
  if (!progression) {
    return '<section class="progress-panel"><p class="empty-state">Connecte-toi pour voir tes succ\u00e8s.</p></section>';
  }
  const nextDistance = progression.next_level_distance_km || 1000;
  const distance = progression.distance_km || 0;
  const percent = Math.min(100, Math.round(distance / nextDistance * 100));
  const equipped = skins.find((skin) => skin.equipped);
  return '<section class="progress-panel success-room">' +
    '<aside class="profile-card">' +
      '<div class="profile-avatar"><img src="' + (equipped?.asset || "/assets/cars/twingo-1.webp") + '" alt="" /></div>' +
      '<span class="level-ribbon">Niveau ' + progression.level + "</span>" +
      '<div class="level-bar" title="Kilom\u00e9trage vers le niveau suivant"><span style="width:' + percent + '%"></span></div>' +
      '<small class="level-caption">' + distance + " / " + nextDistance + " km</small>" +
      '<div class="profile-stats">' +
        "<div><b>" + distance + "</b><span>km parcourus</span></div>" +
        "<div><b>" + progression.completed_trajets + "</b><span>trajets</span></div>" +
        "<div><b>" + progression.successful_events + "</b><span>\u00e9v\u00e9nements</span></div>" +
        "<div><b>" + (progression.unlocked_skins || []).length + "</b><span>skins</span></div>" +
      "</div>" +
      '<div class="history-list"><span class="eyebrow">Derniers trajets</span>' +
        (history.length ? history.slice(0, 4).map((item) => "<span>" + escapeHtml(item.title) + "</span>").join("") : "<span>Aucun trajet pour l'instant</span>") +
      "</div>" +
    "</aside>" +
    '<div class="badges-card">' +
      '<h2 class="badges-title">Succ\u00e8s</h2>' +
      '<div class="badge-grid">' + (achievements.length ? achievements.map((item) => badge(item, progression)).join("") : '<p class="empty-state">Aucun succ\u00e8s disponible.</p>') + "</div>" +
    "</div>" +
  "</section>";
}
