import assert from "node:assert/strict";
import { test } from "node:test";
import { daylight } from "./daylight.ts";

test("the look changes smoothly around the clock", () => {
  const flat = (h: number) => { const { colours, light, ambient, lit, stars, water } = daylight(h); return [...colours.flat(), light, ambient, lit, stars, water]; };
  for (let m = 0; m < 1440; m++) {
    const a = flat(m / 60), b = flat(((m + 1) % 1440) / 60);
    a.forEach((v, i) => assert.ok(v >= 0 && Math.abs(v - b[i]) < 0.1, `minute ${m}, value ${i}`));
  }
});
test("sun and moon swap unseen", () => {
  for (const h of [5.5, 18.5]) {
    const { sun, colours, light } = daylight(h);
    assert.ok(sun[1] < 0 && daylight(h - 0.001).sun[1] < 0 && light === 0);
    assert.deepEqual([colours[0], colours[2]], [colours[1], colours[3]]);
  }
});
test("the sun rises in the east, stands high at noon and sets in the west", () => {
  assert.ok(daylight(6.25).sun[0] > 0.9 && daylight(12).sun[1] > 0.9 && daylight(17.45).sun[0] < -0.9);
  assert.ok(daylight(0).sun[1] > 0.9, "moon at midnight");
});
