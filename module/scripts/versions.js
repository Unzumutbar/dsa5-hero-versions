import { applyDelta, diffState, inheritors, trackState } from "./inherit.js";

export const MODULE_ID = "dsa5-hero-versions";

const AP_PATH = "details.experience.total";
const AP_SPENT_PATH = "details.experience.spent";

/** Felder unter system.details, die als "Stammdaten" über alle Versionen geteilt werden können. */
const SYNC_FIELDS = {
  notes: ["notes", "biography"],
  origin: ["species", "gender", "culture", "Home", "family", "haircolor", "eyecolor", "distinguishingmark"]
};

const locks = new Set();

const t = (key, data) => (data ? game.i18n.format(`DHV.${key}`, data) : game.i18n.localize(`DHV.${key}`));

/* -------------------------------------------- */
/*  Berechtigungen                              */
/* -------------------------------------------- */

/** Löst Token-Actors auf den Basis-Actor auf; Kompendium-Actors werden nicht unterstützt. */
export function resolveActor(actor) {
  if (!actor) return null;
  const base = actor.isToken ? (actor.token?.baseActor ?? game.actors.get(actor.id)) : actor;
  if (!base || base.pack) return null;
  return base;
}

/** @param {"create"|"switch"|"delete"} action */
export function can(action, actor) {
  if (!actor?.isOwner) return false;
  const key = { create: "roleCreate", switch: "roleSwitch", delete: "roleDelete" }[action];
  return game.user.role >= game.settings.get(MODULE_ID, key);
}

/* -------------------------------------------- */
/*  Zustand                                     */
/* -------------------------------------------- */

/** Liefert den Versionszustand; ohne gespeicherte Versionen einen impliziten mit nur "Original". */
export function getState(actor) {
  const raw = actor.flags?.[MODULE_ID];
  if (raw?.versions && raw.activeId && raw.versions[raw.activeId]) {
    return { activeId: raw.activeId, versions: raw.versions, sync: { notes: false, origin: false, ...(raw.sync ?? {}) }, persisted: true };
  }
  return {
    activeId: "original",
    versions: { original: { id: "original", label: t("Original"), note: "", parentId: null, createdAt: null, snapshot: null } },
    sync: { notes: false, origin: false },
    persisted: false
  };
}

async function ensureState(actor) {
  const state = getState(actor);
  if (!state.persisted) {
    await actor.update({ [`flags.${MODULE_ID}`]: { activeId: state.activeId, versions: state.versions, sync: state.sync } }, { render: false });
  }
  return getState(actor);
}

/** Anzahl der Versionen (mindestens 1). */
export function versionCount(actor) {
  return Object.keys(getState(actor).versions).length;
}

