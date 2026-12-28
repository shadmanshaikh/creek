import assert from "node:assert/strict";
import { test } from "node:test";
import { items, purchase } from "./items.ts";

test("buying takes the exact price once and never overdraws", () => {
  const { price, id } = items[0];
  assert.deepEqual(purchase(0, price, []), { wallet: 0, owned: [id] });
  assert.equal(purchase(0, price - 1, []), null);
  assert.equal(purchase(0, 9999, [id]), null);
  for (const i of [-1, items.length, NaN]) assert.equal(purchase(i, 9999, []), null);
});
