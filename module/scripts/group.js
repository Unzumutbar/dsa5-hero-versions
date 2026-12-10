import * as V from "./versions.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const MODULE_ID = V.MODULE_ID;
const t = (key, data) => (data ? game.i18n.format(`DHV.${key}`, data) : game.i18n.localize(`DHV.${key}`));
const esc = (value) => foundry.utils.escapeHTML(String(value ?? ""));
const SCOPES = { all: true, scene: "scene", keep: false };
const norm = (label) => String(label ?? "").trim().toLowerCase();

/** Gruppenfenster für die Spielleitung: Versionen und Aussehen mehrerer Helden auf einmal umstellen. */
export class GroupManager extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "dhv-group",
    classes: ["dhv-manager", "dhv-group"],
    tag: "div",
    window: { icon: "fa-solid fa-users-rectangle", title: "DHV.GroupTitle", resizable: true },
    position: { width: 640, height: "auto" },
    actions: {
      switchAll: GroupManager.#onSwitchAll,
      applyAll: GroupManager.#onApplyAll,
      createAll: GroupManager.#onCreateAll,
      openActor: GroupManager.#onOpenActor
    }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/group.hbs` }
  };

  /** Auswahl der Helden (null = Vorgabe: alle Spielerhelden), Zielversion und Token-Umfang. */
  #selected = null;
  #target = "";
  #scope = "all";
  #hook = null;
  #busy = false;

  static open() {
    if (!game.user.isGM) return void ui.notifications.warn(t("NoPermission"));
    const existing = foundry.applications.instances.get("dhv-group");
    if (existing) {
      existing.bringToFront?.();
      return existing.render({ force: true });
    }
    return new GroupManager().render({ force: true });
  }

  /** Spielerhelden sowie alle Actors, die schon mehrere Versionen haben. */
  static actors() {
    return game.actors
      .filter((actor) => V.resolveActor(actor) === actor && ((actor.type === "character" && actor.hasPlayerOwner) || V.versionCount(actor) > 1))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Alle Bezeichnungen, die bei den aufgeführten Actors vorkommen, mit ihrer Häufigkeit. */
  static labels() {
    const labels = new Map();
    for (const actor of GroupManager.actors()) {
      for (const { version } of V.getTree(actor)) {
        const key = norm(version.label);
        if (!labels.has(key)) labels.set(key, { label: version.label, count: 0 });
        labels.get(key).count++;
      }
    }
    return labels;
  }

  #isSelected(actor) {
    return this.#selected ? this.#selected.has(actor.id) : actor.type === "character" && actor.hasPlayerOwner;
  }

  #chosen() {
    return GroupManager.actors().filter((actor) => this.#isSelected(actor));
  }

  async _prepareContext() {
    const labels = GroupManager.labels();
    if (this.#target && !labels.has(norm(this.#target))) this.#target = "";
    const rows = GroupManager.actors().map((actor) => {
      const state = V.getState(actor);
      const info = V.lookInfo(actor);
      const target = this.#target ? V.findVersionByLabel(actor, this.#target) : null;
      return {
        id: actor.id,
        name: actor.name,
        img: actor.img,
        checked: this.#isSelected(actor),
        activeLabel: state.versions[state.activeId]?.label ?? "",
        versions: Object.keys(state.versions).length,
        pending: info.pending,
        fromLabel: info.fromLabel,
        stale: V.getStaleTokens(actor).length,
        missing: !!this.#target && !target,
        reached: !!target && target.id === state.activeId
      };
    });
    return {
      rows,
      empty: !rows.length,
      labels: [...labels.values()].map((entry) => ({ ...entry, selected: norm(entry.label) === norm(this.#target) })),
      scopes: Object.keys(SCOPES).map((key) => ({ key, label: t(`GroupScope${key[0].toUpperCase()}${key.slice(1)}`), selected: key === this.#scope })),
      hasTarget: !!this.#target
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.element.querySelector('[name="target"]')?.addEventListener("change", (event) => {
      this.#target = event.target.value;
      this.render();
    });
    this.element.querySelector('[name="scope"]')?.addEventListener("change", (event) => {
      this.#scope = event.target.value;
    });
    for (const box of this.element.querySelectorAll('input[name="actor"]')) {
      box.addEventListener("change", () => {
        this.#selected = new Set([...this.element.querySelectorAll('input[name="actor"]:checked')].map((input) => input.value));
      });
    }
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    const refresh = foundry.utils.debounce(() => {
      if (!this.#busy && this.rendered) this.render();
    }, 200);
    this.#hook = Hooks.on("updateActor", refresh);
  }

  _onClose(options) {
    super._onClose?.(options);
    if (this.#hook !== null) Hooks.off("updateActor", this.#hook);
    this.#hook = null;
  }

  /** Führt eine Aktion nacheinander für alle gewählten Helden aus und meldet das Ergebnis. */
  async #run(fn) {
    const actors = this.#chosen();
    if (!actors.length) return void ui.notifications.warn(t("GroupNoneSelected"));
    const done = [];
    const skipped = [];
    this.#busy = true;
    try {
      for (const actor of actors) {
        try {
          ((await fn(actor)) ? done : skipped).push(actor.name);
        } catch (err) {
          console.error(`${MODULE_ID} | group action failed for ${actor.name}`, err);
          skipped.push(actor.name);
        }
      }
    } finally {
      this.#busy = false;
    }
    ui.notifications.info(t("GroupDone", { done: done.length }));
    if (skipped.length) ui.notifications.warn(t("GroupSkipped", { names: skipped.join(", ") }), { permanent: true });
    this.render();
  }

  static async #onSwitchAll() {
    if (!this.#target) return void ui.notifications.warn(t("GroupNoTarget"));
    const updateTokens = SCOPES[this.#scope];
    const label = this.#target;
    await this.#run(async (actor) => {
      const version = V.findVersionByLabel(actor, label);
      if (!version) return false;
      if (version.id === V.getState(actor).activeId) {
        // Schon in der Zielversion: nur das Aussehen nachziehen, sofern Tokens ersetzt werden sollen.
        if (updateTokens) await V.applyLook(actor, { updateTokens });
        return true;
      }
      return V.switchVersion(actor, version.id, { updateTokens, keepLook: updateTokens === false });
    });
  }

  static async #onApplyAll() {
    const updateTokens = SCOPES[this.#scope];
    await this.#run(async (actor) => {
      if (!V.hasPendingLook(actor) && !(updateTokens && V.getStaleTokens(actor).length)) return true;
      return V.applyLook(actor, { updateTokens });
    });
  }

  static async #onCreateAll() {
    const bases = [...GroupManager.labels().values()].map((entry) => `<option value="${esc(entry.label)}">${esc(entry.label)}</option>`).join("");
    const content = `
      <div class="form-group"><label>${t("FieldLabel")}</label><div class="form-fields"><input type="text" name="label" placeholder="${t("FieldLabelHint")}" autofocus required></div></div>
      <div class="form-group"><label>${t("FieldNote")}</label><div class="form-fields"><input type="text" name="note" placeholder="${t("FieldNoteHint")}"></div></div>
      <div class="form-group"><label>${t("FieldBase")}</label><div class="form-fields"><select name="base"><option value="">${t("GroupBaseActive")}</option>${bases}</select></div><p class="hint">${t("GroupBaseHint")}</p></div>
      <div class="form-group"><label>${t("FieldAp")}</label><div class="form-fields"><input type="number" name="apBonus" value="0" step="1"></div><p class="hint">${t("FieldApHint")}</p></div>
      <div class="form-group"><label>${t("FieldInherit")}</label><div class="form-fields"><input type="checkbox" name="inherit" checked></div><p class="hint">${t("FieldInheritHint")}</p></div>`;
    const data = await DialogV2.prompt({
      window: { title: t("GroupCreateTitle"), icon: "fa-solid fa-plus" },
      position: { width: 460 },
      content,
      ok: { label: t("Create"), icon: "fa-solid fa-check", callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
      rejectClose: false
    });
    const label = String(data?.label ?? "").trim();
    if (!label) return;
    await this.#run(async (actor) => {
      if (V.findVersionByLabel(actor, label)) return false;
      let baseId;
      if (data.base) {
        baseId = V.findVersionByLabel(actor, data.base)?.id;
        if (!baseId) return false;
      }
      return !!(await V.createVersion(actor, { label, note: data.note, baseId, apBonus: data.apBonus, inherit: data.inherit }));
    });
  }

  static #onOpenActor(event, target) {
    const actor = game.actors.get(target.dataset.actorId);
    if (actor) game.modules.get(MODULE_ID).api.open(actor);
  }
}
