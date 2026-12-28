import assert from "node:assert/strict";
import { test } from "node:test";
import { items } from "./items.ts";
import { stick, touchHint } from "./touch.ts";

test("the stick walks in eight directions and runs at the rim", () => {
  assert.deepEqual(stick(0.1, 0.1), []);
  assert.deepEqual(stick(0.1, -0.6), ["KeyW"]);
  assert.deepEqual(stick(-0.5, 0.5), ["KeyA", "KeyS"]);
  assert.deepEqual(stick(1.4, 0), ["KeyD", "ShiftLeft"]);
});
test("hints name the on-screen buttons", () => {
  assert.equal(touchHint("Press E to pick up litter (2 Dhs)"), "Tap here to pick up litter (2 Dhs)");
  assert.equal(touchHint("Press Esc, then click Shop"), "Tap Shop");
  assert.equal(touchHint("Jet fuel: 50% (hold Space)"), "Jet fuel: 50% (hold Up)");
  assert.equal(touchHint("Press J, hold Space"), "Pause, then tap Jet, hold Up");
  for (const { use } of items) assert.doesNotMatch(touchHint(use), /Press|Space/);
});
