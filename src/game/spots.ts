// Where money can be earned. Pure data, so tests can check that every spot can be reached.
import { along, beach, blocked, buildings, corners, decks, groundAt, inPoly, island, diner, lineDist, m, piers, places, ring, rng, roads, stalls, streets, tower, walks, type P } from "./map.ts";

const RUN = 14; // the player's running speed, m/s
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const open = (p: P) => groundAt(p) !== null && !blocked(p);
const promenade = walks[1].route.pts;

export const coins: P[] = [
  ...along([places[0].at, piers[0].a, piers[0].b], 18), ...along(promenade, 40), ...along(walks[2].route.pts, 50), ...along(beach, 40, -6), ...along([[-176, 6], [-176, 100]], 20),
].map(q => q.p).filter(open);

const r = rng(31);
export const litter: P[] = [...along(beach, 34)].map(({ p, rot }): P => {
  const off = -4 - r() * 18;
  return [p[0] - Math.sin(rot) * off, p[1] + Math.cos(rot) * off];
}).filter(open);

export const photos: { id: string; at: P }[] = [
  { id: "al-jadaf", at: [piers[0].a[0] * 0.7 + piers[0].b[0] * 0.3, piers[0].a[1] * 0.7 + piers[0].b[1] * 0.3] },
  { id: "marina", at: [-184, 32] },
  { id: "promenade", at: [...along(promenade, 1, 5)][Math.floor(promenade.length / 2)].p },
  { id: "park", at: m(562, 375) },
  { id: "footbridge", at: [(decks[2].a[0] + decks[2].b[0]) / 2, (decks[2].a[1] + decks[2].b[1]) / 2] },
  { id: "beach", at: [...along(beach, 100, -8)][2].p },
];

/** Promenade run: start, then the gates to pass in order. */
export const course: P[] = Array.from({ length: 8 }, (_, i) => promenade[Math.round((i / 7) * (promenade.length - 1))]);
export const courseTime = Math.ceil((course.slice(1).reduce((s, p, i) => s + dist(p, course[i]), 0) / RUN) * 1.25 + 3);

/** Ring road race: start by the marina, then gates all the way round, back to the start. */
const START = 92, lap = ring.pts.slice(0, -1); // a closed line repeats its first point
export const circuit: P[] = Array.from({ length: 13 }, (_, i) => lap[(START + Math.round((i / 12) * lap.length)) % lap.length]);
export const circuitTime = 110; // seconds; flat out, with a few crashes, a lap takes about 85
/** Roof to land on in the jet booster mission, and the door of the apartment tower. */
export const roof = buildings.find(b => b.name === "PALM GARDEN I")!;
export const home: P = [1, 26];

const entrances = buildings.filter(b => tower(b) && inPoly([b.x, b.z], island))
  .map(b => corners(b, 7).filter((p, i) => i % 2 && open(p) && roads.every(q => lineDist(p, q.pts, q === ring) > q.width / 2)));
/** Karak stalls: where to pick up, and where customers stand, on the street side nearest to the stall. */
export const karak = stalls.map(({ name, x, z }) => {
  const at: P = [x - 4, z];
  return { name, at, doors: entrances.flatMap(e => [...e].sort((a, c) => dist(a, at) - dist(c, at)).slice(0, 1)).filter(p => dist(p, at) > 120 && dist(p, at) < 450) };
});
/** Seconds in which a delivery still earns the tip; allows for the way round buildings. */
export const tipTime = (from: P, door: P) => Math.ceil(dist(door, from) * 0.13 + 6);

/** Creek Chicken shift: every table is visited to take the order, then again with the food from the counter. */
export const counter: P = [diner.counter.x - 2.4, diner.counter.z];
export const tables: P[] = diner.tables.map(t => [t.x, t.z]);
/** Where groups of people stand and talk: near stalls, tables and walks, clear of the spots where E does something. */
export const chats: P[] = [
  [places[0].at[0] + 4, places[0].at[1] - 8] as P, ...stalls.map(({ x, z }): P => [x - 8, z + 4]), [diner.counter.x - 6, diner.counter.z + 14] as P,
  ...along([[-176, 6], [-176, 100]], 40, 5), ...along(promenade, 80, -12), ...along(walks[2].route.pts, 70, 4), ...along(beach, 70, -14),
].map(q => ("p" in q ? q.p : q)).filter(p => [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([a, b]) => open([p[0] + a, p[1] + b]))
  && [...roads, ...streets].every(q => lineDist(p, q.pts, q === ring) > q.width / 2 + 2)
  && [...karak.map(k => k.at), ...photos.map(q => q.at), ...tables, counter, course[0]].every(q => dist(p, q) > 4.5));
export const shiftTime = Math.ceil((tables.reduce((s, t) => s + dist(t, counter) * 3, 0) / RUN) * 1.4 + 8);
