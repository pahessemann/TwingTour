import { AuthPanel } from "../components/AuthPanel.js";
import { CardDeck } from "../components/CardDeck.js";
import { CareerPanel } from "../components/CareerPanel.js";
import { CardPopup, CarpoolerPopup, EventPopup, StartingTrajetChoice } from "../components/CardPopup.js";
import { GaragePanel } from "../components/GaragePanel.js";
import { HUD } from "../components/HUD.js";
import { BoardBackdrop, MAX_ZOOM, MIN_ZOOM, MapView, boardStaticLayer, computeMapView, mapFocus, zoomBandFor } from "../components/MapView.js";
import { ProgressPanel } from "../components/ProgressPanel.js";
import { SessionPanel } from "../components/SessionPanel.js";
import { ToastStack, TurnNotice } from "../components/Toasts.js";
import { api, getToken, setToken } from "../services/api.js";
import { escapeHtml } from "../services/html.js";
import { pushToast, setState, state, subscribe } from "../services/state.js";


const app = document.querySelector("#app");
let turnNoticeTimer = null;
let realtimeTimer = null;
let realtimeBusy = false;

const PRESERVED_SCROLL_SELECTORS = [
  ".side-stack",
  ".node-panel",
  ".direction-list",
  ".map-leaderboard-list",
  ".session-panel",
  ".deck-panel",
  ".modal-backdrop",
  ".start-choice-row",
  ".session-list",
  ".inventory-window",
  ".cards-grid",
  ".skins-list",
  ".compact-cards",
  ".lobby-content",
];


function captureScrollPositions() {
  return PRESERVED_SCROLL_SELECTORS.flatMap((selector) => (
    [...app.querySelectorAll(selector)].map((element, index) => ({
      selector,
      index,
      top: element.scrollTop,
      left: element.scrollLeft,
    }))
  ));
}


function restoreScrollPositions(positions) {
  for (const position of positions) {
    const element = app.querySelectorAll(position.selector)[position.index];
    if (!element) {
      continue;
    }
    element.scrollTop = position.top;
    element.scrollLeft = position.left;
  }
}


let lastRenderedHtml = "";

// Remet en place les couches fixes du plateau conservées (fond et cases de route),
// ou les construit la première fois.
function mountBoardStatic(kept) {
  if (!state.map) return;
  for (const slot of app.querySelectorAll(".board-static-slot")) {
    const part = slot.dataset.staticPart || "terrain";
    const previous = kept.find((layer) => layer.dataset.staticPart === part && layer.dataset.staticKey === slot.dataset.staticKey);
    let layer = previous;
    if (!layer) {
      layer = document.createElementNS("http://www.w3.org/2000/svg", "g");
      layer.setAttribute("class", "board-static");
      layer.dataset.staticKey = slot.dataset.staticKey;
      layer.dataset.staticPart = part;
      layer.innerHTML = boardStaticLayer(state.map, part);
    }
    slot.appendChild(layer);
  }
}
let lastRenderedDrawer = null;

// Valeurs saisies par le joueur (nom de partie, code…) à conserver d'un rendu à l'autre.
function captureFormState() {
  const fields = [...app.querySelectorAll("input[name], select[name], textarea[name]")]
    .filter((field) => field.type !== "hidden" && field.type !== "password")
    .map((field) => ({ key: (field.form?.className || "") + "|" + field.name, value: field.value }));
  const active = document.activeElement;
  const focus = active && active.name && app.contains(active)
    ? { key: (active.form?.className || "") + "|" + active.name, start: active.selectionStart, end: active.selectionEnd }
    : null;
  return { fields, focus };
}

function restoreFormState(snapshot) {
  for (const field of app.querySelectorAll("input[name], select[name], textarea[name]")) {
    const key = (field.form?.className || "") + "|" + field.name;
    const saved = snapshot.fields.find((item) => item.key === key);
    if (saved && field.type !== "password" && field.value !== saved.value && field.defaultValue === "") field.value = saved.value;
    if (snapshot.focus && snapshot.focus.key === key) {
      field.focus();
      if (snapshot.focus.start !== null && typeof field.setSelectionRange === "function") {
        try { field.setSelectionRange(snapshot.focus.start, snapshot.focus.end); } catch (error) { /* champ sans sélection */ }
      }
    }
  }
}

function renderApp(html) {
  // Le rafraîchissement régulier redonne souvent exactement la même page : on ne touche à rien.
  if (html === lastRenderedHtml) return;
  lastRenderedHtml = html;
  let scrollPositions = captureScrollPositions();
  if (state.drawer !== lastRenderedDrawer) {
    // Nouveau tiroir ou nouvel onglet : on repart du haut.
    scrollPositions = scrollPositions.filter((position) => position.selector !== ".side-stack");
    lastRenderedDrawer = state.drawer;
  }
  const formState = captureFormState();
  const previousTokens = readTokenPositions();
  const keptStatic = [...app.querySelectorAll(".board-static-slot > .board-static")];
  app.innerHTML = html;
  mountBoardStatic(keptStatic);
  restoreFormState(formState);
  restoreScrollPositions(scrollPositions);
  window.requestAnimationFrame(() => {
    restoreScrollPositions(scrollPositions);
    syncLayoutMetrics();
    animateTokens(previousTokens);
  });
}


// Les panneaux flottants se calent sur la hauteur réelle du HUD et du dé,
// qui varie selon la largeur d'écran et le contenu du tour.
function syncLayoutMetrics() {
  const hud = app.querySelector(".hud");
  const dice = app.querySelector(".board-layout .dice-panel");
  const root = document.documentElement.style;
  if (hud) root.setProperty("--hud-bottom", Math.round(hud.getBoundingClientRect().bottom + 8) + "px");
  if (dice) root.setProperty("--dice-height", Math.round(window.innerHeight - dice.getBoundingClientRect().top + 8) + "px");
}

window.addEventListener("resize", () => window.requestAnimationFrame(syncLayoutMetrics));


function showTurnNotice(previous, next) {
  if (turnNoticeTimer) {
    window.clearTimeout(turnNoticeTimer);
  }
  setState({ turnNotice: { previous, next } });
  turnNoticeTimer = window.setTimeout(() => {
    setState({ turnNotice: null });
    turnNoticeTimer = null;
  }, 3000);
}


function isTurnNoticeStatus(session) {
  return session && ["active", "closing"].includes(session.status);
}


function playerName(session, userId) {
  const player = session?.players?.find((item) => String(item.user_id) === String(userId));
  return player?.display_name || player?.email || "Joueur";
}


