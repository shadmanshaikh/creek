import assert from "node:assert/strict";
import { test } from "node:test";
import { cheat, items, purchase } from "./items.ts";

test("buying takes the exact price once and never overdraws", () => {
  const { price, id } = items[0];
  assert.deepEqual(purchase(0, price, []), { wallet: 0, owned: [id] });
  assert.equal(purchase(0, price - 1, []), null);
  assert.equal(purchase(0, 9999, [id]), null);
  for (const i of [-1, items.length, NaN]) assert.equal(purchase(i, 9999, []), null);
});
test("cheat codes ignore case and spaces, and unknown ones do nothing", () => {
  assert.deepEqual(cheat(" money ", 10, ["car"]), { wallet: 1010, owned: ["car"] });
  assert.deepEqual(cheat("GARAGE", 10, ["car"]), { wallet: 10, owned: items.map(i => i.id) });
  for (const code of ["", "cash", "constructor"]) assert.equal(cheat(code, 10, []), null);
});
