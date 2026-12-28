// Where money can be earned. Pure data, so tests can check that every spot can be reached.
import { along, beach, blocked, buildings, corners, decks, groundAt, inPoly, island, lineDist, m, piers, places, ring, rng, roads, stall, tower, walks, type P } from "./map.ts";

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

/** Where the karak customer stands, on the street side nearest to the stall. */
export const kitchen: P = [stall.x - 4, stall.z];
export const doors: P[] = buildings.filter(b => tower(b) && inPoly([b.x, b.z], island)).flatMap(b => {
  const free = corners(b, 7).filter((p, i) => i % 2 && open(p) && roads.every(q => lineDist(p, q.pts, q === ring) > q.width / 2));
  return free.sort((a, c) => dist(a, kitchen) - dist(c, kitchen)).slice(0, 1);
}).filter(p => dist(p, kitchen) > 120 && dist(p, kitchen) < 450);
/** Seconds in which a delivery still earns the tip; allows for the way round buildings. */
export const tipTime = (door: P) => Math.ceil(dist(door, kitchen) * 0.13 + 6);
