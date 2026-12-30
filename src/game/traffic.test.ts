import assert from "node:assert/strict";
import { test } from "node:test";
import { ring, type P } from "./map.ts";
import { createPolice, kerbside, loops, rules } from "./traffic.ts";

const heading = (a: P, b: P) => Math.atan2(a[1] - b[1], b[0] - a[0]);
const i = 40, [a, b] = [ring.pts[i], ring.pts[i + 1]], ahead = heading(a, b), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
const beside = (off: number): P => [a[0] - ((b[1] - a[1]) / l) * off, a[1] + ((b[0] - a[0]) / l) * off];
const drive = (wallet: number, seconds: number, off: number, speed: number, hit: "car" | "person" | null = null, racing = false) => {
  const save = { wallet, owned: [], photos: [], mission: 0, tour: [] }, police = createPolice(save);
  for (let t = 0; t < seconds; t += 0.05) police.update(0.05, beside(off), { heading: ahead, speed }, hit, racing);
  return { left: save.wallet, police };
};

test("lawful driving is free, and each broken rule costs its fine once per 10 s", () => {
  assert.equal(drive(500, 20, 5, 16).left, 500);
  assert.equal(drive(500, 5, 5, 25).left, 480, "speeding");
  assert.equal(drive(500, 2, 5, 25).left, 500, "a moment over the limit");
  assert.equal(drive(500, 5, -5, 12).left, 470, "wrong side");
  assert.equal(drive(500, 12.5, 5, 25).left, 480);
  assert.equal(drive(500, 14, 5, 25).left, 460);
  assert.equal(drive(500, 1, 5, 10, "car").left, 460);
  assert.equal(drive(500, 1, 5, 10, "person").left, 450);
  assert.equal(drive(500, 5, -5, 30, "car", true).left, 500, "a race");
  assert.equal(drive(500, 1, 5, 10, "person", true).left, 450, "people count in a race too");
});

test("a fine never takes more than the wallet holds, and nobody on foot is fined", () => {
  const { left, police } = drive(7, 5, 5, 30);
  assert.equal(left, 0);
  assert.match(police.message, /^-7 Dhs/);
  assert.equal(drive(0, 5, 5, 30).left, 0);
  const save = { wallet: 50, owned: [], photos: [], mission: 0, tour: [] }, p = createPolice(save);
  for (let t = 0; t < 10; t += 0.05) p.update(0.05, beside(-5), null, "car");
  assert.equal(save.wallet, 50);
});

test("street traffic keeps right and parked cars leave the lanes free", () => {
  assert.ok(loops.length > 100 && kerbside.length > 300, `${loops.length} loops, ${kerbside.length} parked`);
  let wrong = 0, all = 0;
  for (const { route: { pts } } of loops)
    for (let k = 0; k < pts.length; k += 5) {
      all++;
      if (rules(pts[k], heading(pts[k], pts[(k + 1) % pts.length])).wrong) wrong++;
    }
  assert.ok(wrong / all < 0.01, `${wrong} of ${all} on the wrong side`);
  for (const { route: { pts } } of loops) for (const [x, z] of pts) for (const { p } of kerbside) assert.ok(Math.abs(p[0] - x) > 2 || Math.abs(p[1] - z) > 2 || Math.hypot(p[0] - x, p[1] - z) > 1.9);
});
