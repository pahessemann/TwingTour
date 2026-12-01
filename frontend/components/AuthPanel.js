import { BoardBackdrop } from "./MapView.js";

export function AuthPanel(mode, map = null) {
  const isRegister = mode === "register";
  return '<main class="auth-screen">' +
    (map?.nodes?.length ? '<div class="board-backdrop">' + BoardBackdrop(map) + "</div>" : "") +
    '<section class="auth-hero" aria-hidden="true"><img src="/assets/art/hero.webp" alt="" /></section>' +
    '<section class="auth-board">' +
      '<div class="brand-badge big"><img src="/assets/cars/twingo-1.webp" alt="" /><span>Euro<b>Twingo</b></span></div>' +
      '<p class="auth-tagline">Le tour d\'Europe en Twingo, de Lisbonne \u00e0 Moscou.</p>' +
      '<form class="auth-form" data-auth-form="' + mode + '">' +
        '<label><span>Email</span><input name="email" type="email" autocomplete="email" required placeholder="pilote@eurotwingo.fr" /></label>' +
        '<label><span>Mot de passe</span><input name="password" type="password" autocomplete="' + (isRegister ? "new-password" : "current-password") + '" required minlength="6" placeholder="6 caract\u00e8res minimum" /></label>' +
        (isRegister ? '<label><span>Pseudo</span><input name="display_name" type="text" autocomplete="nickname" placeholder="Pilote Twingo" /></label>' : "") +
        '<button class="primary-button" type="submit">' + (isRegister ? "Cr\u00e9er mon compte" : "Prendre la route") + "</button>" +
      "</form>" +
      '<div class="auth-switch">' +
        (isRegister
          ? 'D\u00e9j\u00e0 un compte ? <button class="link-button" data-auth-mode="login" type="button">Se connecter</button>'
          : 'Nouveau pilote ? <button class="link-button" data-auth-mode="register" type="button">Cr\u00e9er un compte</button>') +
      "</div>" +
    "</section>" +
  "</main>";
}
