import { escapeHtml } from "../services/html.js";
import { displayCity, displayCountry, sameSpot } from "./BoardArt.js";
import { careerResult } from "./CareerPanel.js";
import { cityName } from "../services/state.js";
function taskMarkup(task, enabled, hasActiveMission, currentUserId) {
  const done = Boolean(task.completed_by);
  const activeByMe = String(task.active_by) === String(currentUserId);
  const activeByOther = task.active_by && !activeByMe;
  const canActivate = enabled && !done && !activeByOther && (!hasActiveMission || activeByMe);
  return `
    <article class="task-card ${done ? "is-done" : ""}">
      <img class="task-icon" src="/assets/art/${task.mission_type === "deplacement" ? "mission-delivery" : "mission-local"}.webp" alt="" />
      <div class="card-topline">
        <span>${task.difficulty}</span>
        <strong>${task.speed}</strong>
      </div>
      <h3>${task.title}</h3>
      <p>${task.description}</p>
      <div class="task-rewards">
        <span>${task.mission_type === "deplacement" ? `Vers ${task.target_node_id}` : "Immobilisation"}</span>
        <span>+${task.reward_coins} pièces</span>
        <span>+${task.reward_xp} XP</span>
        <span>+${task.reward_durability || 0} durabilité</span>
        <span>${task.duration_turns || 1} tour${(task.duration_turns || 1) > 1 ? "s" : ""}</span>
      </div>
      <button class="ghost-button" data-activate-task="${task.difficulty}" ${canActivate ? "" : "disabled"} type="button">${done ? "Finie" : activeByMe ? "Active" : activeByOther ? "Prise" : "Activer"}</button>
    </article>
  `;
}


const BOT_LEVEL_LABELS = { facile: "Facile", normal: "Normal", expert: "Expert" };

function botBadge(isBot) {
  return isBot ? ' <span class="bot-badge" title="Pilote IA">IA</span>' : "";
}

function playerMarkup(player, currentUserId, isHost = false, turnUserId = null) {
  const inGame = turnUserId !== null;
  const place = displayCity(cityName(inGame ? player.current_node_id : player.spawn_node_id || player.current_node_id));
  const skin = player.equipped_skin_slug ? "/assets/skins/" + player.equipped_skin_slug + ".webp" : "/assets/cars/twingo-1.webp";
  const role = player.user_id === currentUserId ? "Toi" : player.is_bot ? "IA " + (BOT_LEVEL_LABELS[player.bot_level] || "") : "Pilote";
  const action = player.is_bot && isHost
    ? `<button class="bot-remove" data-remove-bot="${player.user_id}" type="button" title="Retirer ce pilote IA" aria-label="Retirer ${escapeHtml(player.display_name)}">×</button>`
    : '<span class="ready-check" aria-label="Prêt">✓</span>';
  return `
    <article class="lobby-player ${(inGame ? player.user_id === turnUserId : player.user_id === currentUserId) ? "is-me" : ""} ${player.is_bot ? "is-bot" : ""}">
      <img src="${skin}" alt="" />
      <div>
        <strong>${escapeHtml(player.display_name)}${botBadge(player.is_bot)}</strong>
        <em>${role} · ${escapeHtml(place)}${inGame && player.user_id === turnUserId ? " · joue" : ""}</em>
      </div>
      ${action}
    </article>
  `;
}

function botLevelOptions(selected = "normal") {
  return Object.entries(BOT_LEVEL_LABELS).map(([value, label]) => `<option value="${value}" ${value === selected ? "selected" : ""}>${label}</option>`).join("");
}


function spawnOptions(spawns, current) {
  return spawns.map((node) => `<option value="${node.id}" ${node.id === current ? "selected" : ""}>${displayCountry(node.country)} - ${displayCity(node.city)}</option>`).join("");
}


function standings(session) {
  const rows = session.final_standings || [];
  return rows.map((row, index) => `
    <div class="standing-row">
      <strong>${index + 1}. ${escapeHtml(row.display_name)}</strong>
      <span>Score ${row.final_score} (${row.penalty} malus)</span>
    </div>
  `).join("");
}


function leaderboard(session) {
  const rows = session.leaderboard || [];
  return `
    <div class="leaderboard">
      <span class="eyebrow">Classement</span>
      ${rows.length ? rows.map((row, index) => `
        <div class="leaderboard-row">
          <strong>${index + 1}. ${escapeHtml(row.display_name)}${botBadge(row.is_bot)}</strong>
          <span>${row.score} pts</span>
        </div>
      `).join("") : `<p class="empty-state">Aucun score.</p>`}
    </div>
  `;
}


