// Traffic on the minor streets, and the rules of the road for the player. No rendering, so tests can check it.
import { LAND, along, buildings, deckAt, decks, inBox, lineDist, onLand, pitches, ring, rng, roads, streets, type Line, type P, type Route } from "./map.ts";
import type { Save } from "./save.ts";

/** A street driven up one side and back down the other, keeping right, with a turn at each end. */
function loop({ pts }: Line): Route {
  const lane = (line: P[]) => [...along(line, 3, 2)].map(q => q.p);
  const turn = (a: P, b: P): P[] => { // half circle from a to b, bulging to the left of a-b, which is outwards
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, u = a[0] - x, w = a[1] - z;
    return [1, 2, 3].map(i => { const c = Math.cos((i * Math.PI) / 4), s = Math.sin((i * Math.PI) / 4); return [x + u * c + w * s, z + w * c - u * s]; });
  };
  const out = lane(pts), home = lane([...pts].reverse());
  const all = [...out, ...turn(out[out.length - 1], home[0]), ...home, ...turn(home[home.length - 1], out[0]), out[0]];
  const even = [...along(all, 2)].map(q => q.p);
  return { pts: even, y: even.map(p => (deckAt(p)?.y ?? LAND) + 0.1), step: 2, closed: true };
}
const length = (pts: P[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
/** Loops for moving cars: one car for about every 350 m driven. */
export const loops = streets.filter(s => length(s.pts) > 80).map(s => {
  const route = loop(s);
  return { route, count: Math.max(1, Math.round((route.pts.length * route.step) / 350)) };
});

/** Cars parked beside the minor streets, clear of the asphalt. */
export const kerbside = (() => {
  const r = rng(808), out: { p: P; rot: number }[] = [];
  for (const s of streets)
    for (const off of [-5.2, 5.2])
      for (const { p, rot } of along(s.pts, 9, off)) {
        if (r() > 0.14 || !onLand(p) || buildings.some(b => inBox(p, b, 7)) || pitches.some(b => inBox(p, b, 3))) continue;
        if (![...roads, ...streets].every(o => lineDist(p, o.pts, o === ring) > o.width / 2 + (o === s ? 1 : 3.5)) || decks.some(d => lineDist(p, [d.a, d.b]) < d.width / 2 + 3)) continue;
        if (out.every(o => Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) > 5.5)) out.push({ p, rot: -rot + (off < 0 ? Math.PI : 0) });
      }
  return out;
})();

const carriageways: { pts: P[]; width: number; limit: number }[] = [
  ...[...roads, ...streets].map(r => ({ pts: r.pts, width: r.width, limit: r === ring ? 60 : r.width >= 18 ? 80 : r.width >= 12 ? 60 : 40 })),
  ...decks.filter(d => d.kind === "road").map(d => ({ pts: [d.a, d.b], width: d.width, limit: 80 })),
];
/** Speed limit in km/h at a point, or null off the road, and whether driving that way there is on the wrong side. */
export function rules([x, z]: P, heading: number) {
  const hx = Math.cos(heading), hz = -Math.sin(heading);
  let limit: number | null = null, wrong = false, right = false;
  for (const c of carriageways) {
    let best = c.width / 2, side = 0, along = 0;
    for (let i = 1; i < c.pts.length; i++) {
      const [ax, az] = c.pts[i - 1], dx = c.pts[i][0] - ax, dz = c.pts[i][1] - az, l = Math.hypot(dx, dz);
      if (!l || Math.abs(x - ax) > l + best || Math.abs(z - az) > l + best) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), far = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (far >= best) continue;
      best = far;
      side = ((z - az) * dx - (x - ax) * dz) / l; // to the right of the line's direction
      along = (hx * dx + hz * dz) / l;
    }
    if (best === c.width / 2) continue;
    limit = Math.max(limit ?? 0, c.limit);
    if (Math.abs(along) > 0.8) side * Math.sign(along) < -0.8 ? (wrong = true) : (right = true);
  }
  return { limit, wrong: wrong && !right }; // where roads cross or merge, being right on one of them is enough
}

export type Hit = "car" | "person" | null;
const FINES = { speed: 20, side: 30, car: 40, person: 50 }; // dirhams
const GRACE = { speed: 3, side: 2.5, car: 0, person: 0 }; // seconds before a mistake costs money
const AGAIN = 10; // seconds until the same offence is fined again
const TOLERANCE = 10; // km/h over the limit

/** Watches the player's driving and takes fines from the wallet, which never goes below zero. */
export function createPolice(save: Save) {
  const since = { speed: 0, side: 0, car: 0, person: 0 }, rest = { speed: 0, side: 0, car: 0, person: 0 };
  let message = "", showing = 0, status = "";
  return {
    get message() { return showing > 0 ? message : ""; },
    get status() { return status; },
    /** `driving` is null on foot, afloat or in the air; its speed is in m/s. In a race only hitting people is fined. */
    update(dt: number, at: P, driving: { heading: number; speed: number } | null, hit: Hit, racing = false) {
      showing -= dt;
      const { limit, wrong } = driving && !racing ? rules(at, driving.heading) : { limit: null, wrong: false };
      const speed = driving ? Math.round(Math.abs(driving.speed) * 3.6) : 0;
      status = driving ? `${speed} km/h${limit ? `, limit ${limit}` : ""}${wrong && driving.speed > 1 ? ". Keep right!" : ""}` : "";
      const now = {
        speed: limit !== null && speed > limit + TOLERANCE, side: wrong && !!driving && driving.speed > 3,
        car: !!driving && !racing && hit === "car", person: !!driving && hit === "person",
      };
      const why = { speed: `${speed} km/h, limit ${limit}`, side: "driving on the wrong side", car: "hitting a car", person: "not giving way to a pedestrian" };
      for (const k of ["person", "car", "side", "speed"] as const) {
        rest[k] = Math.max(0, rest[k] - dt);
        since[k] = now[k] ? since[k] + dt : 0;
        if (!now[k] || rest[k] || since[k] < GRACE[k]) continue;
        rest[k] = AGAIN;
        const paid = Math.min(save.wallet, FINES[k]);
        save.wallet -= paid;
        message = paid ? `-${paid} Dhs fine: ${why[k]}` : `Warning: ${why[k]}. No money left to pay the fine`;
        showing = 4;
      }
    },
  };
}
