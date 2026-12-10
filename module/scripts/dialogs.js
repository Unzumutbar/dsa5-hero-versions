import * as V from "./versions.js";

const { DialogV2 } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(`DHV.${key}`, data) : game.i18n.localize(`DHV.${key}`));
const esc = (value) => foundry.utils.escapeHTML(String(value ?? ""));

/**
 * Lässt die platzierten, verknüpften Tokens eines Actors einzeln auswählen, gruppiert nach Szene.
 * @param {Actor} actor
 * @param {{markStale?: boolean}} [options]  markStale: Tokens kennzeichnen und vorauswählen, die ein
 *   anderes Bild zeigen als das gerade gültige Prototyp-Token
 * @returns {Promise<string[]|null>} UUIDs der gewählten Tokens, null bei Abbruch
 */
export async function pickTokens(actor, { markStale = false } = {}) {
  const tokens = V.getLinkedTokens(actor);
  const stale = new Set(markStale ? V.getStaleTokens(actor).map((tk) => tk.uuid) : []);
  const viewed = canvas?.scene?.id ?? null;
  const scenes = new Map();
  for (const token of tokens) {
    if (!scenes.has(token.parent)) scenes.set(token.parent, []);
    scenes.get(token.parent).push(token);
  }
  const ordered = [...scenes.entries()].sort(([a], [b]) => (b.id === viewed) - (a.id === viewed) || a.name.localeCompare(b.name));
  const groups = ordered
    .map(([scene, list]) => {
      const rows = list
        .map((token) => {
          const checked = scene.id === viewed || stale.has(token.uuid);
          const badge = stale.has(token.uuid) ? `<span class="dhv-badge dhv-look">${t("TokenStale")}</span>` : "";
          return `<label class="dhv-pick-row"><input type="checkbox" name="tokens" value="${esc(token.uuid)}" ${checked ? "checked" : ""}><img src="${esc(token.texture?.src)}" alt=""><span>${esc(token.name)}</span>${badge}</label>`;
        })
        .join("");
      return `<fieldset><legend>${esc(scene.name)}${scene.id === viewed ? ` (${t("SceneViewed")})` : ""}</legend>${rows}</fieldset>`;
    })
    .join("");
  const result = await DialogV2.prompt({
    window: { title: t("TokenPickTitle", { name: actor.name }), icon: "fa-solid fa-list-check" },
    classes: ["dhv-manager", "dhv-pick"],
    position: { width: 420 },
    content: `<p>${t("TokenPickText")}</p><div class="dhv-pick-list">${groups}</div>`,
    ok: {
      label: t("TokenPickOk"),
      icon: "fa-solid fa-check",
      callback: (event, button) => [...button.form.querySelectorAll('input[name="tokens"]:checked')].map((input) => input.value)
    },
    rejectClose: false
  });
  return Array.isArray(result) ? result : null;
}