function modeLabel(mode) {
  return mode === "tour_europe" ? "Tour d'Europe" : "Classique";
}


function contractPanel(session) {
  const contracts = session.contracts || [];
  const active = contracts.filter((contract) => contract.status === "active");
  const claimed = contracts.filter((contract) => contract.status === "claimed");
  return `
    <div class="contract-panel">
      <span class="eyebrow">Événement rare</span>
      ${active.length ? active.map((contract) => `
        <article class="contract-card">
          <strong>${escapeHtml(contract.title)}</strong>
          <p>${contract.description}</p>
          <div class="task-rewards">
            <span>${contract.target_city}, ${contract.target_country}</span>
            <span>+${contract.reward_coins} pièces</span>
            <span>+${contract.reward_victory_points} pts</span>
            <span>Expire manche ${contract.expires_round}</span>
          </div>
        </article>
      `).join("") : `<p class="empty-state">Aucun contrat public actif. Ils apparaissent rarement au début d'une manche.</p>`}
      ${claimed.length ? `<div class="mini-history">${claimed.map((contract) => `<span>${escapeHtml(contract.title)}: ${escapeHtml(contract.claimed_by_name || "reclame")}</span>`).join("")}</div>` : ""}
    </div>
  `;
}


function tourPanel(session) {
  if (session.game_mode !== "tour_europe") return "";
  const target = session.tour_country_target || 12;
  return `
    <div class="tour-panel">
      <span class="eyebrow">Tour d'Europe</span>
      ${session.players.map((player) => `
        <div class="tour-row ${player.user_id === session.current_turn_user_id ? "is-current-turn" : ""}">
          <strong>${escapeHtml(player.display_name)}</strong>
          <span>${player.visited_countries_count || 0}/${target} pays</span>
        </div>
      `).join("")}
    </div>
  `;
}


function interactionPanel(session, lockedTurns) {
  const canAct = session.is_my_turn && !lockedTurns;
  // Les interactions se font en se croisant : même ville ou même case.
  const others = session.players.filter((player) => player.user_id !== session.me?.user_id && sameSpot(session.me, player));
  if (!others.length) return `<div class="interaction-panel"><span class="eyebrow">Interactions</span><p class="empty-state">Croise un autre pilote (même ville ou même case) pour lui offrir des pièces, de l'essence ou le défier.</p></div>`;
  return `
    <div class="interaction-panel">
      <span class="eyebrow">Interactions</span>
      ${others.map((player) => `
        <article class="interaction-row">
          <strong>${escapeHtml(player.display_name)}</strong>
          <div>
            <button class="ghost-button" data-player-interaction="gift_coins" data-target-user-id="${player.user_id}" ${canAct ? "" : "disabled"} type="button">+10 pièces</button>
            <button class="ghost-button" data-player-interaction="gift_fuel" data-target-user-id="${player.user_id}" ${canAct ? "" : "disabled"} type="button">+5L</button>
            <button class="ghost-button" data-player-interaction="twingo_challenge" data-target-user-id="${player.user_id}" ${canAct ? "" : "disabled"} type="button">Défi</button>
          </div>
        </article>
      `).join("")}
    </div>
  `;
}


function inviteUrl(code) {
  if (typeof window === "undefined") {
    return code;
  }
  const url = new URL(window.location.href);
  url.searchParams.set("join", code);
  return url.toString();
}


function sessionRow(session) {
  const isMember = Boolean(session.is_member);
  const visibility = session.visibility === "public" ? "Publique" : "Privée";
  const actionAttr = isMember ? `data-open-session="${session.code}"` : `data-public-session-join="${session.code}"`;
  const actionLabel = isMember ? (["active", "closing"].includes(session.status) ? "Reprendre" : session.status === "finished" ? "Voir le classement" : "Ouvrir") : "Rejoindre";
  const statusLabel = ({ lobby: "Au salon", active: "En cours · manche " + (session.round_number || 1), closing: "Dernière manche", finished: "Terminée" })[session.status] || session.status;
  const pilots = (session.players || []).length;
  return `
    <button class="session-row" ${actionAttr} type="button">
      <strong>${escapeHtml(session.name)}</strong>
      <span>${statusLabel} · ${modeLabel(session.game_mode)} · ${pilots} pilote${pilots > 1 ? "s" : ""} · ${visibility} · ${session.code}</span>
      <em class="session-row-action">${actionLabel}</em>
    </button>
  `;
}


