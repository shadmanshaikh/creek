import assert from "node:assert/strict";
import { test } from "node:test";
import { afloat, blocked, bluePiers, buildings, cemeteryGate, concourse, corners, crossing, decks, groundAt, inBox, LAND, lineDist, mangroves, onLand, piers, places, ring, roads, shapes, shop, shopfronts, stands, streets, tower } from "./map.ts";

test("spawn points are walkable", () => {
  for (const p of places) {
    assert.equal(groundAt(p.at), LAND, p.name);
    assert.ok(!blocked(p.at), p.name);
  }
});

test("bridges join land to land over water; piers start on land and end over water", () => {
  for (const d of decks) {
    assert.ok(onLand(d.a));
    assert.equal(onLand(d.b), d.kind !== "pier" && d.kind !== "view");
    assert.notEqual(groundAt([(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2]), null);
  }
});

test("no street runs through the metro concourse", () => {
  for (const p of corners(concourse)) for (const r of roads) assert.ok(lineDist(p, r.pts, r === ring) > r.width / 2);
});

test("the abra stays in open water, clear of quays and piers, and berths at both stations", () => {
  const n = 600;
  for (let i = 0; i <= n; i++) {
    const p = crossing.getPointAt(i / n), t = crossing.getTangentAt(i / n);
    for (const [u, v] of [[-5.4, 0], [5.4, 0], [-3.7, 1.7], [3.7, 1.7], [-3.7, -1.7], [3.7, -1.7]])
      assert.equal(groundAt([p.x + t.x * u - t.z * v, p.z + t.z * u + t.x * v]), null, `hull touches ground at step ${i}`);
  }
  piers.forEach((q, i) => {
    const p = crossing.getPointAt(i);
    assert.ok(Math.hypot(p.x - q.b[0], p.z - q.b[1]) < 4);
  });
});

test("the shop and its stands are on free land, with room to walk between them", () => {
  for (const s of [shop, ...stands]) {
    for (const p of corners(s, 1)) assert.ok(onLand(p) && !buildings.some(b => inBox(p, b, 4)) && roads.every(r => lineDist(p, r.pts, r === ring) > r.width / 2));
    assert.ok(blocked([s.x, s.z]));
  }
  for (const [x, z] of [[-152.5, 74], [-158, 74], [-163, 74]]) assert.ok(groundAt([x, z]) === LAND && !blocked([x, z]));
});

test("a private boat can cross the creek, pass a road bridge and stay out of land", () => {
  for (let i = 3; i <= 97; i++) assert.ok(afloat([crossing.getPointAt(i / 100).x, crossing.getPointAt(i / 100).z]), `blocked at ${i}%`);
  const under = (d: (typeof decks)[number], t: number) => afloat([d.a[0] + (d.b[0] - d.a[0]) * t, d.a[1] + (d.b[1] - d.a[1]) * t]);
  for (const d of decks.filter(d => d.kind === "road")) assert.ok(under(d, 0.425) && !under(d, 0.5) && !under(d, 0.1));
  for (const p of places) assert.ok(!afloat(p.at));
});

test("Blue Line supports and mangroves stand clear of the abra, and shops have real towers to hang on", () => {
  assert.ok(bluePiers.length > 30 && mangroves.length > 40);
  for (const { at } of mangroves) assert.ok(!onLand(at));
  for (let i = 0; i <= 300; i++) {
    const p = crossing.getPointAt(i / 300);
    for (const q of [...bluePiers, ...mangroves]) assert.ok(Math.hypot(q.at[0] - p.x, q.at[1] - p.z) > 9);
  }
  for (const s of shopfronts) assert.ok(buildings.some(b => tower(b) && Math.hypot(b.x - s.at[0], b.z - s.at[1]) < 90), s.name);
});

test("minor streets stay on land and clear of buildings, and the cemetery is entered by its gate", () => {
  assert.ok(streets.length > 100);
  for (const s of streets) {
    for (const p of s.pts) assert.ok(onLand(p) && !blocked(p), String(p));
    for (const b of buildings) if (Math.hypot(b.x - s.pts[0][0], b.z - s.pts[0][1]) < 2000) for (const p of corners(b)) assert.ok(lineDist(p, s.pts) > s.width / 2, b.name);
  }
  assert.ok(!blocked(cemeteryGate) && !blocked([-2016, -1383]) && blocked([-2062, -1326]));
});

test("generated buildings stay in their plot and on the window grid, and nothing floats", () => {
  const looks = new Set<string>();
  buildings.forEach((b, i) => {
    if (!shapes[i].length) return assert.ok(!tower(b) && b.style !== "low");
    assert.equal(shapes[i].at(-1)!.y1, LAND + b.h);
    for (const p of shapes[i]) {
      const lo = [p.x - p.w / 2, p.z - p.d / 2], hi = [p.x + p.w / 2, p.z + p.d / 2];
      assert.ok([...lo, ...hi, p.y0 - LAND, p.y1 - LAND].every(v => v % 4 === 0) && p.w >= 12 && p.d >= 12 && p.y1 > p.y0 && p.y1 <= LAND + b.h, JSON.stringify(p));
      const below = p.y0 === (tower(b) ? LAND + 4 : LAND) ? [b] : shapes[i].filter(q => q.y1 === p.y0);
      assert.ok(below.some(q => lo[0] >= q.x - q.w / 2 && hi[0] <= q.x + q.w / 2 && lo[1] >= q.z - q.d / 2 && hi[1] <= q.z + q.d / 2), `floating: ${JSON.stringify(p)}`);
    }
    looks.add(JSON.stringify(shapes[i].map(p => [p.x - b.x, p.z - b.z, p.w, p.d, p.y0, p.y1])));
  });
  assert.ok(looks.size > buildings.filter(tower).length / 2, `only ${looks.size} different towers`);
});

test("open creek is not walkable", () => assert.equal(groundAt([-600, -400]), null));

test("buildings stand on land and clear of roads, and the hotels are placed", () => {
  for (const b of buildings)
    for (const p of corners(b)) {
      assert.ok(onLand(p));
      for (const r of roads) assert.ok(lineDist(p, r.pts, r === ring) > r.width / 2);
    }
  for (const name of ["ADDRESS", "VIDA", "MOHAMMED BIN RASHID LIBRARY", "THE GRAND", "HARBOUR VIEWS", "FESTIVAL CITY MALL", "AL MAJEED MOSQUE", "BARCELÓ AL JADDAF"]) assert.ok(buildings.some(b => b.name === name), name);
  assert.ok(buildings.length > 200, `only ${buildings.length}`);
});