function firstMemberSession(sessions) {
  // Le joueur a demandé à voir le salon : on ne le renvoie pas d'office sur sa partie.
  if (state.browsingLobby) return null;
  return sessions.find((session) => session.is_member) || null;
}


function activeProgression() {
  const player = state.currentSession?.me;
  if (!player) {
    return state.progression;
  }
  return {
    ...state.progression,
    current_node_id: player.current_node_id,
    visited_nodes: player.visited_nodes,
    fuel: player.fuel,
    fuel_capacity: player.fuel_capacity || 35,
    fuel_reserve: player.fuel_reserve || null,
    coins: player.coins,
    durability: player.durability,
    mission_locked_turns: player.mission_locked_turns,
    board_position: player.board_position,
    dice_remaining: player.dice_remaining,
    turn_roll: player.turn_roll,
    repairs_needed: player.repairs_needed,
    distance_km: player.distance_km,
    completed_trajets: player.completed_trajets,
    xp: player.xp,
  };
}


function render() {
  if (gesture.active) {
    // On ne reconstruit pas la carte au milieu d'un geste ; le rendu suivra la fin du geste.
    gesture.pendingRender = true;
    return;
  }
  if (!state.user) {
    renderApp(AuthPanel(state.authMode, state.map) + ToastStack(state.toasts) + TurnNotice(state.turnNotice));
    return;
  }
  const playProgression = activeProgression();
  if (!state.currentSession) {
    renderApp(`
      ${LobbyShell(state)}
      ${ToastStack(state.toasts)}
      ${TurnNotice(state.turnNotice)}
      ${CardPopup(state.drawPopup)}
      ${CarpoolerPopup(state.carpoolerPopup, state.map)}
      ${EventPopup(state.eventPopup)}
      ${StartingTrajetChoice(state.currentSession, state.startingChoiceSelection)}
    `);
    return;
  }
  const isPlaying = state.currentSession.status === "active" || state.currentSession.status === "closing";
  const isLobby = state.currentSession.status === "lobby";
  const canPlayTurn = state.currentSession.is_my_turn && !state.currentSession.me?.mission_locked_turns;
  if (isLobby) {
    renderApp(`
      ${LobbyShell(state)}
      ${ToastStack(state.toasts)}
      ${TurnNotice(state.turnNotice)}
      ${CardPopup(state.drawPopup)}
      ${CarpoolerPopup(state.carpoolerPopup, state.map)}
      ${EventPopup(state.eventPopup)}
      ${StartingTrajetChoice(state.currentSession, state.startingChoiceSelection)}
    `);
    return;
  }
  const activeTrajets = (state.inventory || []).filter((card) => card.type === "trajet" && card.status === "active" && (!card.session_id || card.session_id === state.currentSession.id)).length;
  const drawer = isPlaying ? state.drawer : null;
  renderApp(`
    ${isPlaying ? HUD(state.user, playProgression, state.currentSession, drawer, activeTrajets) : ""}
    <main class="game-layout ${isPlaying ? "board-layout" : "session-only"} ${isPlaying && state.panelsHidden ? "panels-hidden" : ""}">
      ${isPlaying ? MapView(state.map, playProgression, state.skins, state.selectedNodeId, state.mapZoom, state.currentSession.city_states, canPlayTurn, state.mapPanX, state.mapPanY, state.currentSession, state.cityMissionsCollapsed, state.inventory, state.panelsHidden) : SessionPanel(state.sessions, state.currentSession, state.spawns)}
      ${isPlaying ? `
        <aside class="side-stack side-drawer ${drawer ? "is-open" : ""}" aria-hidden="${drawer ? "false" : "true"}">
          <button class="drawer-close" data-drawer="close" type="button" aria-label="Fermer">&times;</button>
          ${drawer === "partie" ? SessionPanel(state.sessions, state.currentSession, state.spawns, state.cityMissionsCollapsed) : ""}
          ${drawer === "inventaire" ? CardDeck(state.inventory, state.currentSession, state.inventoryTab, state.map) : ""}
        </aside>
      ` : ""}
    </main>
    ${ToastStack(state.toasts)}
    ${TurnNotice(state.turnNotice)}
    ${CardPopup(state.drawPopup)}
    ${CarpoolerPopup(state.carpoolerPopup, state.map)}
    ${EventPopup(state.eventPopup)}
    ${StartingTrajetChoice(state.currentSession, state.startingChoiceSelection)}
  `);
}


subscribe(render);


function confirmLeave() {
  const status = state.currentSession?.status;
  if (!["active", "closing"].includes(status)) return true;
  return window.confirm("Quitter la partie en cours ? Ta place sera libérée et tu ne pourras pas revenir.");
}


function LobbyShell(appState) {
  const safeTab = ["lobby", "career", "skins", "success"].includes(appState.lobbyTab) ? appState.lobbyTab : "lobby";
  const equipped = (appState.skins || []).find((skin) => skin.equipped);
  return `
    <main class="lobby-shell lobby-${safeTab}">
      <div class="board-backdrop">${BoardBackdrop(appState.map)}</div>
      <header class="lobby-top">
        <div class="brand-badge"><img src="/assets/cars/twingo-1.webp" alt="" /><span>Euro<b>Twingo</b></span></div>
        <nav class="lobby-tabs" aria-label="Navigation du salon">
          <button class="hud-button ${safeTab === "lobby" ? "is-active" : ""}" data-lobby-tab="lobby" type="button">Salon</button>
          <button class="hud-button ${safeTab === "career" ? "is-active" : ""}" data-lobby-tab="career" type="button">Carrière</button>
          <button class="hud-button ${safeTab === "skins" ? "is-active" : ""}" data-lobby-tab="skins" type="button">Garage</button>
          <button class="hud-button ${safeTab === "success" ? "is-active" : ""}" data-lobby-tab="success" type="button">Succès</button>
        </nav>
        <div class="lobby-user">
          <img src="${equipped?.asset || "/assets/cars/twingo-1.webp"}" alt="" />
          <strong>${escapeHtml(appState.user?.display_name || "")}</strong>
          <button class="icon-button" title="Se déconnecter" aria-label="Se déconnecter" data-action="close-session-or-logout" type="button">&times;</button>
        </div>
      </header>
      <section class="lobby-content">
        ${safeTab === "lobby" ? SessionPanel(appState.sessions, appState.currentSession, appState.spawns) : ""}
        ${safeTab === "career" ? CareerPanel(appState.career, appState.map, appState.careerSelected, appState.careerBriefing) : ""}
        ${safeTab === "skins" ? GaragePanel(appState.skins, appState.lootboxes, appState.skinTab) : ""}
        ${safeTab === "success" ? ProgressPanel(appState.progression, appState.history, appState.catalog?.achievements || [], appState.skins) : ""}
      </section>
    </main>
  `;
}


