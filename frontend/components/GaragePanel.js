import { escapeHtml } from "../services/html.js";

const RARITY_CLASS = { Commun: "common", "Peu commun": "uncommon", Rare: "rare", Epique: "epic", Legendaire: "legendary", Mythique: "mythic" };
const RARITY_STARS = { Commun: 1, "Peu commun": 2, Rare: 3, Epique: 4, Legendaire: 5, Mythique: 6 };

function modelLabel(slug) {
  if (slug.startsWith("twingo-3-2019")) return "Twingo 3 (2019)";
  if (slug.startsWith("twingo-2-")) return "Twingo 2";
  if (slug.startsWith("twingo-3-")) return "Twingo 3";
  if (slug.startsWith("twingo-4-")) return "Twingo 4";
  return "Twingo 1";
}

function rarityLabel(rarity) {
  return { Epique: "\u00c9pique", Legendaire: "L\u00e9gendaire" }[rarity] || rarity;
}

function skinCard(skin) {
  const rarity = RARITY_CLASS[skin.rarity] || "common";
  const action = skin.unlocked
    ? '<button class="ghost-button" ' + (skin.equipped ? "disabled" : 'data-equip-skin="' + skin.slug + '"') + ' type="button">' + (skin.equipped ? "\u00c9quip\u00e9e" : "\u00c9quiper") + "</button>"
    : '<button class="ghost-button" disabled type="button">\u00c0 trouver</button>';
  return '<article class="skin-card rarity-' + rarity + (skin.equipped ? " is-equipped" : "") + (skin.unlocked ? "" : " is-locked") + '">' +
    '<span class="skin-stars">' + "\u2605".repeat(RARITY_STARS[skin.rarity] || 1) + "</span>" +
    '<div class="skin-photo"><img src="' + skin.asset + '" alt="" loading="lazy" />' + (skin.unlocked ? "" : '<span class="skin-lock" aria-hidden="true"></span>') + "</div>" +
    "<h3>" + escapeHtml(skin.name) + "</h3>" +
    '<span class="skin-model">' + escapeHtml(skin.inspired_by) + " \u00b7 " + rarityLabel(skin.rarity) + "</span>" +
    '<span class="skin-owned">' + (skin.unlocked ? skin.owned_count + " exemplaire" + (skin.owned_count > 1 ? "s" : "") : "Non obtenu") + "</span>" +
    '<div class="skin-actions">' + action +
      '<button class="ghost-button" data-fuse-skin="' + skin.slug + '" ' + (skin.can_fuse ? "" : "disabled") + ' type="button" title="Fusionner 5 exemplaires">Fusion 5x</button>' +
    "</div>" +
  "</article>";
}

export function GaragePanel(skins, lootboxes = 0, activeTab = "owned") {
  const safeTab = activeTab === "all" ? "all" : "owned";
  const ownedSkins = skins.filter((skin) => skin.unlocked);
  const visibleSkins = safeTab === "owned" ? ownedSkins : skins;
  const equipped = skins.find((skin) => skin.equipped) || ownedSkins[0];
  return '<section class="garage-panel garage-room">' +
    '<div class="garage-stage">' +
      '<span class="garage-title">Garage</span>' +
      (equipped ? '<img class="garage-car" src="' + equipped.asset + '" alt="" />' : "") +
      (equipped ? '<div class="garage-plate"><strong>' + escapeHtml(equipped.name) + "</strong><span>" + modelLabel(equipped.slug) + " · " + escapeHtml(equipped.inspired_by) + "</span></div>" : "") +
      '<div class="lootbox-card"><img src="/assets/art/lootbox.webp" alt="" />' +
        "<strong>" + lootboxes + " lootbox" + (lootboxes > 1 ? "es" : "") + "</strong>" +
        '<button class="primary-button" data-action="open-lootbox" ' + (lootboxes > 0 ? "" : "disabled") + ' type="button">Ouvrir</button>' +
      "</div>" +
    "</div>" +
    '<nav class="garage-tabs" aria-label="Filtres de skins">' +
      '<button class="ghost-button ' + (safeTab === "owned" ? "is-active" : "") + '" data-skin-tab="owned" type="button">Mes Twingo (' + ownedSkins.length + ")</button>" +
      '<button class="ghost-button ' + (safeTab === "all" ? "is-active" : "") + '" data-skin-tab="all" type="button">Collection compl\u00e8te (' + skins.length + ")</button>" +
    "</nav>" +
    '<div class="skins-list">' + (visibleSkins.length ? visibleSkins.map(skinCard).join("") : '<p class="empty-state">Aucun skin dans cet onglet.</p>') + "</div>" +
  "</section>";
}
