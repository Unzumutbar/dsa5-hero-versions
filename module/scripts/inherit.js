/**
 * Vererbung von Steigerungen zwischen Versionen.
 *
 * Reine Funktionen ohne Foundry-Abhängigkeit: Aus einem Actor-Stand wird der "Steigerungsstand"
 * (Eigenschaften, Punkte-Zukäufe, AP, Talente, Kampftechniken, Zauber, Sonderfertigkeiten,
 * Vor- und Nachteile) herausgezogen, mit dem Stand beim letzten Weitergeben verglichen und die
 * Differenz auf abgeleitete Versionen aufaddiert.
 */

/** Item-Typen, deren Hinzukommen, Wegfallen und Stufen vererbt werden. */
export const TRACKED_TYPES = new Set([
  "skill",
  "combatskill",
  "spell",
  "liturgy",
  "ritual",
  "ceremony",
  "blessing",
  "magictrick",
  "spellextension",
  "specialability",
  "advantage",
  "disadvantage"
]);

/** Typen, bei denen ein zweites Exemplar gleichen Namens ein Doppelkauf wäre. */
const UNIQUE_BY_NAME = TRACKED_TYPES;

const AP_TOTAL = "details.experience.total";
const AP_SPENT = "details.experience.spent";
/** Punkte-Zukäufe, die nach Steigerungsfaktor D abgerechnet werden. */
const POINT_KEYS = new Set(["wounds", "astralenergy", "karmaenergy"]);

const isNum = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
const num = (value) => (isNum(value) ? Number(value) : null);

function getPath(object, path) {
  return path.split(".").reduce((node, key) => (node === null || node === undefined ? undefined : node[key]), object);
}

function setPath(object, path, value) {
  const keys = path.split(".");
  let node = object;
  for (const key of keys.slice(0, -1)) {
    if (node[key] === null || typeof node[key] !== "object") node[key] = {};
    node = node[key];
  }
  node[keys.at(-1)] = value;
}

/**
 * Zieht den Steigerungsstand aus Actor-Daten.
 * Arrays statt Objekte, damit Foundry sie beim Speichern komplett ersetzt statt zusammenzuführen.
 * @param {{system: object, items: object[]}} data
 * @returns {{sys: Array<[string, number]>, items: Array<[string, string, string, number|null, number|null]>}}
 */
export function trackState(data) {
  const system = data?.system ?? {};
  const sys = [];
  for (const [key, value] of Object.entries(system.characteristics ?? {})) {
    if (isNum(value?.advances)) sys.push([`characteristics.${key}.advances`, Number(value.advances)]);
  }
  for (const [key, value] of Object.entries(system.status ?? {})) {
    for (const field of ["advances", "rebuy"]) {
      if (isNum(value?.[field])) sys.push([`status.${key}.${field}`, Number(value[field])]);
    }
  }
  for (const path of [AP_TOTAL, AP_SPENT]) {
    const value = getPath(system, path);
    if (isNum(value)) sys.push([path, Number(value)]);
  }
  const items = [];
  for (const item of data?.items ?? []) {
    if (!TRACKED_TYPES.has(item.type)) continue;
    items.push([item._id, item.type, item.name, num(item.system?.talentValue?.value), num(item.system?.step?.value)]);
  }
  return {sys, items};
}

/**
 * Differenz zwischen dem Stand beim letzten Weitergeben und dem aktuellen Stand.
 */
export function diffState(base, current) {
  const sys = [];
  const baseSys = new Map(base?.sys ?? []);
  for (const [path, value] of current.sys) {
    const delta = value - (baseSys.get(path) ?? value);
    if (delta) sys.push([path, delta]);
  }
  const baseItems = new Map((base?.items ?? []).map((entry) => [entry[0], entry]));
  const currentItems = new Map(current.items.map((entry) => [entry[0], entry]));
  const added = [];
  const changed = [];
  for (const [id, entry] of currentItems) {
    const before = baseItems.get(id);
    if (!before) {
      added.push(id);
      continue;
    }
    const talent = entry[3] !== null && before[3] !== null ? entry[3] - before[3] : 0;
    const step = entry[4] !== null && before[4] !== null ? entry[4] - before[4] : 0;
    if (talent || step) changed.push({id, talent, step, fromTalent: before[3]});
  }
  const removed = [...baseItems.keys()].filter((id) => !currentItems.has(id));
  return {sys, added, removed, changed, empty: !sys.length && !added.length && !removed.length && !changed.length};
}

/** AP-Kosten, um einen Wert von `from` auf `to` zu bringen (negativ beim Senken). */
export function costRange(costs, category, from, to) {
  const table = costs?.[category];
  if (!Array.isArray(table) || !table.length || !isNum(from) || !isNum(to)) return null;
  const at = (level) => table[Math.min(Math.max(level, 0), table.length - 1)];
  let sum = 0;
  for (let level = from + 1; level <= to; level++) sum += at(level);
  for (let level = from; level > to; level--) sum -= at(level);
  return sum;
}