async function loadCareer() {
  try {
    setState({ career: await api.career() });
  } catch (error) {
    pushToast({ title: "Carrière", body: error.message, severity: "warning" });
  }
}


async function bootstrap() {
  setState({ loading: true });
  try {
    const [map, catalog, spawnsPayload] = await Promise.all([api.map(), api.catalog(), api.spawns()]);
    setState({ map, catalog, spawns: spawnsPayload.spawns });
    if (getToken()) {
      const me = await api.me();
      const [historyPayload, sessionsPayload] = await Promise.all([api.history(), api.sessions()]);
      const currentSession = firstMemberSession(sessionsPayload.sessions);
      setState({
        user: me.user,
        progression: me.progression,
        inventory: me.inventory,
        skins: me.skins,
        lootboxes: me.lootboxes || 0,
        history: historyPayload.history,
        sessions: sessionsPayload.sessions,
        currentSession,
        selectedNodeId: currentSession?.me?.current_node_id || me.progression.current_node_id,
      });
      startRealtime();
    }
  } catch (error) {
    setToken(null);
    stopRealtime();
    pushToast({ title: "Session", body: error.message, severity: "warning" });
  } finally {
    setState({ loading: false });
  }
}


function startRealtime() {
  if (realtimeTimer) {
    return;
  }
  realtimeTimer = window.setInterval(async () => {
    if (!getToken() || realtimeBusy || state.loading) {
      return;
    }
    realtimeBusy = true;
    try {
      await refreshGame({ showTurnNotice: true, light: true });
    } catch (error) {
      // Le polling reste silencieux pour eviter de polluer l'interface en cas de micro-coupure.
    } finally {
      realtimeBusy = false;
    }
  }, 2400);
}


function stopRealtime() {
  if (!realtimeTimer) {
    return;
  }
  window.clearInterval(realtimeTimer);
  realtimeTimer = null;
  realtimeBusy = false;
}


async function refreshGame(options = {}) {
  const previousSession = state.currentSession;
  // Rafraîchissement automatique : l'historique et les capitales de départ ne changent pas
  // d'une seconde à l'autre, on ne les redemande que lors d'un rafraîchissement complet.
  const [me, historyPayload, sessionsPayload, spawnsPayload] = await Promise.all([
    api.me(),
    options.light && state.history ? { history: state.history } : api.history(),
    api.sessions(),
    options.light && state.spawns?.length ? { spawns: state.spawns } : api.spawns(),
  ]);
  const currentSession = previousSession
    ? sessionsPayload.sessions.find((session) => session.code === previousSession.code) || null
    : firstMemberSession(sessionsPayload.sessions);
  setState({
    user: me.user,
    progression: me.progression,
    inventory: me.inventory,
    skins: me.skins,
    lootboxes: me.lootboxes || 0,
    history: historyPayload.history,
    sessions: sessionsPayload.sessions,
    spawns: spawnsPayload.spawns,
    currentSession,
    selectedNodeId: (currentSession && state.selectedNodeId) || currentSession?.me?.current_node_id || me.progression.current_node_id,
  });
  if (
    options.showTurnNotice
    && previousSession
    && currentSession
    && previousSession.code === currentSession.code
    && isTurnNoticeStatus(previousSession)
    && isTurnNoticeStatus(currentSession)
    && previousSession.current_turn_user_id
    && currentSession.current_turn_user_id
    && String(previousSession.current_turn_user_id) !== String(currentSession.current_turn_user_id)
  ) {
    showTurnNotice(playerName(previousSession, previousSession.current_turn_user_id), playerName(currentSession, currentSession.current_turn_user_id));
  }
}


async function handleAuth(form) {
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  const action = form.dataset.authForm === "register" ? api.register : api.login;
  const result = await action(payload);
  setToken(result.token);
  const [map, historyPayload, sessionsPayload, spawnsPayload, me] = await Promise.all([api.map(), api.history(), api.sessions(), api.spawns(), api.me()]);
  const currentSession = firstMemberSession(sessionsPayload.sessions);
  setState({
    map,
    user: me.user,
    progression: me.progression,
    selectedNodeId: currentSession?.me?.current_node_id || me.progression.current_node_id,
    inventory: me.inventory,
    skins: me.skins,
    lootboxes: me.lootboxes || 0,
    sessions: sessionsPayload.sessions,
    spawns: spawnsPayload.spawns,
    currentSession,
    history: historyPayload.history,
  });
  startRealtime();
  pushToast({ title: "Garage ouvert", body: `Bienvenue ${result.user.display_name}.`, severity: "success" });
}


async function safeAction(task) {
  setState({ loading: true });
  try {
    await task();
  } catch (error) {
    const missing = error.details?.missing_city_ids;
    const suffix = missing ? ` Cases manquantes: ${missing.join(", ")}.` : "";
    pushToast({ title: "Action refusée", body: `${error.message}${suffix}`, severity: "warning" });
  } finally {
    setState({ loading: false });
  }
}


app.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-auth-form]");
  if (form) {
    event.preventDefault();
    safeAction(() => handleAuth(form));
    return;
  }
  const createSession = event.target.closest("[data-session-create]");
  if (createSession) {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(createSession).entries());
    safeAction(async () => {
      let session = await api.createSession(payload);
      for (let index = 0; index < Number(payload.bots || 0); index += 1) {
        session = await api.addBot(session.code, payload.bot_level || "normal");
      }
      const sessionsPayload = await api.sessions();
      setState({ currentSession: session, sessions: sessionsPayload.sessions, selectedNodeId: session.me.current_node_id, lobbyTab: "lobby" });
      pushToast({ title: "Partie créée", body: `Code ${session.code}`, severity: "success" });
    });
    return;
  }
  const addBotForm = event.target.closest("[data-add-bot-form]");
  if (addBotForm && state.currentSession) {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(addBotForm).entries());
    safeAction(async () => {
      const session = await api.addBot(state.currentSession.code, payload.level);
      setState({ currentSession: session });
    });
    return;
  }
  const joinSession = event.target.closest("[data-session-join]");
  if (joinSession) {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(joinSession).entries());
    safeAction(async () => {
      const session = await api.joinSession(payload.code);
      const sessionsPayload = await api.sessions();
      setState({ currentSession: session, sessions: sessionsPayload.sessions, selectedNodeId: session.me.current_node_id, lobbyTab: "lobby" });
      pushToast({ title: "Partie rejointe", body: `Code ${session.code}`, severity: "success" });
    });
    return;
  }
  const spawnForm = event.target.closest("[data-spawn-form]");
  if (spawnForm) {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(spawnForm).entries());
    safeAction(async () => {
      const session = await api.selectSpawn(state.currentSession.code, payload.node_id);
      setState({ currentSession: session, selectedNodeId: session.me.current_node_id });
      pushToast({ title: "Capitale choisie", body: payload.node_id, severity: "success" });
    });
  }
});


