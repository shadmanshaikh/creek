import assert from "node:assert/strict";
import { test } from "node:test";
import { groundAt, places, piers, type P } from "./map.ts";
import { parse } from "./save.ts";
import { coins, course, doors, kitchen, litter, open, photos, tipTime } from "./spots.ts";

const G = 4; // walking grid, metres
/** Walking distance from `from` to every grid point within `reach` metres. */
function walk(from: P, reach: number) {
  const seen = new Map<string, number>(), ok = new Map<string, boolean>(), free = (i: number, j: number) => {
    const k = `${i},${j}`;
    return ok.get(k) ?? (ok.set(k, open([i * G, j * G])), ok.get(k)!);
  };
  const s = [Math.round(from[0] / G), Math.round(from[1] / G)];
  let edge: [number, number, number][] = [[s[0], s[1], 0]];
  seen.set(s.join(), 0);
  while (edge.length) {
    const next: typeof edge = [];
    for (const [i, j, d] of edge) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = i + a, z = j + b, k = `${x},${z}`, l = d + Math.hypot(a, b) * G;
      if (l >= (seen.get(k) ?? Infinity) || Math.hypot(x * G - from[0], z * G - from[1]) > reach || !free(x, z) || !free(i + a, j) || !free(i, j + b)) continue;
      if (Math.abs(groundAt([x * G, z * G])! - groundAt([i * G, j * G])!) > 1.5) continue;
      seen.set(k, l);
      next.push([x, z, l]);
    }
    edge = next;
  }
  return ([x, z]: P) => Math.min(...[-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => seen.get(`${Math.round(x / G) + a},${Math.round(z / G) + b}`) ?? Infinity)));
}

test("everything that pays can be walked to, and tips can be earned at running speed", () => {
  const island = walk(kitchen, 1100), jadaf = walk(places[0].at, 260);
  for (const p of [...coins, ...litter, ...course, ...photos.map(q => q.at)]) assert.ok(Math.min(island(p), jadaf(p)) < Infinity, `unreachable: ${p}`);
  assert.ok(coins.filter(p => jadaf(p) < Infinity).length >= 4, "a broke player at Al Jadaf can earn the fare");
  assert.ok(doors.length >= 10 && litter.length >= 8);
  for (const d of doors) assert.ok(island(d) / 14 < tipTime(d), `tip impossible: ${d}, ${island(d)} m in ${tipTime(d)} s`);
  for (const { at } of photos) for (const q of piers) assert.ok(Math.hypot(at[0] - q.b[0], at[1] - q.b[1]) > 12, "E would also board the abra");
});

test("saved progress loads, and damaged or forged data starts fresh", () => {
  assert.deepEqual(parse('{"wallet":42,"owned":["car","tank"],"photos":["park"]}'), { wallet: 42, owned: ["car"], photos: ["park"] });
  for (const bad of [null, "", "null", "{", '{"wallet":-5,"owned":[],"photos":[]}', '{"wallet":"9","owned":[],"photos":[]}', '{"wallet":5}']) assert.equal(parse(bad).wallet, 10);
});
