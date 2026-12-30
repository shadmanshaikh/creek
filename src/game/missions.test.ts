import assert from "node:assert/strict";
import { test } from "node:test";
import { brief, complete, current, missions } from "./missions.ts";
import { parse } from "./save.ts";

test("missions are played in order, pay once and end", () => {
  const save = parse(null);
  assert.equal(complete(save, "race"), "", "a later mission cannot be finished early");
  for (const { id, reward } of missions) {
    const before = save.wallet;
    assert.equal(current(save)?.id, id);
    assert.ok(brief(save) && complete(save, id));
    assert.equal(save.wallet, before + reward);
    assert.equal(complete(save, id), "");
    assert.equal(save.wallet, before + reward);
  }
  assert.equal(current(save), undefined);
  assert.equal(brief(save), "");
});

test("a mission asks for the vehicle it needs until it is owned", () => {
  const save = { ...parse(null), mission: 3 };
  assert.match(brief(save), /First buy the jet booster \(400 Dhs\)/);
  save.owned = ["jet"];
  assert.doesNotMatch(brief(save), /buy/);
});