app.addEventListener("click", (event) => {
  const authMode = event.target.closest("[data-auth-mode]");
  if (authMode) {
    setState({ authMode: authMode.dataset.authMode });
    return;
  }

  const drawerButton = event.target.closest("[data-drawer]");
  if (drawerButton) {
    const target = drawerButton.dataset.drawer;
    setState({ drawer: target === "close" || state.drawer === target ? null : target });
    return;
  }
  const node = event.target.closest("[data-node-id]");
  if (node && !node.dataset.moveTo) {
    setState({ selectedNodeId: node.dataset.nodeId, cityMissionsCollapsed: false });
    return;
  }

  const removeBot = event.target.closest("[data-remove-bot]");
  if (removeBot && state.currentSession) {
    safeAction(async () => {
      const session = await api.removeBot(state.currentSession.code, removeBot.dataset.removeBot);
      setState({ currentSession: session });
    });
    return;
  }

  const action = event.target.closest("[data-action]")?.dataset.action;
  const lobbyTab = event.target.closest("[data-lobby-tab]");
  if (lobbyTab) {
    setState({ lobbyTab: lobbyTab.dataset.lobbyTab });
    if (lobbyTab.dataset.lobbyTab === "career") loadCareer();
    return;
  }
  const skinTab = event.target.closest("[data-skin-tab]");
  if (skinTab) {
    setState({ skinTab: skinTab.dataset.skinTab });
    return;
  }
  if (action === "close-session-or-logout") {
    if (state.currentSession) {
      if (!confirmLeave()) return;
      safeAction(async () => {
        await api.leaveSession(state.currentSession.code);
        const sessionsPayload = await api.sessions();
        setState({ currentSession: null, sessions: sessionsPayload.sessions, lobbyTab: "lobby" });
      });
      return;
    }
    stopRealtime();
    setToken(null);
    setState({ user: null, progression: null, inventory: [], skins: [], lootboxes: 0, history: [], sessions: [], currentSession: null, lobbyTab: "lobby", skinTab: "owned" });
    return;
  }
  if (action === "back-to-lobby") {
    setState({ currentSession: null, browsingLobby: true, drawer: null, lobbyTab: "lobby" });
    return;
  }
  if (action === "leave-session") {
    if (!confirmLeave()) return;
    safeAction(async () => {
      const fromCareer = Boolean(state.currentSession.career);
      await api.leaveSession(state.currentSession.code);
      const sessionsPayload = await api.sessions();
      setState({ currentSession: null, sessions: sessionsPayload.sessions, lobbyTab: fromCareer ? "career" : "lobby" });
      if (fromCareer) loadCareer();
    });
    return;
  }
  if (action === "start-session") {
    safeAction(async () => {
      const session = await api.startSession(state.currentSession.code);
      const me = await api.me();
      setState({
        currentSession: session,
        inventory: me.inventory,
        selectedNodeId: session.me.current_node_id,
        inventoryTab: "trajets",
        drawPopup: null,
        startingChoiceSelection: [],
      });
      pushToast({ title: "Partie lancée", body: "Choisis 3 trajets de départ parmi les 5 cartes.", severity: "success" });
    });
    return;
  }
  if (action === "close-card-popup") {
    setState({ drawPopup: null });
    return;
  }
  if (action === "open-arcade") {
    const eventId = event.target.closest("[data-arcade-event]")?.dataset.arcadeEvent || "arcade-s1";
    const arcade = (state.career?.arcade || []).find((item) => item.id === eventId);
    if (!arcade || !arcade.unlocked) return;
    const equipped = (state.skins || []).find((skin) => skin.equipped);
    import("../components/ArcadeGame.js").then(({ openArcade }) => openArcade({
      map: state.map,
      regionNodes: arcade.region_nodes,
      skin: equipped,
      playerName: state.user?.display_name || "Toi",
      rivals: arcade.rivals.map((rival) => rival.name),
      rivalStarts: arcade.rivals.map((rival) => rival.spawn),
      start: arcade.start,
      eventId: arcade.id,
      modifiers: arcade.modifiers,
      rule: arcade.rule,
      // Fin de course : étoiles et argent de carrière enregistrés côté serveur.
      onFinish: (result) => api.careerArcade(result).then((reward) => { loadCareer(); return reward; }),
    })).catch((error) => pushToast({ title: "Conduite arcade", body: error.message, severity: "warning" }));
    return;
  }
  if (action === "close-career-briefing") {
    setState({ careerBriefing: null });
    return;
  }
  if (action === "close-event-popup") {
    setState({ eventPopup: null });
    return;
  }
  if (action === "dismiss-carpooler") {
    setState({ carpoolerPopup: null });
    return;
  }
  if (action === "toggle-city-missions") {
    setState({ cityMissionsCollapsed: !state.cityMissionsCollapsed });
    return;
  }
  if (action === "end-turn") {
    safeAction(async () => {
      const previousPlayer = state.currentSession.current_player?.display_name || state.user?.display_name || "Joueur";
      const session = await api.endTurn(state.currentSession.code);
      setState({ currentSession: session });
      showTurnNotice(previousPlayer, session.current_player?.display_name || "joueur suivant");
    });
    return;
  }
  if (action === "roll-die") {
    safeAction(async () => {
      const result = await api.rollDie(state.currentSession.code);
      setState({ currentSession: result.session });
      pushToast({ title: "Dé lancé", body: `${result.roll} case${result.roll > 1 ? "s" : ""} à parcourir.`, severity: "success" });
    });
    return;
  }
  if (action === "draw-cards") {
    safeAction(async () => {
      const result = await api.drawCards(1, state.currentSession?.code || null);
      setState({
        inventory: result.inventory,
        currentSession: result.session || state.currentSession,
        drawPopup: result.drawn[0] || null,
      });
    });
    return;
  }
  const inventoryTab = event.target.closest("[data-inventory-tab]");
  if (inventoryTab) {
    setState({ inventoryTab: inventoryTab.dataset.inventoryTab });
    return;
  }
  if (action === "draw-trajets") {
    safeAction(async () => {
      const result = await api.drawTrajets(state.currentSession.code);
      setState({
        inventory: result.inventory,
        currentSession: result.session,
        inventoryTab: "trajets",
        drawPopup: result.drawn[0] || null,
      });
      pushToast({ title: "Trajets piochés", body: "1 long et 2 courts maximum.", severity: "success" });
    });
    return;
  }
  const startChoiceCard = event.target.closest("[data-start-choice-card]");
  if (startChoiceCard) {
    const inventoryId = Number(startChoiceCard.dataset.startChoiceCard);
    const selected = new Set(state.startingChoiceSelection.map(Number));
    if (selected.has(inventoryId)) {
      selected.delete(inventoryId);
    } else if (selected.size < 3) {
      selected.add(inventoryId);
    } else {
      pushToast({ title: "Sélection", body: "Tu ne peux choisir que 3 trajets.", severity: "warning" });
    }
    setState({ startingChoiceSelection: [...selected] });
    return;
  }
  if (action === "confirm-start-trajets") {
    safeAction(async () => {
      if (state.startingChoiceSelection.length !== 3) {
        pushToast({ title: "Sélection", body: "Choisis exactement 3 cartes.", severity: "warning" });
        return;
      }
      const result = await api.chooseStartingTrajets(state.currentSession.code, state.startingChoiceSelection);
      setState({
        currentSession: result.session,
        inventory: result.inventory,
        inventoryTab: "trajets",
        startingChoiceSelection: [],
      });
      pushToast({ title: "Trajets choisis", body: "Les 3 cartes sont dans ton inventaire.", severity: "success" });
    });
    return;
  }
  if (action === "zoom-in") {
    setState({ mapZoom: Math.min(MAX_ZOOM, state.mapZoom * 1.25) });
    return;
  }
  if (action === "zoom-out") {
    setState({ mapZoom: Math.max(MIN_ZOOM, state.mapZoom / 1.25) });
    return;
  }
  if (action === "zoom-reset") {
    setState({ mapZoom: 1.18, mapPanX: 0, mapPanY: 0 });
    return;
  }
  if (action === "toggle-panels") {
    setState({ panelsHidden: !state.panelsHidden });
    return;
  }
  if (action === "pan-west") {
    setState({ mapPanX: state.mapPanX - 180 });
    return;
  }
  if (action === "pan-east") {
    setState({ mapPanX: state.mapPanX + 180 });
    return;
  }
  if (action === "pan-north") {
    setState({ mapPanY: state.mapPanY - 140 });
    return;
  }
  if (action === "pan-south") {
    setState({ mapPanY: state.mapPanY + 140 });
    return;
  }

  const move = event.target.closest("[data-move-to]");
  if (move) {
    safeAction(async () => {
      const result = await api.move(move.dataset.moveTo, state.currentSession?.code || null, move.dataset.routeId || null);
      const nextSession = result.session || state.currentSession;
      setState({
        progression: result.progression,
        currentSession: nextSession,
        selectedNodeId: nextSession?.me?.current_node_id || result.progression.current_node_id,
        mapPanX: 0,
        mapPanY: 0,
        inventory: result.drawn?.length ? [...result.drawn, ...state.inventory] : state.inventory,
        drawPopup: result.drawn?.[0] || state.drawPopup,
        carpoolerPopup: result.carpooler || null,
      });
      if (result.move.messages.length) {
        pushToast({ title: "Case", body: result.move.messages.join(" "), severity: "info" });
      }
      const tow = result.tow || result.move?.tow;
      if (tow) {
        setState({ eventPopup: { kind: "tow", to: tow.to, cost: tow.cost, description: "Plus une goutte d'essence : la dépanneuse t'emmène à la station la plus proche et fait le plein." } });
      } else if (result.event && !["radar", "covoiture"].includes(result.event.slug)) {
        setState({ eventPopup: { kind: result.event.type === "bonus" ? "bonus" : result.event.type === "malus" ? "malus" : "event", name: result.event.name, description: result.event.description } });
      }
    });
    return;
  }

  const complete = event.target.closest("[data-complete-card]");
  if (complete) {
    safeAction(async () => {
      const inventoryId = Number(complete.dataset.completeCard);
      const result = state.currentSession
        ? await api.completeSessionCard(state.currentSession.code, inventoryId)
        : await api.completeCard(inventoryId);
      setState({ progression: result.progression, inventory: result.inventory, currentSession: result.session || state.currentSession });
      await refreshGame();
      const reward = result.victory_points ? " · +" + result.victory_points + " PV" + (result.coins ? ", +" + result.coins + " pièces" : "") : "";
      pushToast({ title: "Trajet terminé", body: result.completed + reward, severity: "success" });
    });
    return;
  }

  const apply = event.target.closest("[data-apply-card]");
  if (apply) {
    safeAction(async () => {
      const result = await api.applyCard(Number(apply.dataset.applyCard), state.currentSession?.code || null);
      setState({ progression: result.progression, inventory: result.inventory, currentSession: result.session || state.currentSession });
      pushToast({ title: "Carte jouée", body: result.applied, severity: "info" });
    });
    return;
  }

  const equip = event.target.closest("[data-equip-skin]");
  if (equip) {
    safeAction(async () => {
      const result = await api.equipSkin(equip.dataset.equipSkin);
      setState({ progression: result.progression, skins: result.skins, lootboxes: result.lootboxes ?? state.lootboxes });
      await refreshGame({ showTurnNotice: false });
      pushToast({ title: "Skin équipé", body: equip.dataset.equipSkin, severity: "success" });
    });
    return;
  }

  if (action === "open-lootbox") {
    safeAction(async () => {
      const result = await api.openLootbox();
      setState({ progression: result.progression, skins: result.skins, lootboxes: result.lootboxes, skinTab: "owned" });
      pushToast({ title: "Lootbox ouverte", body: `${result.skin.name} (${result.skin.rarity})`, severity: "success" });
    });
    return;
  }

  const fuse = event.target.closest("[data-fuse-skin]");
  if (fuse) {
    safeAction(async () => {
      const result = await api.fuseSkin(fuse.dataset.fuseSkin);
      setState({ progression: result.progression, skins: result.skins, lootboxes: result.lootboxes, skinTab: "owned" });
      pushToast({ title: "Fusion réussie", body: `${result.skin.name} obtenu.`, severity: "success" });
    });
    return;
  }

  const careerUpgrade = event.target.closest("[data-career-upgrade]");
  if (careerUpgrade) {
    safeAction(async () => {
      const career = await api.buyCareerUpgrade(careerUpgrade.dataset.careerUpgrade);
      setState({ career });
      pushToast({ title: "Garage", body: "Amélioration installée sur ta Twingo.", severity: "success" });
    });
    return;
  }
  const careerSelect = event.target.closest("[data-career-select]");
  if (careerSelect) {
    setState({ careerSelected: careerSelect.dataset.careerSelect });
    return;
  }
  const careerBriefing = event.target.closest("[data-career-briefing]");
  if (careerBriefing) {
    setState({ careerBriefing: careerBriefing.dataset.careerBriefing, careerSelected: careerBriefing.dataset.careerBriefing });
    return;
  }
  const careerStart = event.target.closest("[data-career-start]");
  if (careerStart) {
    safeAction(async () => {
      const session = await api.startCareerEvent(careerStart.dataset.careerStart);
      const me = await api.me();
      setState({
        currentSession: session,
        careerBriefing: null,
        inventory: me.inventory,
        browsingLobby: false,
        selectedNodeId: session.me.current_node_id,
        startingChoiceSelection: [],
        drawPopup: null,
        mapZoom: 1.6,
        mapPanX: 0,
        mapPanY: 0,
      });
      pushToast({ title: session.career?.title || "Carrière", body: session.career?.briefing || "", severity: "success" });
    });
    return;
  }

  const openSession = event.target.closest("[data-open-session]");
  if (openSession) {
    safeAction(async () => {
      const session = await api.getSession(openSession.dataset.openSession);
      setState({ currentSession: session, selectedNodeId: session.me.current_node_id, lobbyTab: "lobby", browsingLobby: false });
    });
    return;
  }

  const publicSession = event.target.closest("[data-public-session-join]");
  if (publicSession) {
    safeAction(async () => {
      const session = await api.joinSession(publicSession.dataset.publicSessionJoin);
      const sessionsPayload = await api.sessions();
      setState({ currentSession: session, sessions: sessionsPayload.sessions, selectedNodeId: session.me.current_node_id, lobbyTab: "lobby" });
      pushToast({ title: "Partie rejointe", body: `Code ${session.code}`, severity: "success" });
    });
    return;
  }

  const completeTask = event.target.closest("[data-complete-task]");
  if (completeTask) {
    safeAction(async () => {
      const result = await api.completeTask(state.currentSession.code, completeTask.dataset.completeTask);
      setState({ progression: result.progression, currentSession: result.session, inventoryTab: "missions" });
      pushToast({
        title: "Mission terminee",
        body: result.penalty ? `${result.task.title}. ${result.penalty}` : result.task.title,
        severity: result.penalty ? "warning" : "success",
      });
    });
    return;
  }

  const activateTask = event.target.closest("[data-activate-task]");
  if (activateTask) {
    safeAction(async () => {
      const result = await api.activateTask(state.currentSession.code, activateTask.dataset.activateTask);
      setState({ currentSession: result.session, inventoryTab: "missions" });
      pushToast({ title: "Mission activée", body: result.task.title, severity: "success" });
    });
    return;
  }

  const discard = event.target.closest("[data-discard-card]");
  if (discard) {
    safeAction(async () => {
      const result = await api.discardCard(Number(discard.dataset.discardCard), state.currentSession?.code || null);
      setState({ inventory: result.inventory, progression: result.progression || state.progression, currentSession: result.session || state.currentSession });
      pushToast({ title: "Trajet abandonné", body: `${result.discarded} pour ${result.cost} pièces.`, severity: "warning" });
    });
    return;
  }

  const acceptCarpooler = event.target.closest("[data-accept-carpooler]");
  if (acceptCarpooler) {
    safeAction(async () => {
      const session = await api.acceptCarpooler(state.currentSession.code, Number(acceptCarpooler.dataset.acceptCarpooler));
      setState({ currentSession: session, carpoolerPopup: null });
      pushToast({ title: "Passager à bord", body: "Dépose-le à destination pour un gros bonus de score.", severity: "success" });
    });
    return;
  }

  const playerInteraction = event.target.closest("[data-player-interaction]");
  if (playerInteraction) {
    safeAction(async () => {
      const result = await api.playerInteraction(
        state.currentSession.code,
        Number(playerInteraction.dataset.targetUserId),
        playerInteraction.dataset.playerInteraction,
      );
      setState({ currentSession: result.session });
      pushToast({ title: "Rencontre", body: result.summary, severity: "success" });
      window.requestAnimationFrame(() => {
        const mine = app.querySelector('.token[data-user-id="' + state.currentSession?.me?.user_id + '"]');
        const other = app.querySelector('.token[data-user-id="' + playerInteraction.dataset.targetUserId + '"]');
        if (mine && other) meet(mine, other, tokenData(other));
      });
    });
    return;
  }

  const service = event.target.closest("[data-use-service]");
  if (service) {
    safeAction(async () => {
      const result = await api.useService(state.currentSession.code, service.dataset.useService);
      setState({ currentSession: result.session });
      pushToast({ title: "Service", body: result.summary, severity: "success" });
    });
  }
});