/** Versionen als flache, nach Stammbaum sortierte Liste mit Tiefe. */
export function getTree(actor) {
  const state = getState(actor);
  const all = Object.values(state.versions);
  const byParent = new Map();
  for (const v of all) {
    const parent = v.parentId && state.versions[v.parentId] ? v.parentId : null;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(v);
  }
  for (const list of byParent.values()) list.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const rows = [];
  const walk = (parent, depth) => {
    for (const v of byParent.get(parent) ?? []) {
      rows.push({ version: v, depth, isActive: v.id === state.activeId });
      walk(v.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

/** Anzeigedaten (Name, Bild, AP) einer Version – live für die aktive, sonst aus dem Snapshot. */
export function describeVersion(actor, version, isActive) {
  const src = isActive || !version.snapshot
    ? { name: version.look?.name ?? actor.name, img: version.look?.img ?? actor.img, system: actor.system, token: (version.look?.prototypeToken ?? actor.prototypeToken)?.texture?.src }
    : { name: version.snapshot.name, img: version.snapshot.img, system: version.snapshot.system, token: version.snapshot.prototypeToken?.texture?.src };
  const ap = foundry.utils.getProperty(src.system ?? {}, AP_PATH);
  const spent = foundry.utils.getProperty(src.system ?? {}, AP_SPENT_PATH);
  const hasAp = Number.isFinite(ap);
  return { name: src.name, img: src.img, tokenImg: src.token, ap: hasAp ? ap : null, free: hasAp && Number.isFinite(spent) ? ap - spent : null };
}

/* -------------------------------------------- */
/*  Snapshots                                   */
/* -------------------------------------------- */

/**
 * Entfernt die Besitzrechte aus Gegenstandsdaten. Eingebettete Gegenstände erben sie vom Actor;
 * stünden sie im Update, würde Foundry es Spielern verweigern ("nur Spielleiter dürfen Besitzrechte ändern").
 */
function withoutOwnership(items) {
  return (items ?? []).map((item) => {
    if (!item || !("ownership" in item)) return item;
    const { ownership, ...rest } = item;
    return rest;
  });
}

function captureSnapshot(actor) {
  const data = actor.toObject();
  const flags = foundry.utils.deepClone(data.flags ?? {});
  delete flags[MODULE_ID];
  return {
    name: data.name,
    img: data.img,
    system: data.system,
    prototypeToken: data.prototypeToken,
    items: withoutOwnership(data.items),
    effects: data.effects ?? [],
    flags
  };
}

const sameData = (a, b) => foundry.utils.isEmpty(foundry.utils.diffObject(a ?? {}, b ?? {})) && foundry.utils.isEmpty(foundry.utils.diffObject(b ?? {}, a ?? {}));

/**
 * Stand der aktiven Version mit ihrem EIGENEN Aussehen.
 *
 * Wurde beim Wechsel das Aussehen (Name, Porträt, Prototyp-Token) der vorherigen Version stehen gelassen,
 * trägt der Actor ein fremdes Aussehen; das eigene liegt dann in `version.look`. Hat jemand Porträt
 * oder Token seitdem selbst geändert, gilt diese Änderung als neues eigenes Aussehen.
 */
function captureOwnSnapshot(actor, version) {
  const snapshot = captureSnapshot(actor);
  const look = version?.look;
  if (look) {
    if (typeof look.name === "string" && snapshot.name === look.shown?.name) snapshot.name = look.name;
    if (snapshot.img === look.shown?.img) snapshot.img = look.img;
    if (sameData(snapshot.prototypeToken, look.shown?.prototypeToken)) snapshot.prototypeToken = foundry.utils.deepClone(look.prototypeToken);
  }
  return snapshot;
}

/** Übernimmt geteilte Stammdaten aus der gerade aktiven Version in die Zielversion. */
function applySync(sync, fromSystem, toSystem) {
  if (!fromSystem?.details || !toSystem?.details) return;
  for (const [group, fields] of Object.entries(SYNC_FIELDS)) {
    if (!sync?.[group]) continue;
    for (const field of fields) {
      if (field in fromSystem.details) toSystem.details[field] = foundry.utils.deepClone(fromSystem.details[field]);
    }
  }
}

async function withLock(actor, fn) {
  if (locks.has(actor.id)) {
    ui.notifications.warn(t("Busy"));
    return null;
  }
  locks.add(actor.id);
  try {
    return await fn();
  } finally {
    locks.delete(actor.id);
  }
}

/* -------------------------------------------- */
/*  Vererbung von Steigerungen                  */
/* -------------------------------------------- */

/**
 * Gibt die Steigerungen der aktiven Version, die seit dem letzten Weitergeben dazugekommen sind,
 * an alle erbenden Nachfolger weiter. Erwartet, dass der Aufrufer die Sperre hält.
 * @returns {Promise<{versions: number, warnings: Array<{kind: string, name: string, label: string}>}>}
 */
async function propagateUnlocked(actor) {
  const result = { versions: 0, warnings: [] };
  const state = getState(actor);
  if (!state.persisted) return result;
  const active = state.versions[state.activeId];
  const source = captureSnapshot(actor);
  const current = trackState(source);
  const basePath = (id) => `flags.${MODULE_ID}.versions.${id}.base`;
  if (!active.base) {
    await actor.update({ [basePath(active.id)]: current }, { render: false });
    return result;
  }
  const delta = diffState(active.base, current);
  if (delta.empty) return result;

  const costs = game.dsa5?.config?.advancementCosts ?? CONFIG.DSA5?.advancementCosts;
  const update = { [basePath(active.id)]: current };
  for (const version of inheritors(state.versions, active.id)) {
    if (!version.snapshot) continue;
    const target = { system: foundry.utils.deepClone(version.snapshot.system), items: foundry.utils.deepClone(version.snapshot.items ?? []) };
    const targetBase = version.base ? foundry.utils.deepClone(version.base) : trackState(target);
    const { warnings } = applyDelta({ delta, source, target, targetBase, costs });
    const prefix = `flags.${MODULE_ID}.versions.${version.id}`;
    update[`${prefix}.snapshot.system`] = target.system;
    update[`${prefix}.snapshot.items`] = target.items;
    update[`${prefix}.base`] = targetBase;
    result.versions++;
    for (const warning of warnings) result.warnings.push({ ...warning, label: version.label });
  }
  await actor.update(update, { render: false });
  return result;
}

function reportPropagation(result, { quiet = false } = {}) {
  if (!result) return;
  if (result.versions && !quiet) ui.notifications.info(t("Propagated", { count: result.versions }));
  const duplicates = result.warnings.filter((w) => w.kind === "duplicate");
  if (duplicates.length) {
    const list = [...new Set(duplicates.map((w) => `${w.name} (${w.label})`))].join(", ");
    ui.notifications.warn(t("PropagateDuplicate", { list }), { permanent: true });
  }
}

/** Gibt Steigerungen der aktiven Version sofort an die erbenden Nachfolger weiter. */
export async function propagate(actor) {
  if (!can("switch", actor)) return void ui.notifications.warn(t("NoPermission"));
  const result = await withLock(actor, () => propagateUnlocked(actor));
  reportPropagation(result);
  if (result && !result.versions) ui.notifications.info(t("PropagateNothing"));
  return result;
}

/** Schaltet für eine Version ein oder aus, ob sie Steigerungen ihrer Basis erbt. */
export async function setInherit(actor, id, enabled) {
  if (!can("create", actor)) return void ui.notifications.warn(t("NoPermission"));
  return withLock(actor, async () => {
    const state = getState(actor);
    const version = state.versions[id];
    if (!state.persisted || !version?.parentId) return false;
    // Erst weitergeben, damit die Umstellung genau ab jetzt gilt.
    if (enabled === false) reportPropagation(await propagateUnlocked(actor), { quiet: true });
    await actor.update({ [`flags.${MODULE_ID}.versions.${id}.inherit`]: !!enabled });
    return true;
  });
}

// Die Basisklasse umgeht die DSA5-Überschreibung von Actor.create, die Standard-Items ergänzen würde.
const ActorBase = () => foundry.documents?.Actor ?? Actor;

/* -------------------------------------------- */
/*  Operationen                                 */
/* -------------------------------------------- */

/**
 * Legt eine neue Version als Kopie einer Basisversion an.
 * @param {Actor} actor
 * @param {{label: string, note?: string, baseId?: string, apBonus?: number, inherit?: boolean, activate?: boolean, updateTokens?: boolean}} options
 */
export async function createVersion(actor, { label, note = "", baseId, apBonus = 0, inherit = true, activate = false, updateTokens = false, keepLook = false } = {}) {
  if (!can("create", actor)) return void ui.notifications.warn(t("NoPermission"));
  const id = await withLock(actor, async () => {
    await ensureState(actor);
    // Offene Steigerungen zuerst weitergeben, sonst bekäme die neue Kopie sie später doppelt.
    reportPropagation(await propagateUnlocked(actor), { quiet: true });
    const state = getState(actor);
    baseId = baseId && state.versions[baseId] ? baseId : state.activeId;
    const base = state.versions[baseId];
    const snapshot = baseId === state.activeId || !base.snapshot ? captureOwnSnapshot(actor, base) : foundry.utils.deepClone(base.snapshot);
    apBonus = Number(apBonus) || 0;
    if (apBonus && Number.isFinite(foundry.utils.getProperty(snapshot.system, AP_PATH))) {
      foundry.utils.setProperty(snapshot.system, AP_PATH, foundry.utils.getProperty(snapshot.system, AP_PATH) + apBonus);
    }
    const newId = foundry.utils.randomID();
    const version = { id: newId, label: (label || "").trim() || t("NewVersion"), note: (note || "").trim(), parentId: baseId, createdAt: Date.now(), inherit: inherit !== false, base: trackState(snapshot), snapshot };
    await actor.update({ [`flags.${MODULE_ID}.versions.${newId}`]: version });
    return newId;
  });
  if (id && activate) await switchVersion(actor, id, { updateTokens, keepLook });
  return id;
}

/**
 * Wechselt die aktive Version: sichert den aktuellen Stand und spielt den Snapshot der Zielversion ein.
 */
export async function switchVersion(actor, targetId, { updateTokens = false, keepLook = false } = {}) {
  // updateTokens: true = alle Szenen, "scene" = nur die angezeigte Szene, Array von Token-UUIDs = genau diese,
  //               false = Tokens belassen
  // keepLook: Name, Porträt und Prototyp-Token bleiben, wie sie gerade sind; das Aussehen der Zielversion
  //           wird vorgemerkt und lässt sich später mit applyLook() anwenden.
  if (!can("switch", actor)) return void ui.notifications.warn(t("NoPermission"));
  // Ist das Aussehen einer höheren Rolle vorbehalten, bleibt es für alle anderen immer stehen.
  if (lookReserved(actor)) {
    updateTokens = false;
    keepLook = true;
  }
  return withLock(actor, async () => {
    await ensureState(actor);
    if (!getState(actor).versions[targetId]) return false;
    // Steigerungen der bisherigen Version an ihre Nachfolger weitergeben, bevor gewechselt wird.
    reportPropagation(await propagateUnlocked(actor), { quiet: true });
    const state = getState(actor);
    const target = state.versions[targetId];
    if (targetId === state.activeId) return true;
    if (!target.snapshot) {
      ui.notifications.error(t("NoSnapshot"));
      return false;
    }
    const fromId = state.activeId;
    const snap = foundry.utils.deepClone(target.snapshot);
    const shown = captureSnapshot(actor);
    const out = captureOwnSnapshot(actor, state.versions[fromId]);
    applySync(state.sync, out.system, snap.system);
    let look = null;
    if (Array.isArray(updateTokens) && !updateTokens.length) updateTokens = false;
    if (keepLook && !updateTokens && (snap.name !== shown.name || snap.img !== shown.img || !sameData(snap.prototypeToken, shown.prototypeToken))) {
      const shownFrom = state.versions[fromId].look?.shownFrom ?? fromId;
      look = { name: snap.name, img: snap.img, prototypeToken: snap.prototypeToken, shownFrom, shown: { name: shown.name, img: shown.img, prototypeToken: shown.prototypeToken } };
      snap.name = shown.name;
      snap.img = shown.img;
      snap.prototypeToken = foundry.utils.deepClone(shown.prototypeToken);
    }
    snap.items = withoutOwnership(snap.items);
    // Die Steigerungssperre des Bogens ist ein Bedienzustand und kein Teil der Version: Sie bleibt beim
    // Wechsel, wie sie gerade ist. Sonst zeigte das Schloss im Bogen nach dem Wechsel den falschen Stand.
    if (out.system?.sheetLocked !== undefined && snap.system) snap.system.sheetLocked = foundry.utils.deepClone(out.system.sheetLocked);

    try {
      // 1) Aktuellen Stand sichern. Bis Schritt 3 existieren beide Snapshots, es geht also nichts verloren.
      const outPath = `flags.${MODULE_ID}.versions.${fromId}.snapshot`;
      if (state.versions[fromId].snapshot) await actor.update({ [outPath]: null }, { render: false });
      await actor.update({ [outPath]: out, [`flags.${MODULE_ID}.versions.${fromId}.look`]: null, [`flags.${MODULE_ID}.switching`]: targetId }, { render: false });

      // 2) Alles in EINEM Update einspielen: Kerndaten, Gegenstände und Effekte der Zielversion
      //    (vorhandene IDs werden überschrieben, fehlende angelegt) und Zielversion als aktiv markieren.
      //    So sieht DSA5 keinen halbfertigen Zwischenstand, aus dem es Zustände ableiten würde.
      const keepItems = new Set(snap.items.map((i) => i._id));
      const keepEffects = new Set(snap.effects.map((e) => e._id));
      await actor.update({
        name: snap.name,
        img: snap.img,
        system: snap.system,
        prototypeToken: snap.prototypeToken,
        items: snap.items,
        effects: snap.effects,
        flags: {
          ...(snap.flags ?? {}),
          [MODULE_ID]: { activeId: targetId, switching: null, versions: { [targetId]: { snapshot: null, look } } }
        }
      });

      // 3) Was nicht zur Zielversion gehört, entfernen.
      const staleItems = actor.items.filter((i) => !keepItems.has(i.id)).map((i) => i.id);
      if (staleItems.length) await actor.deleteEmbeddedDocuments("Item", staleItems);
      const staleEffects = () => actor.effects.filter((e) => !keepEffects.has(e.id)).map((e) => e.id);
      if (staleEffects().length) await actor.deleteEmbeddedDocuments("ActiveEffect", staleEffects());

      // 4) DSA5 leitet Zustände (Schmerz, Belastung …) zeitversetzt neu ab; was dabei aus dem
      //    kurzen Mischzustand entstanden ist, wird nach einer Atempause wieder entfernt.
      await new Promise((resolve) => setTimeout(resolve, 600));
      const late = staleEffects().filter((id) => actor.effects.has(id));
      if (late.length) await actor.deleteEmbeddedDocuments("ActiveEffect", late).catch(() => {});
    } catch (err) {
      console.error(`${MODULE_ID} | switch failed`, err);
      ui.notifications.error(t("SwitchFailed"), { permanent: true });
      return false;
    }

    if (updateTokens) await updatePlacedTokens(actor, tokenScope(updateTokens));
    await refreshDisplays(actor);
    ui.notifications.info(t("Switched", { name: actor.name, label: target.label }));
    return true;
  });
}

/**
 * Stößt nach einem Wechsel alle Anzeigen noch einmal an. Während des Wechsels zeichnen sich Bogen und
 * DSA5-Schnellleiste dutzendfach neu und können dabei auf einem Zwischenstand stehen bleiben; eine letzte,
 * inhaltlich leere Änderung am Actor lässt sie auf allen verbundenen Rechnern den Endstand zeigen.
 */
async function refreshDisplays(actor) {
  try {
    await new Promise((resolve) => setTimeout(resolve, 250));
    await actor.update({ [`flags.${MODULE_ID}.refreshed`]: Date.now() });
  } catch (err) {
    console.warn(`${MODULE_ID} | refresh failed`, err);
  }
}

const tokenScope = (updateTokens) => ({ currentSceneOnly: updateTokens === "scene", only: Array.isArray(updateTokens) ? updateTokens : null });

/**
 * Verknüpfte, bereits platzierte Tokens des Actors.
 * @param {Actor} actor
 * @param {{currentSceneOnly?: boolean, only?: string[]|null}} [options]  Nur Tokens der gerade angezeigten
 *   Szene bzw. nur die Tokens mit diesen UUIDs
 */
export function getLinkedTokens(actor, { currentSceneOnly = false, only = null } = {}) {
  try {
    const sceneId = currentSceneOnly ? (canvas?.scene?.id ?? null) : null;
    if (currentSceneOnly && !sceneId) return [];
    return actor
      .getDependentTokens({ linked: true })
      .filter((tk) => tk.id && tk.parent && tk.actorLink && tk.canUserModify(game.user, "update"))
      .filter((tk) => !currentSceneOnly || tk.parent.id === sceneId)
      .filter((tk) => !only || only.includes(tk.uuid));
  } catch (err) {
    return [];
  }
}

/**
 * Überträgt das Prototyp-Token der aktiven Version auf die platzierten, verknüpften Tokens –
 * auf allen Szenen oder nur auf der gerade angezeigten.
 */
export async function updatePlacedTokens(actor, { currentSceneOnly = false, only = null } = {}) {
  const proto = actor.prototypeToken.toObject();
  for (const key of ["actorLink", "randomImg", "appendNumber", "prependAdjective", "flags", "delta", "x", "y", "elevation", "rotation", "hidden", "sort"]) delete proto[key];
  const byScene = new Map();
  for (const token of getLinkedTokens(actor, { currentSceneOnly, only })) {
    if (!token.parent) continue;
    if (!byScene.has(token.parent)) byScene.set(token.parent, []);
    byScene.get(token.parent).push({ _id: token.id, ...foundry.utils.deepClone(proto) });
  }
  for (const [scene, updates] of byScene) {
    try {
      await scene.updateEmbeddedDocuments("Token", updates);
    } catch (err) {
      console.warn(`${MODULE_ID} | token update failed on scene ${scene.name}`, err);
    }
  }
}

/** Ob die aktive Version noch das Aussehen einer anderen Version trägt. */
export function hasPendingLook(actor) {
  const state = getState(actor);
  return !!state.versions[state.activeId]?.look;
}

/**
 * Aussehen der aktiven Version: ob noch ein fremdes gezeigt wird, von welcher Version es stammt und
 * welches Token-Bild eigentlich zur aktiven Version gehört.
 */
export function lookInfo(actor) {
  const state = getState(actor);
  const look = state.versions[state.activeId]?.look ?? null;
  return {
    pending: !!look,
    fromLabel: look ? (state.versions[look.shownFrom]?.label ?? null) : null,
    ownTokenSrc: (look?.prototypeToken ?? actor.prototypeToken)?.texture?.src ?? null
  };
}

/** Platzierte, verknüpfte Tokens, die ein anderes Bild zeigen als das gerade gültige Prototyp-Token. */
export function getStaleTokens(actor) {
  const src = actor.prototypeToken?.texture?.src;
  if (!src || actor.prototypeToken.randomImg) return [];
  return getLinkedTokens(actor).filter((tk) => tk.texture?.src !== src);
}

/**
 * Ob das Aussehen für den aktuellen Nutzer gesperrt ist: Einstellung "Aussehen wechselt mit" steht auf
 * "nur wer es darf" und der Nutzer darf keinen der beiden Token-Knöpfe sehen.
 */
export function lookReserved(actor) {
  return game.settings.get(MODULE_ID, "lookMode") === "role" && !canChangeLook(actor);
}

/** Sucht eine Version anhand ihrer Bezeichnung (ohne Beachtung von Groß-/Kleinschreibung). */
export function findVersionByLabel(actor, label) {
  const wanted = String(label ?? "").trim().toLowerCase();
  if (!wanted) return null;
  return Object.values(getState(actor).versions).find((v) => String(v.label).trim().toLowerCase() === wanted) ?? null;
}

/** Wer das Aussehen ändern darf: alle, die mindestens einen der beiden Token-Knöpfe sehen. */
export function canChangeLook(actor) {
  if (!actor?.isOwner) return false;
  return game.user.role >= Math.min(game.settings.get(MODULE_ID, "roleTokenAll"), game.settings.get(MODULE_ID, "roleTokenScene"));
}

/**
 * Wendet das vorgemerkte Aussehen der aktiven Version an (Name, Porträt und Prototyp-Token) und
 * aktualisiert auf Wunsch die platzierten Tokens.
 * @param {Actor} actor
 * @param {{updateTokens?: boolean|"scene"|string[]}} [options]  true = alle Szenen, "scene" = nur die
 *   angezeigte, Array von Token-UUIDs = genau diese
 */
export async function applyLook(actor, { updateTokens = true } = {}) {
  if (!canChangeLook(actor)) return void ui.notifications.warn(t("NoPermission"));
  return withLock(actor, async () => {
    const state = getState(actor);
    const version = state.versions[state.activeId];
    if (!state.persisted || !version) return false;
    if (version.look) {
      const own = captureOwnSnapshot(actor, version);
      await actor.update({ name: own.name, img: own.img, prototypeToken: own.prototypeToken, [`flags.${MODULE_ID}.versions.${version.id}.look`]: null });
    }
    if (Array.isArray(updateTokens) ? updateTokens.length : updateTokens) await updatePlacedTokens(actor, tokenScope(updateTokens));
    await refreshDisplays(actor);
    ui.notifications.info(t("LookApplied", { name: actor.name, label: version.label }));
    return true;
  });
}

/** Ändert Bezeichnung und Zeitangabe einer Version. */
export async function editVersion(actor, id, { label, note }) {
  if (!can("create", actor)) return void ui.notifications.warn(t("NoPermission"));
  const state = await ensureState(actor);
  if (!state.versions[id]) return;
  await actor.update({
    [`flags.${MODULE_ID}.versions.${id}.label`]: (label || "").trim() || state.versions[id].label,
    [`flags.${MODULE_ID}.versions.${id}.note`]: (note || "").trim()
  });
}

/** Löscht eine inaktive Version; abgeleitete Versionen hängen danach an deren Basis. */
export async function deleteVersion(actor, id) {
  if (!can("delete", actor)) return void ui.notifications.warn(t("NoPermission"));
  return withLock(actor, async () => {
    const state = getState(actor);
    const version = state.versions[id];
    if (!state.persisted || !version) return false;
    if (id === state.activeId) {
      ui.notifications.warn(t("CannotDeleteActive"));
      return false;
    }
    const reparent = {};
    for (const v of Object.values(state.versions)) {
      if (v.parentId === id) reparent[`flags.${MODULE_ID}.versions.${v.id}.parentId`] = version.parentId ?? null;
    }
    if (Object.keys(reparent).length) await actor.update(reparent, { render: false });
    await actor.unsetFlag(MODULE_ID, `versions.${id}`);
    return true;
  });
}

/** Schaltet die Kopplung einer Stammdaten-Gruppe ein oder aus. */
export async function setSync(actor, group, enabled) {
  if (!can("create", actor) || !(group in SYNC_FIELDS)) return;
  await ensureState(actor);
  await actor.update({ [`flags.${MODULE_ID}.sync.${group}`]: !!enabled });
}

/** Zieht eine Version als eigenständigen Actor heraus (z. B. wenn zwei Versionen gleichzeitig auftreten). */
export async function extractVersion(actor, id) {
  if (!can("create", actor) || !game.user.can("ACTOR_CREATE")) return void ui.notifications.warn(t("NoPermission"));
  const state = getState(actor);
  const version = state.versions[id];
  if (!version) return null;
  const snap = id === state.activeId || !version.snapshot ? captureOwnSnapshot(actor, version) : foundry.utils.deepClone(version.snapshot);
  const data = {
    name: `${snap.name} (${version.label})`,
    type: actor.type,
    img: snap.img,
    system: snap.system,
    prototypeToken: { ...snap.prototypeToken, name: `${snap.prototypeToken?.name ?? snap.name} (${version.label})` },
    items: snap.items,
    effects: snap.effects,
    folder: actor.folder?.id ?? null,
    ownership: foundry.utils.deepClone(actor.ownership),
    flags: { ...(snap.flags ?? {}), [MODULE_ID]: { extractedFrom: { actorId: actor.id, versionId: id, label: version.label } } }
  };
  const [created] = await ActorBase().createDocuments([data], { keepEmbeddedIds: true });
  if (created) ui.notifications.info(t("Extracted", { name: created.name }));
  return created ?? null;
}
