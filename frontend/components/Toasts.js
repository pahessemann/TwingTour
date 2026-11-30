import { escapeHtml } from "../services/html.js";
export function ToastStack(toasts) {
  return `
    <div class="toast-stack" aria-live="polite">
      ${toasts.map((toast) => `
        <aside class="toast ${toast.severity || "info"}">
          <strong>${escapeHtml(toast.title || "EuroTwingo")}</strong>
          <span>${escapeHtml(toast.body || "")}</span>
        </aside>
      `).join("")}
    </div>
  `;
}


export function TurnNotice(notice) {
  if (!notice) {
    return "";
  }
  return `
    <div class="turn-notice" role="status" aria-live="polite">
      <aside>
        <span>${escapeHtml(notice.previous || "Joueur")} a fini son tour</span>
        <strong>Au tour de ${escapeHtml(notice.next || "joueur suivant")}</strong>
      </aside>
    </div>
  `;
}