export function SessionPanel(sessions, currentSession, spawns = [], cityMissionsCollapsed = false) {
  if (!currentSession) {
    const inviteCode = typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("join") || "").replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase()
      : "";
    return `
      <section class="session-panel lobby-home-panel">
        <div class="lobby-home-hero">
          <div>
            <span class="eyebrow">EuroTwingo</span>
            <h2>Salon de départ</h2>
            <p>Crée une partie, rejoins un code ou reprends une session en attente.</p>
          </div>
          <img src="/assets/cars/twingo-1.webp" alt="" />
        </div>
        <div class="lobby-home-actions">
          <form class="session-form lobby-card-form" data-session-create>
            <span class="eyebrow">Nouvelle partie</span>
            <input name="name" type="text" placeholder="Nom de partie" />
            <select name="visibility" aria-label="Visibilite de la partie">
              <option value="public">Publique</option>
              <option value="private" selected>Privée</option>
            </select>
            <select name="game_mode" aria-label="Mode de jeu">
              <option value="classic" selected>Classique</option>
              <option value="tour_europe">Tour d'Europe</option>
            </select>
            <div class="bot-create-row">
              <select name="bots" aria-label="Adversaires IA">
                <option value="0" selected>Sans IA</option>
                <option value="1">Contre 1 IA</option>
                <option value="2">Contre 2 IA</option>
                <option value="3">Contre 3 IA</option>
              </select>
              <select name="bot_level" aria-label="Niveau des IA">${botLevelOptions()}</select>
            </div>
            <button class="primary-button" type="submit">Créer</button>
          </form>
          <form class="session-form lobby-card-form" data-session-join>
            <span class="eyebrow">Invitation</span>
            <input name="code" type="text" maxlength="6" placeholder="Code de partie" value="${inviteCode}" />
            <button class="ghost-button" type="submit">Rejoindre</button>
          </form>
        </div>
        <div class="panel-heading compact">
          <div>
            <span class="eyebrow">Sessions</span>
            <h2>Parties disponibles</h2>
          </div>
        </div>
        <div class="session-list">
          ${sessions.length ? sessions.map(sessionRow).join("") : `<p class="empty-state">Crée une partie ou entre un code.</p>`}
        </div>
      </section>
    `;
  }

  if (currentSession.status === "finished") {
    return `
      <section class="session-panel victory-panel">
        <div class="panel-heading">
          <div>
            <span class="eyebrow">Partie terminée</span>
            <h2>${escapeHtml(currentSession.name)}</h2>
          </div>
          <button class="icon-button" title="Quitter la partie" aria-label="Quitter la partie" data-action="leave-session" type="button">X</button>
        </div>
        <div class="victory-screen">
          ${careerResult(currentSession)}
          <img class="victory-podium" src="/assets/art/podium.webp" alt="" /><strong>Classement</strong>
          <p>La course est terminée. Les malus ont été déduits, voici le classement final.</p>
          <div class="standings">${standings(currentSession)}</div>
        </div>
      </section>
    `;
  }

  if (currentSession.status === "lobby") {
    const isHost = currentSession.created_by_user_id === currentSession.me?.user_id;
    return `
      <section class="session-panel lobby-panel">
        <div class="lobby-room-hero">
          <div>
            <span class="eyebrow">Salon ${currentSession.code}</span>
            <h2>${escapeHtml(currentSession.name)}</h2>
            <p>${currentSession.players.length}/${currentSession.max_players} pilotes prêts à partir. Mode ${modeLabel(currentSession.game_mode)}.</p>
          </div>
          <button class="icon-button" title="Quitter la partie" aria-label="Quitter la partie" data-action="leave-session" type="button">X</button>
        </div>
        <div class="lobby-room-grid">
          <div class="lobby-invite-card">
            <span class="eyebrow">Invitation</span>
            <strong>${currentSession.code}</strong>
            <input type="text" readonly value="${inviteUrl(currentSession.code)}" />
          </div>
          <form class="lobby-spawn-card" data-spawn-form>
            <span class="eyebrow">Capitale de départ</span>
            <select name="node_id">${spawnOptions(spawns, currentSession.me?.spawn_node_id)}</select>
            <button class="ghost-button" type="submit">Choisir</button>
          </form>
        </div>
        <div class="lobby-road-preview">
          <img src="/assets/cars/twingo-1.webp" alt="" />
        </div>
        <div class="lobby-player-grid">
          ${currentSession.players.map((player) => playerMarkup(player, currentSession.me?.user_id, isHost)).join("")}
        </div>
        ${isHost && currentSession.players.length < currentSession.max_players ? `
          <form class="lobby-bot-card" data-add-bot-form>
            <span class="eyebrow">Pas assez de copains ?</span>
            <select name="level" aria-label="Niveau du pilote IA">${botLevelOptions()}</select>
            <button class="ghost-button" type="submit">Ajouter un pilote IA</button>
          </form>
        ` : ""}
        <div class="lobby-launch-row">
          <button class="primary-button" data-action="start-session" ${isHost ? "" : "disabled"} type="button">${isHost ? "Lancer la partie" : "En attente de l'hôte"}</button>
        </div>
      </section>
    `;
  }

  const currentCity = currentSession.current_city_state;
  const tasks = currentCity?.tasks || [];
  const hasActiveMission = Boolean(currentSession.missions?.active?.length);
  const lockedTurns = currentSession.me?.mission_locked_turns || 0;
  return `
    <section class="session-panel">
      <div class="panel-heading">
        <div>
          <span class="eyebrow">Code ${currentSession.code}</span>
          <h2>${escapeHtml(currentSession.name)}</h2>
        </div>
        <div class="session-heading-actions">
          <button class="ghost-button" data-action="back-to-lobby" type="button" title="Voir le salon, le garage et les succès sans quitter la partie">Salon</button>
          <button class="ghost-button danger" data-action="leave-session" type="button" title="Abandonner définitivement cette partie">Quitter</button>
        </div>
      </div>
      <div class="turn-box ${currentSession.is_my_turn ? "is-active" : ""}">
        <span>Tour ${currentSession.turn_number} - Manche ${currentSession.round_number}</span>
        <strong>${currentSession.is_my_turn && lockedTurns ? `Mission en cours : ${lockedTurns} tour(s) restant(s)` : `${escapeHtml(currentSession.current_player?.display_name || "En attente")} ${currentSession.status === "closing" ? "- dernière manche" : ""}`}</strong>
        ${currentSession.me?.dice_remaining ? `<em>Dé ${currentSession.me.turn_roll} : ${currentSession.me.dice_remaining} case(s) restante(s)</em>` : ""}
      </div>
      <div class="player-strip">
        ${currentSession.players.map((player) => playerMarkup(player, currentSession.me?.user_id, false, currentSession.current_turn_user_id)).join("")}
      </div>
      ${leaderboard(currentSession)}
      ${tourPanel(currentSession)}
      ${contractPanel(currentSession)}
      ${interactionPanel(currentSession, lockedTurns)}
      <div class="city-feature">
        <span class="eyebrow">Ville actuelle</span>
        <strong>${({ tasks: "Missions", station: "Station-service", garage: "Garage", card: "Bonus / Malus", peage: "Péage", weather: "Météo", event: "Événement", bonus: "Bonus" })[currentCity?.feature_type] || "Missions"}</strong>
      </div>
      <div class="task-list-heading">
        <strong>Missions de la ville</strong>
        ${tasks.length ? `<button class="mini-button" data-action="toggle-city-missions" type="button">${cityMissionsCollapsed ? "Afficher" : "Réduire"}</button>` : ""}
      </div>
      <div class="task-list ${cityMissionsCollapsed ? "is-collapsed" : ""}">
        ${cityMissionsCollapsed && tasks.length
          ? `<p class="node-tasks-summary">${tasks.length} mission${tasks.length > 1 ? "s" : ""} masquee${tasks.length > 1 ? "s" : ""}.</p>`
          : tasks.length ? tasks.map((task) => taskMarkup(task, currentSession.is_my_turn && !lockedTurns, hasActiveMission, currentSession.me?.user_id)).join("") : `<p class="empty-state">Aucune mission ici.</p>`}
      </div>
      <button class="primary-button" data-action="end-turn" ${currentSession.is_my_turn ? "" : "disabled"} type="button">Fin du tour</button>
    </section>
  `;
}
