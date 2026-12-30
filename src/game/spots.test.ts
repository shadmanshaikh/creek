import assert from "node:assert/strict";
import { test } from "node:test";
import { groundAt, diner, places, piers, stalls, walks, type P } from "./map.ts";
import { parse } from "./save.ts";
import { chats, circuit, coins, counter, course, home, karak, litter, open, photos, tables, tipTime } from "./spots.ts";

const G = 4; // walking grid, metres
const heights = new Map<string, number | null>(); // null where nobody can stand; shared because looking it up is slow
/** Walking distance from `from` to every grid point within `reach` metres. */
function walk(from: P, reach: number) {
  const seen = new Map<string, number>(), height = (i: number, j: number) => {
    const k = `${i},${j}`, p: P = [i * G, j * G];
    if (!heights.has(k)) heights.set(k, open(p) ? groundAt(p) : null);
    return heights.get(k) ?? null;
  }, free = (i: number, j: number) => height(i, j) !== null;
  const s = [Math.round(from[0] / G), Math.round(from[1] / G)];
  let edge: [number, number, number][] = [[s[0], s[1], 0]];
  seen.set(s.join(), 0); // the start may round to a point inside the stall, so its height is looked up directly below
  while (edge.length) {
    const next: typeof edge = [];
    for (const [i, j, d] of edge) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = i + a, z = j + b, k = `${x},${z}`, l = d + Math.hypot(a, b) * G;
      if (l >= (seen.get(k) ?? Infinity) || Math.hypot(x * G - from[0], z * G - from[1]) > reach || !free(x, z) || !free(i + a, j) || !free(i, j + b)) continue;
      // The game's own rule: steps under 1 m, checked on every 2 m block along the way.
      const mid = groundAt([(x + i) * G / 2, (z + j) * G / 2]);
      if (mid === null || Math.abs(mid - (height(i, j) ?? groundAt([i * G, j * G])!)) >= 1 || Math.abs(height(x, z)! - mid) >= 1) continue;
      seen.set(k, l);
      next.push([x, z, l]);
    }
    edge = next;
  }
  return ([x, z]: P) => Math.min(...[-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => seen.get(`${Math.round(x / G) + a},${Math.round(z / G) + b}`) ?? Infinity)));
}

test("everything that pays can be walked to, and tips can be earned at running speed", () => {
  const island = walk(karak[0].at, 1100), jadaf = walk(places[0].at, 260);
  for (const p of [...coins, ...litter, ...course, ...photos.map(q => q.at), ...karak.map(k => k.at), counter, ...tables, ...circuit, home]) assert.ok(Math.min(island(p), jadaf(p)) < Infinity, `unreachable: ${p}`);
  assert.ok(coins.filter(p => jadaf(p) < Infinity).length >= 4, "a broke player at Al Jadaf can earn the fare");
  assert.ok(litter.length >= 8);
  for (const { name, at, doors } of karak) {
    const way = walk(at, 700);
    assert.ok(open(at) && doors.length >= 5, `${name}: ${doors.length} customers`);
    for (const d of doors) assert.ok(way(d) / 14 < tipTime(at, d), `${name} tip impossible: ${d}, ${way(d)} m in ${tipTime(at, d)} s`);
  }
  for (const s of [...stalls, diner.counter, ...diner.tables]) assert.equal(groundAt([s.x, s.z]), 2);
  for (const { at } of photos) for (const q of piers) assert.ok(Math.hypot(at[0] - q.b[0], at[1] - q.b[1]) > 12, "E would also board the abra");
});

test("people talk all over the island, and beach walkers stay on dry open ground", () => {
  assert.ok(chats.length >= 15, `${chats.length} groups`);
  for (const p of walks[3].route.pts) assert.ok(open(p), `beach walk blocked at ${p}`);
});

test("saved progress loads, and damaged or forged data starts fresh", () => {
  assert.deepEqual(parse('{"wallet":42,"owned":["car","tank"],"photos":["park"]}'), { wallet: 42, owned: ["car"], photos: ["park"], mission: 0, tour: [] });
  const s = (extra: string) => parse(`{"wallet":1,"owned":[],"photos":[],${extra}}`);
  assert.deepEqual(s('"mission":2,"tour":["CREEK KARAK"]'), { wallet: 1, owned: [], photos: [], mission: 2, tour: ["CREEK KARAK"] });
  for (const bad of ["-1", "99", "1.5", '"2"', "null"]) assert.equal(s(`"mission":${bad}`).mission, 0);
  for (const bad of [null, "", "null", "{", '{"wallet":-5,"owned":[],"photos":[]}', '{"wallet":"9","owned":[],"photos":[]}', '{"wallet":5}']) assert.equal(parse(bad).wallet, 10);
});
