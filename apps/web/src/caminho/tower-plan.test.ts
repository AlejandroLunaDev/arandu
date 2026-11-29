import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { seeded, towerPlan } from "./tower-plan.ts";

describe("towerPlan", () => {
  it("gives each chapter a storey under its chalkboard's", () =>
    assert.deepEqual(towerPlan(1), [{ title: 0 }, { chapter: 0 }, { end: true }]));

  it("puts a special lesson on its own storey after every second chapter", () =>
    assert.deepEqual(towerPlan(5), [
      { title: 0 },
      { chapter: 0 },
      { title: 1 },
      { chapter: 1 },
      { special: 2 },
      { title: 2 },
      { chapter: 2 },
      { title: 3 },
      { chapter: 3 },
      { special: 4 },
      { title: 4 },
      { chapter: 4 },
      { end: true },
    ]));

  it("ends on the foot, after the last chapter and never a special lesson", () =>
    assert.deepEqual(towerPlan(2).slice(-2), [{ chapter: 1 }, { end: true }]));

  it("is empty with no chapters", () => assert.deepEqual(towerPlan(0), []));
});

describe("seeded", () => {
  it("repeats for the same seed and differs for another", () => {
    const a = seeded(7);
    const b = seeded(7);
    const c = seeded(8);
    const first = a();
    assert.equal(first, b());
    assert.notEqual(first, c());
    assert.ok(first >= 0 && first < 1);
  });
});