// Navigation fluide sur la carte : glisser (souris ou doigt), molette centrée sur le
// curseur, pincement à deux doigts. Pendant le geste, la carte est déplacée par une
// transformation CSS (composée par la carte graphique, une fois par image) ; le cadrage
// réel (viewBox) et le rendu complet ne sont recalculés qu'à la fin du geste.

const PANEL_SELECTOR = ".node-panel, .dice-panel, .map-leaderboard, .map-toolbar, .side-drawer, .modal-backdrop";
const gesture = {
  pointers: new Map(), dragging: false, travel: 0, pinch: null, suppressClick: false,
  active: false, base: null, view: null, frame: 0, commitTimer: null, pendingRender: false,
};

function mapSvg() {
  return app.querySelector(".board-layout .map-stage svg.board-map");
}

function currentView() {
  return computeMapView(state.map, state.mapZoom, state.mapPanX, state.mapPanY, mapFocus(state.map, activeProgression()));
}

// Mesure le SVG tel qu'il est affiché (sans transformation) au début du geste.
function gestureBase() {
  const svg = mapSvg();
  if (!svg) return null;
  if (gesture.base && gesture.base.svg === svg) return gesture.base;
  svg.style.transform = "";
  const box = svg.viewBox.baseVal;
  const matrix = svg.getScreenCTM();
  const rect = svg.getBoundingClientRect();
  if (!matrix || !box || !box.width) return null;
  const k = matrix.a;
  gesture.base = {
    svg,
    x: box.x,
    y: box.y,
    width: box.width,
    k,
    offX: matrix.e - rect.left + box.x * k,
    offY: matrix.f - rect.top + box.y * k,
    left: rect.left,
    top: rect.top,
  };
  svg.style.transformOrigin = "0 0";
  svg.style.willChange = "transform";
  return gesture.base;
}

