import * as V from "./versions.js";
import { pickTokens } from "./dialogs.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const MODULE_ID = V.MODULE_ID;

const t = (key, data) => (data ? game.i18n.format(`DHV.${key}`, data) : game.i18n.localize(`DHV.${key}`));
const esc = (value) => foundry.utils.escapeHTML(String(value ?? ""));
const formData = (button) => new foundry.applications.ux.FormDataExtended(button.form).object;

/** Verwaltungsfenster für die Versionen eines Actors. */
export class VersionManager extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, options = {}) {
    super({ ...options, id: `dhv-manager-${actor.id}` });
    this.actor = actor;
  }

  static DEFAULT_OPTIONS = {
    classes: ["dhv-manager"],
    tag: "div",
    window: { icon: "fa-solid fa-clock-rotate-left", resizable: true },
    position: { width: 620, height: "auto" },
    actions: {
      create: VersionManager.#onCreate,
      switch: VersionManager.#onSwitch,
      edit: VersionManager.#onEdit,
      delete: VersionManager.#onDelete,
      extract: VersionManager.#onExtract,
      sync: VersionManager.#onSync,
      inherit: VersionManager.#onInherit,
      propagate: VersionManager.#onPropagate,
      applyLook: VersionManager.#onApplyLook
    }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/manager.hbs` }
  };

  /** Öffnet (oder fokussiert) das Fenster für einen Actor. */
  static open(actor) {
    actor = V.resolveActor(actor);
    if (!actor) return void ui.notifications.warn(t("Unsupported"));
    const existing = foundry.applications.instances.get(`dhv-manager-${actor.id}`);
    if (existing) {
      existing.bringToFront?.();
      return existing.render({ force: true });
    }
    return new VersionManager(actor).render({ force: true });
  }

  get title() {
    return t("ManagerTitle", { name: this.actor.name });
  }

  async _prepareContext() {
    const actor = this.actor;
    const state = V.getState(actor);
    const canSwitch = V.can("switch", actor);
    const canCreate = V.can("create", actor);
    const canDelete = V.can("delete", actor);
    const canLook = V.canChangeLook(actor);
    const lookFrom = V.lookInfo(actor).fromLabel;
    const stale = V.getStaleTokens(actor).length;
    const rows = V.getTree(actor).map(({ version, depth, isActive }) => {
      const info = V.describeVersion(actor, version, isActive);
      const parent = version.parentId ? state.versions[version.parentId] : null;
      return {
        id: version.id,
        label: version.label,
        note: version.note,
        depth,
        isActive,
        ...info,
        parentLabel: parent?.label ?? null,
        created: version.createdAt ? new Date(version.createdAt).toLocaleDateString(game.i18n.lang) : null,
        hasFree: info.free !== null,
        overdrawn: info.free !== null && info.free < 0,
        lookPending: isActive && !!version.look,
        lookFrom: isActive && version.look ? lookFrom : null,
        stale: isActive ? stale : 0,
        showLook: isActive && canLook && (!!version.look || stale > 0),
        hasParent: !!parent,
        inherits: !!parent && version.inherit !== false,
        canSwitch: canSwitch && !isActive,
        canDelete: canDelete && !isActive
      };
    });
    const hasHeirs = rows.some((row) => row.inherits);
    return { rows, sync: state.sync, canCreate, canLook, canPropagate: canSwitch && hasHeirs, canExtract: canCreate && game.user.can("ACTOR_CREATE"), activeId: state.activeId };
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    if (this.actor.apps) this.actor.apps[this.id] = this;
  }

  _onClose(options) {
    super._onClose?.(options);
    if (this.actor.apps) delete this.actor.apps[this.id];
  }

  /* -------------------------------------------- */

  static async #onCreate(event, target) {
    const actor = this.actor;
    const state = V.getState(actor);
    const baseId = target.dataset.versionId || state.activeId;
    const options = V.getTree(actor)
      .map(({ version, depth }) => `<option value="${version.id}" ${version.id === baseId ? "selected" : ""}>${"– ".repeat(depth)}${esc(version.label)}${version.note ? ` (${esc(version.note)})` : ""}</option>`)
      .join("");
    const content = `
      <div class="form-group"><label>${t("FieldLabel")}</label><div class="form-fields"><input type="text" name="label" placeholder="${t("FieldLabelHint")}" autofocus required></div></div>
      <div class="form-group"><label>${t("FieldNote")}</label><div class="form-fields"><input type="text" name="note" placeholder="${t("FieldNoteHint")}"></div></div>
      <div class="form-group"><label>${t("FieldBase")}</label><div class="form-fields"><select name="baseId">${options}</select></div><p class="hint">${t("FieldBaseHint")}</p></div>
      <div class="form-group"><label>${t("FieldAp")}</label><div class="form-fields"><input type="number" name="apBonus" value="0" step="1"></div><p class="hint">${t("FieldApHint")}</p></div>
      <div class="form-group"><label>${t("FieldInherit")}</label><div class="form-fields"><input type="checkbox" name="inherit" checked></div><p class="hint">${t("FieldInheritHint")}</p></div>
      <div class="form-group"><label>${t("FieldActivate")}</label><div class="form-fields"><input type="checkbox" name="activate"></div></div>`;
    const data = await DialogV2.prompt({
      window: { title: t("CreateTitle", { name: actor.name }), icon: "fa-solid fa-plus" },
      position: { width: 460 },
      content,
      ok: { label: t("Create"), icon: "fa-solid fa-check", callback: (ev, button) => formData(button) },
      rejectClose: false
    });
    if (!data) return;
    let look = { tokens: false, keepLook: false };
    if (data.activate) {
      const choice = await VersionManager.#askTokens(actor, { confirmPlain: false });
      if (choice === null) data.activate = false;
      else look = choice;
    }
    await V.createVersion(actor, { ...data, updateTokens: look.tokens, keepLook: look.keepLook });
    this.render();
  }

  static async #onSwitch(event, target) {
    const actor = this.actor;
    const label = V.getState(actor).versions[target.dataset.versionId]?.label ?? "";
    const choice = await VersionManager.#askTokens(actor, { label });
    if (choice === null) return;
    await V.switchVersion(actor, target.dataset.versionId, { updateTokens: choice.tokens, keepLook: choice.keepLook });
    this.render();
  }

  /**
   * Klärt je nach Einstellung, ob platzierte Tokens mit aktualisiert werden.
   * Welche Knöpfe jemand sieht, regeln die Einstellungen roleTokenAll und roleTokenScene. Wer keinen
   * der beiden sehen darf, bekommt statt der Token-Frage nur "Wechseln" und "Abbrechen".
   * @param {Actor} actor
   * @param {{label?: string, confirmPlain?: boolean}} [options]  confirmPlain: false überspringt die
   *   reine Wechsel-Bestätigung (z. B. wenn "Sofort aktivieren" schon angehakt wurde)
   * Das Aussehen (Porträt, Prototyp-Token) wechselt nur mit, wenn auch Tokens ersetzt werden.
   * @returns {Promise<{tokens: boolean|"scene", keepLook: boolean}|null>} tokens: true = alle Szenen,
   *   "scene" = nur die angezeigte; keepLook: Aussehen bleibt stehen; null = Abbruch
   */
  static async #askTokens(actor, options = {}) {
    // Aussehen einer höheren Rolle vorbehalten: Es bleibt immer stehen, auch ohne platzierte Tokens.
    if (V.lookReserved(actor)) {
      if (options.confirmPlain !== false && !(await VersionManager.#confirmSwitch(actor, options.label))) return null;
      return { tokens: false, keepLook: true };
    }
    const mode = game.settings.get(MODULE_ID, "tokenUpdate");
    // Ohne platzierte Tokens oder wenn Tokens nie angefasst werden, gibt es nichts abzugleichen.
    if (mode === "never" || !V.getLinkedTokens(actor).length) return { tokens: false, keepLook: false };
    const tokens = await VersionManager.#chooseTokens(actor, options);
    return tokens === null ? null : { tokens, keepLook: tokens === false };
  }

  static async #confirmSwitch(actor, label = "") {
    const plain = await DialogV2.wait({
      window: { title: t("SwitchAskTitle"), icon: "fa-solid fa-right-left" },
      content: `<p>${t("SwitchAskText", { name: esc(actor.name), label: esc(label) })}</p>`,
      buttons: [
        { action: "switch", label: t("SwitchAskYes"), icon: "fa-solid fa-right-left", default: true },
        { action: "cancel", label: t("Cancel") }
      ],
      rejectClose: false
    });
    return plain === "switch";
  }

  static async #chooseTokens(actor, { label = "", confirmPlain = true } = {}) {
    const mode = game.settings.get(MODULE_ID, "tokenUpdate");
    if (mode === "never") return false;
    const count = V.getLinkedTokens(actor).length;
    if (!count) return false;
    if (mode === "always") return true;
    const here = V.getLinkedTokens(actor, { currentSceneOnly: true }).length;
    if (mode === "scene") return here ? "scene" : false;
    const mayAll = game.user.role >= game.settings.get(MODULE_ID, "roleTokenAll");
    const mayScene = game.user.role >= game.settings.get(MODULE_ID, "roleTokenScene");
    // Persönliche Vorgabe: ohne Rückfrage ersetzen, soweit die eigene Rolle den jeweiligen Knopf sehen darf.
    const mine = game.settings.get(MODULE_ID, "myTokenUpdate");
    if (mine === "all" && mayAll) return true;
    if (mine !== "ask" && mayScene) return "scene";
    const allButton = mayAll ? [{ action: "yes", label: t("TokenAskYes"), icon: "fa-solid fa-check", default: true }] : [];
    const sceneButton = mayScene && here ? [{ action: "scene", label: t("TokenAskScene"), icon: "fa-solid fa-map", default: !mayAll }] : [];

    if (!allButton.length && !sceneButton.length) {
      if (!confirmPlain) return false;
      return (await VersionManager.#confirmSwitch(actor, label)) ? false : null;
    }
    // Einzelne Tokens auswählen darf, wer ohnehin alle ersetzen dürfte.
    const pickButton = mayAll && count > 1 ? [{ action: "pick", label: t("TokenAskPick"), icon: "fa-solid fa-list-check" }] : [];

    const choice = await DialogV2.wait({
      window: { title: t("TokenAskTitle"), icon: "fa-solid fa-circle-user" },
      content: `<p>${t("TokenAskText", { count, here })}</p>`,
      buttons: [
        ...allButton,
        ...sceneButton,
        ...pickButton,
        { action: "no", label: t("TokenAskNo"), icon: "fa-solid fa-xmark" },
        { action: "cancel", label: t("Cancel") }
      ],
      rejectClose: false
    });
    if (choice === "yes") return true;
    if (choice === "scene") return "scene";
    if (choice === "no") return false;
    if (choice === "pick") {
      const picked = await pickTokens(actor);
      return picked === null ? null : picked.length ? picked : false;
    }
    return null;
  }

  static async #onEdit(event, target) {
    const actor = this.actor;
    const version = V.getState(actor).versions[target.dataset.versionId];
    if (!version) return;
    const content = `
      <div class="form-group"><label>${t("FieldLabel")}</label><div class="form-fields"><input type="text" name="label" value="${esc(version.label)}" autofocus required></div></div>
      <div class="form-group"><label>${t("FieldNote")}</label><div class="form-fields"><input type="text" name="note" value="${esc(version.note)}" placeholder="${t("FieldNoteHint")}"></div></div>`;
    const data = await DialogV2.prompt({
      window: { title: t("EditTitle"), icon: "fa-solid fa-pen" },
      content,
      ok: { label: t("Save"), icon: "fa-solid fa-check", callback: (ev, button) => formData(button) },
      rejectClose: false
    });
    if (!data) return;
    await V.editVersion(actor, version.id, data);
    this.render();
  }

  static async #onDelete(event, target) {
    const actor = this.actor;
    const version = V.getState(actor).versions[target.dataset.versionId];
    if (!version) return;
    const ok = await DialogV2.confirm({
      window: { title: t("DeleteTitle"), icon: "fa-solid fa-trash" },
      content: `<p>${t("DeleteText", { label: esc(version.label), name: esc(actor.name) })}</p>`,
      rejectClose: false
    });
    if (!ok) return;
    await V.deleteVersion(actor, version.id);
    this.render();
  }

  static async #onExtract(event, target) {
    const created = await V.extractVersion(this.actor, target.dataset.versionId);
    created?.sheet?.render({ force: true });
  }

  static async #onInherit(event, target) {
    const version = V.getState(this.actor).versions[target.dataset.versionId];
    if (!version) return;
    await V.setInherit(this.actor, version.id, version.inherit === false);
    this.render();
  }

  static async #onPropagate() {
    await V.propagate(this.actor);
    this.render();
  }

  /**
   * Wendet das vorgemerkte Aussehen der aktiven Version an und ersetzt dabei die Tokens. Dient auch dazu,
   * Tokens nachzuziehen, die nach "Nur diese Szene" auf anderen Szenen noch das alte Bild zeigen.
   */
  static async #onApplyLook() {
    const actor = this.actor;
    const count = V.getLinkedTokens(actor).length;
    const here = V.getLinkedTokens(actor, { currentSceneOnly: true }).length;
    const mayAll = game.user.role >= game.settings.get(MODULE_ID, "roleTokenAll");
    const mayScene = game.user.role >= game.settings.get(MODULE_ID, "roleTokenScene");
    const buttons = [];
    if (!count) buttons.push({ action: "plain", label: t("LookApply"), icon: "fa-solid fa-check", default: true });
    if (count && mayAll) buttons.push({ action: "all", label: t("TokenAskYes"), icon: "fa-solid fa-check", default: true });
    if (count && mayScene && here) buttons.push({ action: "scene", label: t("TokenAskScene"), icon: "fa-solid fa-map", default: !mayAll });
    if (count > 1 && mayAll) buttons.push({ action: "pick", label: t("TokenAskPick"), icon: "fa-solid fa-list-check" });
    if (!buttons.length) return void ui.notifications.warn(t("LookNoTokensHere"));
    const stale = V.getStaleTokens(actor).length;
    const choice = await DialogV2.wait({
      window: { title: t("LookApplyTitle"), icon: "fa-solid fa-masks-theater" },
      content: `<p>${count ? t("LookApplyText", { count, here }) : t("LookApplyTextPlain")}</p>${stale ? `<p class="hint">${t("TokensStaleText", { count: stale })}</p>` : ""}`,
      buttons: [...buttons, { action: "cancel", label: t("Cancel") }],
      rejectClose: false
    });
    if (!choice || choice === "cancel") return;
    let updateTokens = choice === "all" ? true : choice === "scene" ? "scene" : false;
    if (choice === "pick") {
      updateTokens = await pickTokens(actor, { markStale: !V.hasPendingLook(actor) });
      if (updateTokens === null) return;
    }
    await V.applyLook(actor, { updateTokens });
    this.render();
  }

  static async #onSync(event, target) {
    await V.setSync(this.actor, target.dataset.group, target.checked);
    this.render();
  }
}
