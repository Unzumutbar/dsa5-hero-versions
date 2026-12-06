import assert from "node:assert/strict";
import {test} from "node:test";
import {applyDelta, costRange, diffState, inheritors, trackState} from "../module/scripts/inherit.js";

const costs = {
  A: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  B: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28],
  D: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56],
  E: [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180]
};

const skill = (id, name, value, StF = "B") => ({_id: id, type: "combatskill", name, system: {talentValue: {value}, StF: {value: StF}}});
const ability = (id, name, step = 1, type = "specialability") => ({_id: id, type, name, system: {step: {value: step}}});

function hero() {
  return {
    system: {
      characteristics: {mu: {initial: 12, advances: 2}, kl: {initial: 10, advances: 0}},
      status: {wounds: {advances: 1, value: 30}, astralenergy: {advances: 0}},
      details: {experience: {total: 1000, spent: 100}}
    },
    items: [
      skill("sw", "Schwerter", 8),
      ability("adv", "Zäher Hund", 1, "advantage"),
      {_id: "eq", type: "equipment", name: "Seil", system: {quantity: {value: 1}}}
    ]
  };
}

const clone = (value) => structuredClone(value);
const find = (data, id) => data.items.find((item) => item._id === id);

test("costRange summiert Steigerungs- und Rückerstattungskosten", () => {
  assert.equal(costRange(costs, "B", 8, 10), 4);
  assert.equal(costRange(costs, "B", 12, 14), 10);
  assert.equal(costRange(costs, "B", 14, 12), -10);
  assert.equal(costRange(costs, "E", 14, 15), 30);
  assert.equal(costRange(costs, "X", 1, 2), null);
});

test("trackState erfasst nur Steigerungen", () => {
  const state = trackState(hero());
  assert.deepEqual(state.items.map((entry) => entry[0]), ["sw", "adv"]);
  assert.ok(state.sys.some(([path]) => path === "characteristics.mu.advances"));
  assert.ok(!state.sys.some(([path]) => path.endsWith(".value")));
});

test("Steigerung wird aufaddiert und die AP-Differenz des höheren Niveaus berechnet", () => {
  // Spätere Version hat Schwerter schon auf 12 gesteigert (8 AP).
  const later = hero();
  later.system.details.experience.total = 3000;
  find(later, "sw").system.talentValue.value = 12;
  later.system.details.experience.spent = 108;
  const laterBase = trackState(later);

  // Frühere Version steigert danach Schwerter 8 -> 10 (4 AP).
  const before = hero();
  const earlier = hero();
  find(earlier, "sw").system.talentValue.value = 10;
  earlier.system.details.experience.spent = 104;

  const delta = diffState(trackState(before), trackState(earlier));
  applyDelta({delta, source: earlier, target: later, targetBase: laterBase, costs});

  assert.equal(find(later, "sw").system.talentValue.value, 14);
  // 108 + 4 (bezahlt) + 6 (12->14 kostet 10 statt 4)
  assert.equal(later.system.details.experience.spent, 118);
  assert.equal(later.system.details.experience.total, 3000);
  // Der Vererbungsstand zieht mit, die geerbte Änderung gilt also nicht als eigene.
  assert.ok(diffState(laterBase, trackState(later)).empty);
});

test("Senken in der früheren Version senkt auch später und gibt AP frei", () => {
  const later = hero();
  find(later, "sw").system.talentValue.value = 14;
  later.system.details.experience.spent = 118;
  const laterBase = trackState(later);

  const before = hero();
  find(before, "sw").system.talentValue.value = 10;
  before.system.details.experience.spent = 104;
  const earlier = hero();

  const delta = diffState(trackState(before), trackState(earlier));
  applyDelta({delta, source: earlier, target: later, targetBase: laterBase, costs});
  assert.equal(find(later, "sw").system.talentValue.value, 12);
  assert.equal(later.system.details.experience.spent, 108);
});

test("Eigenschaften, Punkte und Gesamt-AP wandern mit Kostenkorrektur", () => {
  const later = hero();
  later.system.characteristics.mu.advances = 3; // MU 15
  const laterBase = trackState(later);

  const before = hero();
  const earlier = hero();
  earlier.system.characteristics.mu.advances = 3; // 14 -> 15: 15 AP
  earlier.system.status.wounds.advances = 2;
  earlier.system.details.experience.total = 1200;
  earlier.system.details.experience.spent = 100 + 15 + 4;

  const delta = diffState(trackState(before), trackState(earlier));
  applyDelta({delta, source: earlier, target: later, targetBase: laterBase, costs});
  assert.equal(later.system.characteristics.mu.advances, 4);
  assert.equal(later.system.status.wounds.advances, 2);
  assert.equal(later.system.status.wounds.value, 30);
  assert.equal(later.system.details.experience.total, 1200);
  // 100 + 19 bezahlt + 15 Differenz (15 -> 16 kostet 30 statt 15)
  assert.equal(later.system.details.experience.spent, 134);
});

test("Sonderfertigkeiten und Vorteile kommen dazu und fallen weg", () => {
  const later = hero();
  later.items.push(ability("own", "Finte"));
  const laterBase = trackState(later);

  const before = hero();
  const earlier = hero();
  earlier.items = earlier.items.filter((item) => item._id !== "adv");
  earlier.items.push(ability("new1", "Wuchtschlag"), ability("new2", "Finte"));
  earlier.items.push({_id: "eq2", type: "equipment", name: "Fackel", system: {}});

  const delta = diffState(trackState(before), trackState(earlier));
  const {warnings} = applyDelta({delta, source: earlier, target: later, targetBase: laterBase, costs});

  assert.ok(!find(later, "adv"), "weggefallener Vorteil wird entfernt");
  assert.ok(find(later, "new1"), "neue Sonderfertigkeit kommt dazu");
  assert.ok(!find(later, "new2"), "bereits vorhandene Sonderfertigkeit wird nicht verdoppelt");
  assert.ok(!find(later, "eq2"), "Ausrüstung wandert nicht");
  assert.ok(find(later, "eq"), "eigene Ausrüstung bleibt");
  assert.deepEqual(warnings, [{kind: "duplicate", name: "Finte"}]);
  assert.ok(diffState(laterBase, trackState(later)).empty);
});

test("Stufen von Sonderfertigkeiten werden aufaddiert, aber nie unter 1", () => {
  const later = hero();
  later.items.push(ability("sf", "Belastungsgewöhnung", 1));
  const laterBase = trackState(later);
  const before = hero();
  before.items.push(ability("sf", "Belastungsgewöhnung", 2));
  const earlier = hero();
  earlier.items.push(ability("sf", "Belastungsgewöhnung", 1));
  const delta = diffState(trackState(before), trackState(earlier));
  applyDelta({delta, source: earlier, target: later, targetBase: laterBase, costs});
  assert.equal(find(later, "sf").system.step.value, 1);
});

test("inheritors folgt dem Stammbaum und stoppt bei unabhängigen Versionen", () => {
  const versions = {
    a: {id: "a", parentId: null},
    b: {id: "b", parentId: "a"},
    c: {id: "c", parentId: "b"},
    d: {id: "d", parentId: "a", inherit: false},
    e: {id: "e", parentId: "d"}
  };
  assert.deepEqual(inheritors(versions, "a").map((v) => v.id), ["b", "c"]);
  assert.deepEqual(inheritors(versions, "d").map((v) => v.id), ["e"]);
});