function paintLiveView() {
  gesture.frame = 0;
  const base = gestureBase();
  const view = gesture.view;
  if (!base || !view) return;
  const scale = base.width / view.width;
  const tx = base.offX * (1 - scale) + scale * base.k * (base.x - view.x);
  const ty = base.offY * (1 - scale) + scale * base.k * (base.y - view.y);
  base.svg.style.transform = "matrix(" + scale + ",0,0," + scale + "," + tx + "," + ty + ")";
}

function applyLiveView(zoom, panX, panY) {
  const view = computeMapView(state.map, zoom, panX, panY, mapFocus(state.map, activeProgression()));
  // Mise à jour silencieuse de l'état : aucun rendu pendant le geste.
  Object.assign(state, { mapZoom: zoom, mapPanX: view.panX, mapPanY: view.panY });
  gesture.active = true;
  gesture.view = view;
  if (!gesture.frame) gesture.frame = window.requestAnimationFrame(paintLiveView);
}

// Point de la carte (unités SVG) sous un point de l'écran, d'après le cadrage en cours.
function mapPointAt(clientX, clientY) {
  const base = gestureBase();
  if (!base) return null;
  const view = gesture.view || currentView();
  const scale = base.width / view.width;
  return {
    x: view.x + (clientX - base.left - base.offX) / (base.k * scale),
    y: view.y + (clientY - base.top - base.offY) / (base.k * scale),
  };
}

