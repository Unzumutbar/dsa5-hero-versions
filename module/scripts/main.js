import * as V from "./versions.js";
import { VersionManager } from "./manager.js";
import { GroupManager } from "./group.js";

const MODULE_ID = V.MODULE_ID;
const ICON = "fa-solid fa-clock-rotate-left";

Hooks.once("init", () => {
  const roles = {
    [CONST.USER_ROLES.PLAYER]: "DHV.RolePlayer",
    [CONST.USER_ROLES.TRUSTED]: "DHV.RoleTrusted",
    [CONST.USER_ROLES.ASSISTANT]: "DHV.RoleAssistant",
    [CONST.USER_ROLES.GAMEMASTER]: "DHV.RoleGM"
  };
  const roleSetting = (key, def) =>
    game.settings.register(MODULE_ID, key, {
      name: `DHV.Settings.${key}.Name`,
      hint: `DHV.Settings.${key}.Hint`,
      scope: "world",
      config: true,
      type: Number,
      choices: roles,
      default: def
    });
  roleSetting("roleCreate", CONST.USER_ROLES.GAMEMASTER);
  roleSetting("roleSwitch", CONST.USER_ROLES.PLAYER);
  roleSetting("roleDelete", CONST.USER_ROLES.GAMEMASTER);
  roleSetting("roleTokenAll", CONST.USER_ROLES.GAMEMASTER);
  roleSetting("roleTokenScene", CONST.USER_ROLES.GAMEMASTER);

  game.settings.register(MODULE_ID, "tokenUpdate", {
    name: "DHV.Settings.tokenUpdate.Name",
    hint: "DHV.Settings.tokenUpdate.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: { ask: "DHV.Settings.tokenUpdate.Ask", always: "DHV.Settings.tokenUpdate.Always", scene: "DHV.Settings.tokenUpdate.Scene", never: "DHV.Settings.tokenUpdate.Never" },
    default: "ask"
  });

  // Persönliche Einstellung jedes Nutzers; wirkt nur, soweit die Rollen-Einstellungen oben es erlauben.
  game.settings.register(MODULE_ID, "myTokenUpdate", {
    name: "DHV.Settings.myTokenUpdate.Name",
    hint: "DHV.Settings.myTokenUpdate.Hint",
    scope: "client",
    config: true,
    type: String,
    choices: { ask: "DHV.Settings.myTokenUpdate.Ask", all: "DHV.Settings.myTokenUpdate.All", scene: "DHV.Settings.myTokenUpdate.Scene" },
    default: "ask"
  });

  game.settings.register(MODULE_ID, "lookMode", {
    name: "DHV.Settings.lookMode.Name",
    hint: "DHV.Settings.lookMode.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: { tokens: "DHV.Settings.lookMode.Tokens", role: "DHV.Settings.lookMode.Role" },
    default: "tokens"
  });

  game.modules.get(MODULE_ID).api = {
    open: (actor) => VersionManager.open(actor),
    getState: V.getState,
    getTree: V.getTree,
    createVersion: V.createVersion,
    switchVersion: V.switchVersion,
    editVersion: V.editVersion,
    deleteVersion: V.deleteVersion,
    extractVersion: V.extractVersion,
    updatePlacedTokens: V.updatePlacedTokens,
    propagate: V.propagate,
    setInherit: V.setInherit,
    applyLook: V.applyLook,
    hasPendingLook: V.hasPendingLook,
    lookInfo: V.lookInfo,
    getStaleTokens: V.getStaleTokens,
    findVersionByLabel: V.findVersionByLabel,
    openGroup: () => GroupManager.open()
  };
});

/* -------------------------------------------- */
/*  Heldenbogen: Eintrag im Menü + Knopf in der Titelleiste */
/* -------------------------------------------- */

Hooks.on("getHeaderControlsActorSheetV2", (app, controls) => {
  const actor = V.resolveActor(app.document ?? app.actor);
  if (!actor?.isOwner) return;
  controls.push({
    icon: ICON,
    label: "DHV.Versions",
    action: "dhvVersions",
    onClick: () => VersionManager.open(actor)
  });
});

Hooks.on("renderActorSheetV2", (app, element) => {
  try {
    const actor = V.resolveActor(app.document ?? app.actor);
    const root = app.window?.header ?? (element?.closest?.(".application") ?? element)?.querySelector?.(".window-header");
    if (!actor?.isOwner || !root) return;
    root.querySelector(".dhv-header-button")?.remove();

    const state = V.getState(actor);
    const count = Object.keys(state.versions).length;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "header-control dhv-header-button";
    // Zeigt der Bogen noch das Aussehen einer anderen Version, weist der Knopf darauf hin.
    const look = V.lookInfo(actor);
    button.classList.toggle("dhv-look-pending", look.pending);
    button.dataset.tooltip = look.pending
      ? game.i18n.format(look.fromLabel ? "DHV.LookShownFrom" : "DHV.LookShownOther", { label: look.fromLabel ?? "" })
      : game.i18n.localize("DHV.Versions");
    button.innerHTML = `<i class="${ICON}"></i>${count > 1 ? `<span>${foundry.utils.escapeHTML(state.versions[state.activeId].label)}</span>` : ""}${look.pending ? '<i class="fa-solid fa-masks-theater"></i>' : ""}`;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      VersionManager.open(actor);
    });
    const anchor = root.querySelector('[data-action="toggleControls"]') ?? root.querySelector('[data-action="close"]');
    if (anchor) anchor.before(button);
    else root.append(button);
  } catch (err) {
    console.warn(`${MODULE_ID} | header button failed`, err);
  }
});

/* -------------------------------------------- */
/*  Akteure-Verzeichnis: Gruppenfenster (nur Spielleitung) */
/* -------------------------------------------- */

Hooks.on("renderActorDirectory", (app, html) => {
  try {
    const root = html instanceof HTMLElement ? html : (html?.[0] ?? app.element);
    if (!game.user.isGM || !root || root.querySelector(".dhv-group-button")) return;
    const anchor = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
    if (!anchor) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dhv-group-button";
    button.innerHTML = `<i class="fa-solid fa-users-rectangle"></i> <span>${game.i18n.localize("DHV.GroupButton")}</span>`;
    button.addEventListener("click", () => GroupManager.open());
    anchor.append(button);
  } catch (err) {
    console.warn(`${MODULE_ID} | group button failed`, err);
  }
});

/* -------------------------------------------- */
/*  Akteure-Verzeichnis: Kontextmenü            */
/* -------------------------------------------- */

Hooks.on("getActorContextOptions", (app, options) => {
  const actorFrom = (args) => {
    let li = args.find((a) => a instanceof HTMLElement) ?? args.find((a) => a?.[0] instanceof HTMLElement)?.[0];
    li = li?.closest?.("[data-entry-id], [data-document-id]") ?? li;
    return game.actors.get(li?.dataset?.entryId ?? li?.dataset?.documentId);
  };
  const run = (...args) => {
    const actor = actorFrom(args);
    if (actor) VersionManager.open(actor);
  };
  options.push({
    name: "DHV.Versions",
    label: "DHV.Versions",
    icon: `<i class="${ICON}"></i>`,
    condition: (...args) => !!actorFrom(args)?.isOwner,
    visible: (...args) => !!actorFrom(args)?.isOwner,
    callback: run,
    onClick: run
  });
});
