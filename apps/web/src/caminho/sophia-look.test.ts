import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sophiaLook } from "./sophia-look.ts";

describe("sophiaLook", () => {
  it("dresses her for the career and gives each chapter the next thing of its area", () => {
    assert.deepEqual(sophiaLook("arquitetura-e-urbanismo", 0), { wear: ["hard_hat"], item: "KitMaquette" });
    assert.deepEqual(sophiaLook("arquitetura-e-urbanismo", 1), { wear: ["hard_hat"], item: "KitBuilding" });
    assert.equal(sophiaLook("arquitetura-e-urbanismo", 3).item, "KitMaquette");
  });

  it("takes the narrower area first", () => {
    assert.equal(sophiaLook("odontologia", 0).item, "KitTooth");
    assert.equal(sophiaLook("medicina-veterinaria", 0).item, "KitBone");
    assert.equal(sophiaLook("engenharia-de-computacao", 0).item, "KitLaptop");
    assert.equal(sophiaLook("engenharia-civil", 0).item, "KitMaquette");
    assert.deepEqual(sophiaLook("direito", 0).wear, ["gown"]);
  });

  it("has her read for any other career, or none", () => {
    assert.deepEqual(sophiaLook("teologia", 0), { wear: [], item: "KitBooks" });
    assert.deepEqual(sophiaLook(null, 2), { wear: [], item: "KitBooks" });
  });
});