function commitGesture(delay = 160) {
  window.clearTimeout(gesture.commitTimer);
  gesture.commitTimer = window.setTimeout(() => {
    if (gesture.pointers.size) return;
    if (gesture.frame) {
      window.cancelAnimationFrame(gesture.frame);
      gesture.frame = 0;
    }
    const base = gesture.base;
    const view = gesture.view;
    if (base && view) {
      base.svg.setAttribute("viewBox", view.x + " " + view.y + " " + view.width + " " + view.height);
      base.svg.style.transform = "";
      base.svg.classList.remove("zoom-wide", "zoom-mid", "zoom-close");
      base.svg.classList.add(zoomBandFor(state.mapZoom));
    }
    gesture.active = false;
    gesture.base = null;
    gesture.view = null;
    gesture.pendingRender = false;
    setState({});
  }, delay);
}

function zoomAt(clientX, clientY, targetZoom) {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom));
  const point = mapPointAt(clientX, clientY);
  const focus = mapFocus(state.map, activeProgression());
  const next = computeMapView(state.map, zoom, state.mapPanX, state.mapPanY, focus);
  const base = gestureBase();
  if (point && base) {
    // Le point de la carte sous le curseur reste sous le curseur.
    const scale = base.width / next.width;
    const wantedX = point.x - (clientX - base.left - base.offX) / (base.k * scale);
    const wantedY = point.y - (clientY - base.top - base.offY) / (base.k * scale);
    applyLiveView(zoom, next.panX + (wantedX - next.x), next.panY + (wantedY - next.y));
  } else {
    applyLiveView(zoom, state.mapPanX, state.mapPanY);
  }
  commitGesture();
}

function isMapSurface(target) {
  return Boolean(target?.closest?.(".board-layout .map-stage")) && !target.closest(PANEL_SELECTOR);
}

app.addEventListener("wheel", (event) => {
  if (!isMapSurface(event.target)) return;
  event.preventDefault();
  const speed = event.deltaMode === 1 ? 0.05 : 0.0018;
  // Un cran de molette = au plus 25 % de zoom, même avec un pavé tactile très rapide.
  const factor = Math.max(0.8, Math.min(1.25, Math.exp(-event.deltaY * speed)));
  zoomAt(event.clientX, event.clientY, state.mapZoom * factor);
}, { passive: false });

app.addEventListener("pointerdown", (event) => {
  if (!isMapSurface(event.target) || (event.pointerType === "mouse" && event.button !== 0)) return;
  gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  window.clearTimeout(gesture.commitTimer);
  if (gesture.pointers.size === 1) {
    gesture.dragging = false;
    gesture.travel = 0;
  }
  if (gesture.pointers.size === 2) {
    const [a, b] = [...gesture.pointers.values()];
    gesture.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: state.mapZoom };
    gesture.dragging = true;
  }
});

window.addEventListener("pointermove", (event) => {
  const last = gesture.pointers.get(event.pointerId);
  if (!last) return;
  const dx = event.clientX - last.x;
  const dy = event.clientY - last.y;
  gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (gesture.pointers.size >= 2 && gesture.pinch) {
    const [a, b] = [...gesture.pointers.values()];
    const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, gesture.pinch.zoom * distance / gesture.pinch.distance);
    return;
  }
  gesture.travel += Math.abs(dx) + Math.abs(dy);
  if (!gesture.dragging && gesture.travel < 6) return;
  if (!gesture.dragging) {
    gesture.dragging = true;
    app.querySelector(".board-layout .map-stage")?.classList.add("is-dragging");
  }
  const base = gestureBase();
  if (!base) return;
  const view = gesture.view || currentView();
  const unitsPerPixel = 1 / (base.k * (base.width / view.width));
  applyLiveView(state.mapZoom, state.mapPanX - dx * unitsPerPixel, state.mapPanY - dy * unitsPerPixel);
}, { passive: true });

function endPointer(event) {
  if (!gesture.pointers.delete(event.pointerId)) return;
  if (gesture.pointers.size < 2) gesture.pinch = null;
  if (gesture.pointers.size) return;
  app.querySelector(".board-layout .map-stage")?.classList.remove("is-dragging");
  if (gesture.dragging) {
    gesture.suppressClick = true;
    window.setTimeout(() => { gesture.suppressClick = false; }, 0);
    commitGesture(0);
  } else if (gesture.active) {
    commitGesture(0);
  }
  gesture.dragging = false;
}

window.addEventListener("pointerup", endPointer);
window.addEventListener("pointercancel", endPointer);

// Un glisser ne doit pas se transformer en clic sur une ville ou une case.
window.addEventListener("click", (event) => {
  if (!gesture.suppressClick) return;
  gesture.suppressClick = false;
  event.stopPropagation();
  event.preventDefault();
}, true);


// ---------------------------------------------------------------------------
// Animations des Twingo : chaque déplacement (le tien comme celui des autres pilotes)
// est rejoué case par case le long de la route, et deux voitures qui se croisent
// se klaxonnent.

const ENCOUNTER_DISTANCE = 42;
const ENCOUNTER_LINES = ["Tut tut !", "Salut !", "Bonne route !", "Pouet pouet !", "Belle Twingo !"];

function readTokenPositions() {
  const positions = new Map();
  for (const element of app.querySelectorAll(".player-tokens .token[data-user-id]")) {
    positions.set(element.dataset.userId, tokenData(element));
  }
  return positions;
}