/**
 * Wendet eine Differenz auf eine abgeleitete Version an (verändert `target` und `targetBase`).
 *
 * Werte werden aufaddiert. Weil dieselbe Steigerung auf höherem Niveau mehr kostet, wird die
 * AP-Ausgabe der Zielversion um die Kostendifferenz korrigiert.
 *
 * @param {object} options
 * @param {ReturnType<typeof diffState>} options.delta
 * @param {{system: object, items: object[]}} options.source  Aktueller Stand der Quellversion
 * @param {{system: object, items: object[]}} options.target  Snapshot der Zielversion
 * @param {ReturnType<typeof trackState>} options.targetBase  Vererbungsstand der Zielversion
 * @param {Record<string, number[]>} [options.costs]          DSA5-Steigerungskosten (A–E)
 * @returns {{warnings: Array<{kind: string, name: string}>, correction: number}}
 */
export function applyDelta({delta, source, target, targetBase, costs}) {
  const warnings = [];
  let correction = 0;
  const baseSys = new Map(targetBase.sys);
  const correct = (category, sourceFrom, sourceTo, targetFrom, targetTo) => {
    const paid = costRange(costs, category, sourceFrom, sourceTo);
    const due = costRange(costs, category, targetFrom, targetTo);
    if (paid !== null && due !== null) correction += due - paid;
  };

  // Eigenschaften, Punkte-Zukäufe und Gesamt-AP
  let spentDelta = 0;
  for (const [path, change] of delta.sys) {
    if (path === AP_SPENT) {
      spentDelta = change;
      continue;
    }
    const before = num(getPath(target.system, path));
    if (before === null) continue;
    const after = path === AP_TOTAL ? before + change : Math.max(0, before + change);
    const applied = after - before;
    setPath(target.system, path, after);
    if (baseSys.has(path)) baseSys.set(path, baseSys.get(path) + applied);

    const [group, key, field] = path.split(".");
    if (field !== "advances") continue;
    const sourceNow = num(getPath(source.system, path));
    if (sourceNow === null) continue;
    if (group === "characteristics") {
      const sourceInitial = num(source.system.characteristics?.[key]?.initial) ?? 0;
      const targetInitial = num(target.system.characteristics?.[key]?.initial) ?? 0;
      correct("E", sourceInitial + sourceNow - change, sourceInitial + sourceNow, targetInitial + before, targetInitial + after);
    } else if (group === "status" && POINT_KEYS.has(key)) {
      correct("D", sourceNow - change, sourceNow, before, after);
    }
  }

  // Gegenstände: weggefallen, geändert, hinzugekommen
  const sourceItems = new Map((source.items ?? []).map((item) => [item._id, item]));
  const baseItems = new Map(targetBase.items.map((entry) => [entry[0], entry]));

  if (delta.removed.length) {
    const removed = new Set(delta.removed);
    target.items = target.items.filter((item) => !removed.has(item._id));
    for (const id of removed) baseItems.delete(id);
  }
  const targetItems = new Map(target.items.map((item) => [item._id, item]));

  for (const change of delta.changed) {
    const item = targetItems.get(change.id);
    if (!item) continue;
    const entry = baseItems.get(change.id);
    if (change.talent && isNum(item.system?.talentValue?.value)) {
      const before = Number(item.system.talentValue.value);
      const after = Math.max(0, before + change.talent);
      item.system.talentValue.value = after;
      if (entry && entry[3] !== null) entry[3] += after - before;
      const sourceItem = sourceItems.get(change.id);
      const category = item.system?.StF?.value;
      if (sourceItem && category) correct(category, change.fromTalent, change.fromTalent + change.talent, before, after);
    }
    if (change.step && isNum(item.system?.step?.value)) {
      const before = Number(item.system.step.value);
      const after = Math.max(1, before + change.step);
      item.system.step.value = after;
      if (entry && entry[4] !== null) entry[4] += after - before;
    }
  }

  for (const id of delta.added) {
    const item = sourceItems.get(id);
    if (!item || targetItems.has(id)) continue;
    const twin = UNIQUE_BY_NAME.has(item.type) && target.items.find((other) => other.type === item.type && other.name === item.name);
    if (twin) {
      warnings.push({kind: "duplicate", name: item.name});
      continue;
    }
    const copy = structuredClone(item);
    target.items.push(copy);
    baseItems.set(id, [id, item.type, item.name, num(item.system?.talentValue?.value), num(item.system?.step?.value)]);
  }

  // AP-Ausgabe: was die Quellversion bezahlt hat, plus Kostendifferenz durch das andere Niveau
  const spent = num(getPath(target.system, AP_SPENT));
  if (spent !== null && (spentDelta || correction)) {
    setPath(target.system, AP_SPENT, spent + spentDelta + correction);
    if (baseSys.has(AP_SPENT)) baseSys.set(AP_SPENT, baseSys.get(AP_SPENT) + spentDelta + correction);
  }

  targetBase.sys = [...baseSys];
  targetBase.items = [...baseItems.values()];
  return {warnings, correction};
}

/**
 * Alle Versionen, die Änderungen von `rootId` erben: Nachfolger mit eingeschalteter Vererbung,
 * rekursiv. Ein unabhängiger Nachfolger unterbricht die Kette auch für seine eigenen Nachfolger.
 */
export function inheritors(versions, rootId) {
  const result = [];
  const walk = (parentId) => {
    for (const version of Object.values(versions)) {
      if (version.parentId !== parentId || version.inherit === false) continue;
      result.push(version);
      walk(version.id);
    }
  };
  walk(rootId);
  return result;
}