function tokenData(element) {
  return {
    x: Number(element.dataset.x),
    y: Number(element.dataset.y),
    kind: element.dataset.kind,
    node: element.dataset.node,
    route: element.dataset.route,
    index: Number(element.dataset.index || 0),
  };
}

function boardRoute(routeId) {
  return (state.map?.board_routes || []).find((route) => route.id === routeId);
}

function routeBetween(a, b) {
  return (state.map?.board_routes || []).find((route) => (
    (route.from_node_id === a && route.to_node_id === b) || (route.from_node_id === b && route.to_node_id === a)
  ));
}

function caseRange(route, from, to) {
  const points = [];
  if (!route) return points;
  const step = from <= to ? 1 : -1;
  for (let index = from; index !== to + step; index += step) {
    const routeCase = route.cases?.[index];
    if (routeCase) points.push({ x: routeCase.x, y: routeCase.y });
  }
  return points;
}

// Cases traversées entre deux positions (ville ou case de route), passage par une ville compris.
function boardPath(from, to) {
  const toCity = (route, nodeId) => (route.from_node_id === nodeId ? 0 : route.case_count);
  if (from.kind === "route" && to.kind === "route" && from.route === to.route) {
    return caseRange(boardRoute(from.route), from.index, to.index);
  }
  if (from.kind === "city" && to.kind === "route") {
    const route = boardRoute(to.route);
    if (!route) return [];
    if (route.from_node_id === from.node || route.to_node_id === from.node) return caseRange(route, toCity(route, from.node), to.index);
    for (const end of [route.from_node_id, route.to_node_id]) {
      const link = routeBetween(from.node, end);
      if (link) return [...caseRange(link, toCity(link, from.node), toCity(link, end)), ...caseRange(route, toCity(route, end), to.index)];
    }
    return [];
  }
  if (from.kind === "route" && to.kind === "city") {
    const route = boardRoute(from.route);
    if (!route) return [];
    if (route.from_node_id === to.node || route.to_node_id === to.node) return caseRange(route, from.index, toCity(route, to.node));
    for (const end of [route.from_node_id, route.to_node_id]) {
      const link = routeBetween(end, to.node);
      if (link) return [...caseRange(route, from.index, toCity(route, end)), ...caseRange(link, toCity(link, end), toCity(link, to.node))];
    }
    return [];
  }
  if (from.kind === "city" && to.kind === "city") {
    const link = routeBetween(from.node, to.node);
    return link ? caseRange(link, toCity(link, from.node), toCity(link, to.node)) : [];
  }
  return [];
}

function honk(element) {
  element.classList.remove("is-honking");
  // Relance l'animation CSS même si elle vient de se jouer.
  void element.getBoundingClientRect();
  element.classList.add("is-honking");
  window.setTimeout(() => element.classList.remove("is-honking"), 900);
}

function encounterBubble(x, y, text) {
  const layer = app.querySelector(".player-tokens");
  if (!layer) return;
  const scale = Math.max(0.7, Math.min(1.6, 1.3 / Math.max(0.6, state.mapZoom)));
  const bubble = document.createElementNS("http://www.w3.org/2000/svg", "g");
  bubble.setAttribute("class", "encounter-bubble");
  bubble.setAttribute("transform", "translate(" + x.toFixed(1) + " " + (y - 70 * scale).toFixed(1) + ") scale(" + scale.toFixed(2) + ")");
  const width = 20 + text.length * 11;
  bubble.innerHTML = '<rect x="' + (-width / 2) + '" y="-22" width="' + width + '" height="34" rx="17"/><path d="M-8 11 0 24 8 11Z"/><text x="0" y="1" text-anchor="middle">' + escapeHtml(text) + "</text>";
  layer.appendChild(bubble);
  window.setTimeout(() => bubble.remove(), 1900);
}

function meet(mover, other, point) {
  honk(mover);
  honk(other);
  encounterBubble(point.x, point.y, ENCOUNTER_LINES[Math.floor(Math.random() * ENCOUNTER_LINES.length)]);
}

function animateTokens(previous) {
  if (!previous?.size || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const tokens = [...app.querySelectorAll(".player-tokens .token[data-user-id]")];
  for (const element of tokens) {
    const before = previous.get(element.dataset.userId);
    if (!before) continue;
    const after = tokenData(element);
    if (Math.hypot(after.x - before.x, after.y - before.y) < 2) continue;
    const points = [{ x: before.x, y: before.y }, ...boardPath(before, after), { x: after.x, y: after.y }]
      .filter((point, index, list) => index === 0 || Math.hypot(point.x - list[index - 1].x, point.y - list[index - 1].y) > 1);
    const distances = [0];
    for (let index = 1; index < points.length; index += 1) {
      distances.push(distances[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y));
    }
    const total = distances[distances.length - 1] || 1;
    const duration = Math.max(450, Math.min(2000, 160 * points.length + 250));
    element.classList.add("is-moving");
    const animation = element.animate(
      points.map((point, index) => ({ transform: "translate(" + point.x + "px, " + point.y + "px)", offset: distances[index] / total })),
      { duration, easing: "ease-in-out" },
    );
    animation.onfinish = () => element.classList.remove("is-moving");
    animation.oncancel = () => element.classList.remove("is-moving");
    // Rencontres sur le trajet ou à l'arrivée : klaxon et bulle au bon moment.
    for (const other of tokens) {
      if (other === element) continue;
      const spot = tokenData(other);
      const hit = points.findIndex((point, index) => index > 0 && Math.hypot(point.x - spot.x, point.y - spot.y) < ENCOUNTER_DISTANCE);
      if (hit > 0) window.setTimeout(() => meet(element, other, spot), duration * distances[hit] / total);
    }
  }
}


window.addEventListener("keydown", (event) => {
  if (!state.currentSession || !["active", "closing"].includes(state.currentSession.status)) return;
  const targetName = event.target?.tagName?.toLowerCase();
  if (["input", "select", "textarea", "button"].includes(targetName)) return;
  const key = event.key.toLowerCase();
  if (key === "h") {
    event.preventDefault();
    setState({ panelsHidden: !state.panelsHidden });
    return;
  }
  const moves = {
    arrowleft: { mapPanX: state.mapPanX - 180 },
    q: { mapPanX: state.mapPanX - 180 },
    arrowright: { mapPanX: state.mapPanX + 180 },
    d: { mapPanX: state.mapPanX + 180 },
    arrowup: { mapPanY: state.mapPanY - 140 },
    z: { mapPanY: state.mapPanY - 140 },
    arrowdown: { mapPanY: state.mapPanY + 140 },
    s: { mapPanY: state.mapPanY + 140 },
  };
  const patch = moves[key];
  if (!patch) return;
  event.preventDefault();
  setState(patch);
});


render();
bootstrap();
