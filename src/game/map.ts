// Layout of the world, traced from the Google Maps screenshot (948x645 px). No rendering here.
import { CatmullRomCurve3, Vector3 } from "three";
import { traced } from "./streets.ts";

/** [x, z] in metres. +x is east, +z is south. */
export type P = [number, number];
export type Line = { pts: P[]; width: number };
/** Straight walkable deck over water. `rise` is the extra height at mid-span, or at the far end of a "view" deck. */
export type Deck = { a: P; b: P; width: number; rise: number; kind: "road" | "foot" | "pier" | "view" };
export type Style = "glass" | "white" | "beige" | "low" | "shed" | "library" | "parking" | "mall" | "ship" | "crane" | "fountain" | "flowerTree" | "play" | "towerBase" | "mosque";
/** `rot` turns the width axis from east towards south, in radians. */
export type Building = { x: number; z: number; w: number; d: number; h: number; rot: number; style: Style; name?: string };

export const tower = (b: Building) => b.style === "glass" || b.style === "white" || b.style === "beige";

const M_PER_PX = 3.5;
export const m = (px: number, py: number): P => [(px - 530) * M_PER_PX, (py - 430) * M_PER_PX];
const trace = (s: string) => s.trim().split(/\s+/).map(p => m(...(p.split(",").map(Number) as P)));

/** Height of the quays above the water, in metres. */
export const LAND = 2;
/** Everything solid sits on this grid, in metres. Walls and building sizes use twice this. */
export const CELL = 2;
export const snap = ([x, z]: P): P => [(Math.floor(x / CELL) + 0.5) * CELL, (Math.floor(z / CELL) + 0.5) * CELL];

export const island = trace(`530,253 548,254 570,255 590,258 612,270 632,290 655,310 662,325 660,345 668,352 670,372
  672,385 660,420 648,445 632,462 622,490 610,520 598,545 585,560 560,575 537,590 537,612 522,614 518,593 509,592 508,610
  496,608 498,591 488,588 482,606 470,602 475,584 466,580 456,596 445,588 453,571 445,566 432,581 423,572 438,556 432,551
  418,566 412,556 426,543 404,541 396,525 391,505 394,488 403,477 420,470 408,462 410,455 422,463 440,471 458,470 470,458
  476,440 474,420 465,407 445,401 425,404 412,410 407,418 408,430 402,432 401,420 408,409 425,396 432,385 440,360 450,335
  463,312 480,292 495,280 512,268 520,257`);
export const westBank = trace(`700,-2500 700,-600 620,-200 475,-5 440,35 415,62 372,100 367,113 358,107 300,158 270,205 252,245
  243,300 232,352 228,370 205,405 188,430 165,447 168,455 153,464 110,428 50,432 0,430 -400,440 -2200,520 -2200,-2500`);
export const eastBank = trace(`830,-2500 830,-600 760,-200 641,0 645,25 675,60 700,90 716,125 724,180 728,230 728,292 705,295
  695,312 693,345 692,383 688,395 682,420 668,455 650,485 632,520 618,550 608,580 590,600 565,625 540,646 435,715 300,800
  100,900 -300,1000 -2200,1100 -2200,3000 3000,3000 3000,-2500`);
export const lands = [island, westBank, eastBank];

const circle = (cx: number, cy: number, r: number) =>
  Array.from({ length: 28 }, (_, i) => m(cx + r * Math.cos((i / 14) * Math.PI), cy + r * Math.sin((i / 14) * Math.PI)));

/** Dubai Christian Cemetery, inside a low wall with a gate. */
export const cemetery: P[] = [[-1943, -1415], [-2036, -1308], [-2089, -1345], [-2000, -1459]];
export const cemeteryGate: P = [-1990, -1361];
export const parks: P[][] = [
  cemetery,
  circle(562, 362, 29),
  trace("546,396 580,396 566,464 540,462"),
  trace("484,299 512,275 530,262 552,264 520,284 500,304"),
  trace("402,488 424,476 456,476 456,512 440,530 408,534 397,508"),
  trace("452,545 474,535 486,552 515,562 540,556 546,566 530,582 480,578 455,562"),
  trace("188,352 228,362 186,426 155,456 114,428 150,396"),
  [[1330, -1290], [1560, -1340], [1880, -1230], [1930, -980], [1790, -770], [1480, -740], [1340, -900]], // Al Badia golf course
];
/** Marked ground kept free of buildings and plants: school field, beach courts and the beach pool. */
export const pitches: { x: number; z: number; w: number; d: number; rot: 0; block: "grass" | "blue" | "red" }[] = [
  { x: -1644, z: -424, w: 52, d: 88, rot: 0, block: "grass" },
  { x: 556, z: 96, w: 28, d: 16, rot: 0, block: "red" },
  { x: 556, z: 122, w: 28, d: 16, rot: 0, block: "blue" },
];

const len = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Smooth a traced line and resample it about every 8 m. */
function smooth(pts: P[], closed = false): P[] {
  const c = new CatmullRomCurve3(pts.map(([x, z]) => new Vector3(x, 0, z)), closed, "centripetal");
  return c.getSpacedPoints(Math.ceil(c.getLength() / 8)).map(v => [v.x, v.z]);
}

export function inPoly([x, z]: P, poly: P[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export const onLand = (p: P) => lands.some(l => inPoly(p, l));

function segDist([x, z]: P, a: P, b: P) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}
export function lineDist(p: P, pts: P[], closed = false) {
  let d = Infinity;
  for (let i = closed ? 0 : 1; i < pts.length; i++) d = Math.min(d, segDist(p, pts[(i || pts.length) - 1], pts[i]));
  return d;
}
const coastDist = (p: P) => Math.min(...lands.map(l => lineDist(p, l, true)));

export const decks: Deck[] = [
  { a: m(652, 405), b: m(700, 425), width: 24, rise: 5, kind: "road" },
  { a: m(570, 553), b: m(622, 605), width: 24, rise: 5, kind: "road" },
  { a: m(625, 450), b: m(672, 472), width: 7, rise: 4, kind: "foot" },
  { a: m(478, 446), b: m(456, 446), width: 7, rise: 0, kind: "pier" }, // Creek Harbour marine station
  { a: m(408, 59), b: m(424, 74), width: 8, rise: 0, kind: "pier" }, // Al Jadaf marine station
  { a: [-436, -36], b: [-484, -50], width: 8, rise: 7, kind: "view" }, // The Viewing Point
];

/** Roads stop at the shore; decks carry them over water. */
function clip(line: Line): Line[] {
  const out: Line[] = [];
  let run: P[] = [];
  for (const p of [...line.pts, null]) {
    if (p && onLand(p)) run.push(p);
    else {
      if (run.length > 2) out.push({ pts: run, width: line.width });
      run = [];
    }
  }
  return out;
}

const road = (width: number, s: string) => clip({ pts: smooth(trace(s)), width });

export const ring: Line = {
  width: 20,
  pts: smooth(trace(`565,281 530,292 505,318 492,345 493,370 508,395 520,425 520,455 510,480 490,505 487,528 498,545 515,551
    540,543 560,524 575,500 592,465 610,435 625,395 625,360 615,325 595,295`), true),
};

function gridStreets(): Line[] {
  const [a, b, c, d] = [[95, 190], [250, 12], [400, 30], [238, 328]];
  const at = (u: number, v: number) => [0, 1].map(i => (1 - v) * ((1 - u) * a[i] + u * b[i]) + v * ((1 - u) * d[i] + u * c[i])) as P;
  const out: Line[] = [];
  const street = (f: (t: number) => P) =>
    out.push(...clip({ width: 10, pts: Array.from({ length: 61 }, (_, i) => m(...f(i / 60))) }));
  for (let i = 0; i <= 7; i++) street(t => at(i / 7, t));
  for (let i = 0; i <= 3; i++) street(t => at(t, i / 3));
  return out;
}

export const roads: Line[] = [
  ...gridStreets(),
  ...road(8, "436,386 447,356 462,326 478,304 500,288"),
  ...road(8, "556,266 590,268 612,282 640,306 651,330 650,352 656,372 652,405"),
  ...road(18, "820,-60 835,40 870,110 890,170 895,240 885,330 862,370 850,420 840,470 800,515 760,545 700,580 640,625 600,665 480,760 300,860 0,980 -600,1060"),
  ...road(18, "622,391 652,405 700,425 760,449 840,470 948,492 1100,520 1500,560"),
  ...road(18, "545,537 570,553 622,605 640,625"),
  ...road(12, "885,330 920,322 1000,340 1400,380"),
  ...road(12, "708,425 704,395 712,345 740,322 790,322 855,345 880,336"),
  ...road(12, "840,470 850,540 905,545 948,560 1200,640"),
  ...road(12, "760,545 790,600 850,600 850,540"),
  ...road(18, "-900,330 -300,300 0,278 60,262 118,236 80,190 78,172 110,130 150,80 215,0 300,-120 420,-400"),
  ...road(12, "118,236 160,270 178,310 170,350 140,368 70,367 0,372 -400,390"),
  ...road(12, "300,20 340,38 385,52 402,58"),
  ring,
];

/** Minor streets: no kerbs or lane markings. */
export const streets: Line[] = traced.split("|").filter(Boolean).map(s => ({ width: 8, pts: s.split(" ").map(p => p.split(",").map(Number) as P) }));

/** Metro line: elevated track ending at Creek station. */
export const metro: Line = { width: 11, pts: smooth(trace("376,56 351,56 325,56 290,20 240,-60 180,-200 150,-500")) };
/** Blue Line, still being built: from Creek station over the creek and past the island. */
export const blueLine: Line = { width: 11, pts: smooth([[-539, -1309], [-450, -1335], [-370, -1300], [138, -875], [384, -723], [761, -583], [1031, -476], [1308, -401], [2100, -190]]) };
export const blueStation = { x: 1031, z: -476 };
/** The part of the Blue Line deck, by x, that is not there yet. */
export const blueGap = [190, 250];
export const station = { at: m(351, 56), rot: 0, length: 96, width: 28 };

export const corners = (b: { x: number; z: number; w: number; d: number; rot: number }, grow = 0): P[] => {
  const c = Math.cos(b.rot), s = Math.sin(b.rot), w = b.w / 2 + grow, d = b.d / 2 + grow;
  return [[-w, -d], [0, -d], [w, -d], [w, 0], [w, d], [0, d], [-w, d], [-w, 0], [0, 0]].map(([u, v]) => [
    b.x + u * c - v * s, b.z + u * s + v * c,
  ]);
};
export function inBox([x, z]: P, b: Pick<Building, "x" | "z" | "w" | "d" | "rot">, grow = 0) {
  const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z;
  return Math.abs(dx * c + dz * s) < b.w / 2 + grow && Math.abs(dz * c - dx * s) < b.d / 2 + grow;
}

/** Deterministic random numbers, so the city is the same on every load. */
export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const places = [
  { name: "Creek Metro Station", at: m(383, 48), look: m(424, 74) },
  { name: "Creek Harbour Marina", at: m(481, 443), look: m(400, 446) },
  { name: "Creek Island Central Park", at: m(562, 385), look: m(562, 340) },
  { name: "Creek Beach", at: m(676, 462), look: m(560, 400) },
];
/** Names shown for the area the player is in. */
export const zones = [
  ...places,
  { name: "Pearl Dhow Hotel", at: m(484, 312) },
  { name: "Lantern Fish Hotel", at: m(503, 414) },
  { name: "Al Jadaf Marine Station", at: m(415, 65) },
  { name: "Al Jadaf", at: m(180, 170) },
  { name: "Carnival City", at: m(860, 200) },
  { name: "Ras Al Khor", at: m(700, 620) },
];

/** Vehicle shop beside the marina pier. Its open front faces west, with one display stand per item in `items`. */
export const shop = { x: -146, z: 74, w: 8, d: 20, rot: 0 };
export const stands = [66.5, 71.5, 76.5, 81.5].map(z => ({ x: -158, z, w: 5.4, d: 2.8, rot: 0 }));
/** Karak stalls, all open to the west: marina plaza, promenade, Central Park and Creek Beach. */
export const stalls = ([["CREEK KARAK", -156, 30], ["SUNSET KARAK", -212, -362], ["KARAK GARDEN", 126, -186], ["KARAK AL BAHAR", 492, 112]] as const)
  .map(([name, x, z]) => ({ name, x, z, w: 4, d: 4, rot: 0 }));
/** Terrace of Creek Chicken in Marina Court South: a counter against the west front, and tables. */
export const diner = {
  counter: { x: -228, z: 154, w: 1.2, d: 8, rot: 0 },
  tables: [[-237, 146], [-237, 162], [-243, 154], [-249, 146], [-249, 162]].map(([x, z]) => ({ x, z, w: 1.4, d: 1.4, rot: 0 })),
};
/** Small solid things that stand free on the ground. */
export const props = [
  { ...shop, top: LAND + 4.6 }, ...stands.map(s => ({ ...s, top: LAND + 2.3 })), ...stalls.map(s => ({ ...s, top: LAND + 3.2 })),
  { ...diner.counter, top: LAND + 1.1 }, ...diner.tables.map(s => ({ ...s, top: LAND + 1 })),
];

/** Game position of a place surveyed in metres east and south of Creek metro station.
 *  The game's island is drawn 1.17 times life size and its creek is shorter, so north to south is stretched in pieces. */
const real = (x: number, y: number): P => {
  const knots = [[-1000, -2479], [0, -1309], [330, -1260], [462, -1110], [1062, -522], [3000, 1745]];
  const i = Math.max(1, knots.findIndex(k => y <= k[0])), [[y0, z0], [y1, z1]] = [knots[i - 1], knots[i]];
  return [1.17 * (x - 677) + 111, z0 + ((y - y0) / (y1 - y0)) * (z1 - z0)];
};
/** Landmarks: name, position, width, depth, height, style. Names are invented; positions and most heights are from OpenStreetMap (ODbL). */
const landmarks: [string, P, number, number, number, Style][] = [
  // Creek Island
  ["Golden Falcon", real(367, 1280), 36, 28, 255, "glass"],
  ["Heron Point", real(697, 973), 36, 28, 165, "white"], ["Heron Point", real(640, 1022), 32, 24, 90, "white"],
  ["Crescent Moon House", real(792, 1001), 32, 24, 95, "beige"],
  ["Sunrise Heights", real(680, 1125), 32, 24, 140, "white"], ["Sunrise Heights", real(745, 1140), 32, 24, 120, "white"],
  ["Palm Garden I", real(597, 1149), 40, 32, 44, "beige"], ["Palm Garden II", real(547, 1248), 40, 32, 44, "beige"],
  ["Coral Gate", real(833, 1200), 32, 28, 140, "glass"], ["Coral Gate", real(833, 1285), 32, 28, 120, "glass"],
  ["Dhow Gate", real(822, 1399), 32, 28, 150, "white"], ["Dhow Gate", real(783, 1488), 32, 28, 130, "white"], ["", real(895, 1462), 28, 28, 140, "glass"],
  ["Blue Lantern", real(632, 1368), 32, 28, 161, "beige"], ["Blue Lantern", real(565, 1318), 32, 28, 113, "beige"],
  ["Marina Court North", real(401, 1356), 28, 28, 119, "white"], ["Marina Court North", real(474, 1354), 28, 28, 129, "white"], ["Marina Court North", real(456, 1410), 28, 28, 152, "white"],
  ["Marina Court South", real(406, 1639), 28, 28, 118, "white"], ["Marina Court South", real(472, 1639), 28, 28, 129, "white"], ["Marina Court South", real(453, 1576), 28, 28, 152, "white"],
  ["Seagull Towers", real(637, 1455), 32, 28, 207, "glass"], ["Seagull Towers", real(637, 1530), 32, 28, 207, "glass"],
  ["Tidewater 9", real(579, 1620), 32, 24, 130, "beige"], ["Tidewater 9", real(579, 1690), 32, 24, 130, "beige"],
  ["Turquoise Wharf", real(662, 1721), 32, 28, 165, "white"],
  ["Saffron Court", real(835, 1600), 28, 28, 150, "beige"], ["Saffron Court", real(815, 1685), 28, 28, 130, "beige"],
  ["Lagoon House", real(618, 1899), 32, 24, 44, "low"], ["Lagoon House", real(680, 1897), 28, 24, 95, "white"],
  ["", real(288, 1886), 16, 12, 40, "low"], ["", real(340, 1927), 16, 16, 40, "low"], ["", real(405, 1972), 16, 16, 40, "low"],
  ["", real(459, 1999), 12, 20, 40, "low"], ["", real(528, 2011), 12, 24, 40, "low"], ["", real(586, 1995), 16, 24, 30, "low"],
  ["Harbour Info Centre", real(389, 1786), 32, 24, 12, "mall"],
  ["Blossom Tree", real(318, 1378), 4, 4, 12, "flowerTree"],
  ["Rainbow Fountain", real(434, 1486), 12, 12, 2, "fountain"],
  ["Shipwreck Playground", real(317, 1789), 24, 16, 4, "play"],
  // Al Jadaf. The library and car park move a little, as the game's shore is nearer to the station.
  ["Open Book Library", [-225, -1650], 64, 48, 36, "library"],
  ["Creek Metro Parking", real(130, -80), 48, 40, 24, "parking"],
  ["Breeze Towers", real(-40, -430), 28, 24, 70, "glass"],
  ["Copper Kettle Hotel", real(-630, -115), 40, 24, 67, "glass"], ["Date Palm Suites", real(-985, -192), 36, 24, 49, "beige"],
  ["Sleepy Camel Inn", real(-702, -276), 40, 24, 32, "white"], ["Two Gazelles Hotel", real(-718, -378), 40, 24, 46, "beige"],
  ["Cube Hotel", real(-440, -421), 32, 24, 49, "glass"], ["Sandcastle Hotel", real(-390, -356), 32, 24, 46, "white"],
  ["Amber Lamp Hotel", real(-452, -225), 32, 24, 42, "beige"], ["Quiet Oasis Hotel", real(-1099, -166), 40, 24, 28, "beige"],
  ["Gazelle Tower", real(-784, -361), 28, 24, 60, "white"], ["Oryx House", real(-778, -430), 28, 24, 52, "beige"],
  ["Green Bottle House", real(-466, -480), 28, 24, 52, "white"], ["Dockside Heights", real(-552, -449), 28, 24, 52, "beige"],
  ["Paperclip Offices", real(-836, -43), 28, 24, 45, "glass"], ["Kite House", real(-895, -31), 28, 24, 52, "white"],
  ["Mirage House", real(-766, -66), 28, 24, 38, "beige"], ["Dune House", real(-1025, -39), 28, 24, 49, "white"],
  ["Cedar Block 1", real(-1022, 285), 28, 24, 45, "white"], ["Cedar Block 2", real(-888, 493), 28, 24, 45, "white"],
  ["Harbour Workshop", real(-800, 310), 44, 28, 12, "shed"],
  ["Pelican School", real(-640, 1180), 60, 40, 16, "low"],
  // These two stand about 160 m further west in reality, beyond the detailed ground.
  ["Creek Mosque", [-2480, -1290], 32, 32, 16, "mosque"], ["Rusty Anchor Hotel", [-2400, -1290], 40, 24, 49, "white"],
  ["Old Dhow Docks", real(60, 440), 40, 12, 12, "ship"], ["", real(-90, 570), 40, 12, 12, "ship"], ["", real(-200, 690), 40, 12, 12, "ship"],
  ["", real(20, 470), 4, 4, 44, "crane"], ["", real(-130, 610), 4, 4, 44, "crane"],
  // Carnival City, pulled south so that it faces the metro station across the creek.
  ["North Star Hotel", [580, -1700], 36, 36, 130, "glass"], ["Royal Dune Hotel", [660, -1790], 40, 24, 80, "white"], ["Carnival Tower", [750, -1810], 36, 32, 115, "glass"],
  ["Carnival Mall", [800, -1600], 140, 88, 16, "mall"], ["Flatpack Barn", [880, -1450], 60, 44, 12, "mall"],
  // An unfinished tower: foundations only.
  ["Sky Needle Site", real(1644, 2366), 48, 48, 8, "towerBase"], ["", real(1600, 2320), 4, 4, 60, "crane"], ["", real(1700, 2400), 4, 4, 60, "crane"],
];
/** Businesses on the ground floors, each hung on the tower nearest to its position. */
export const shopfronts = ([
  ["Creek Chicken", 393, 1626], ["Pizza Pier", 404, 1615], ["Bread and Olive", 338, 1255], ["Blue Door Kitchen", 434, 1419], ["The Pink Flamingo", 449, 1430],
  ["Harbour Clinic", 523, 1684], ["Curly Moustache", 531, 1690], ["Green Basket", 636, 1443],
] as const).map(([name, x, y]) => ({ name, at: real(x, y) }));
zones.push({ name: "The Viewing Point", at: [-460, -43] }, { name: "Old Cemetery", at: [-2016, -1383] }, { name: "Green Dunes Golf Club", at: [1620, -1040] }, { name: "Flamingo Sanctuary", at: [-900, 1150] }, { name: "New Metro Station Site", at: [blueStation.x, blueStation.z] });

export const buildings: Building[] = [];
{
  const rand = rng(7);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];

  const tryAdd = (plan: Building, gap: number, coast: number) => {
    // Turn to the nearest axis, then snap every wall to the 4 m block grid.
    const turned = Math.round(plan.rot / (Math.PI / 2)) % 2 !== 0, to4 = (v: number) => Math.max(4, Math.round(v / 4) * 4);
    const w = to4(turned ? plan.d : plan.w), d = to4(turned ? plan.w : plan.d);
    const mid = (v: number, size: number) => Math.round((v - size / 2) / 4) * 4 + size / 2;
    const b: Building = { ...plan, w, d, h: to4(plan.h), x: mid(plan.x, w), z: mid(plan.z, d), rot: 0 };
    const pts = corners(b), at: P = [b.x, b.z], radius = Math.hypot(b.w, b.d) / 2;
    // Most candidates are settled by the centre alone; corners are only tested when it is close.
    const clear = (dist: (p: P) => number, min: number) => {
      const c = dist(at);
      return c > min && (c > min + radius || pts.every(p => dist(p) > min));
    };
    const free =
      buildings.every(o => len(at, [o.x, o.z]) > radius + Math.hypot(o.w, o.d) / 2 + gap * 1.5 ||
        (!corners(o, gap).some(p => inBox(p, b)) && !pts.some(p => inBox(p, o, gap)))) &&
      pts.every(p => onLand(p) && !parks.some(k => inPoly(p, k)) && !pitches.some(k => inBox(p, k, 4))) &&
      clear(coastDist, coast) &&
      roads.every(r => clear(p => lineDist(p, r.pts, r === ring), r.width / 2 + 5)) &&
      streets.every(r => clear(p => lineDist(p, r.pts), r.width / 2 + 3)) &&
      clear(p => lineDist(p, metro.pts), 24) &&
      clear(p => lineDist(p, blueLine.pts), 10) &&
      decks.every(d => clear(p => segDist(p, d.a, d.b), d.width / 2 + 8)) &&
      places.every(s => !inBox(s.at, b, 8)) &&
      props.every(s => !corners(s, 6).some(p => inBox(p, b)) && !pts.some(p => inBox(p, s, 6)));
    if (free) buildings.push(b);
    return free;
  };

  // Hotels at their pinned positions go in first, so the rest builds around them.
  tryAdd({ x: m(481, 316)[0], z: m(481, 316)[1], w: 40, d: 24, h: 224, rot: -1.05, style: "white", name: "PEARL DHOW" }, 10, 14);
  tryAdd({ x: m(470, 341)[0], z: m(470, 341)[1], w: 40, d: 24, h: 184, rot: -1.2, style: "white", name: "PEARL DHOW" }, 10, 14);
  tryAdd({ x: m(499, 418)[0], z: m(499, 418)[1], w: 38, d: 24, h: 150, rot: 1.3, style: "beige", name: "LANTERN FISH" }, 10, 14);
  tryAdd({ x: m(700, 480)[0], z: m(700, 480)[1], w: 44, d: 22, h: 40, rot: 0.37, style: "white", name: "LANTERN FISH" }, 10, 14);

  // Real places come next. One that does not fit, as the game's shore and roads are approximate, moves to the nearest free spot.
  for (const [name, [x, z], w, d, h, style] of landmarks) {
    let placed = false;
    for (let r = 0; r <= 100 && !placed; r += 4)
      for (let a = 0; a < (r ? 16 : 1) && !placed; a++)
        placed = tryAdd({ x: x + r * Math.cos((a * Math.PI) / 8), z: z + r * Math.sin((a * Math.PI) / 8), w, d, h, rot: 0, style, name: name.toUpperCase() || undefined }, name ? 8 : 5, name ? 8 : 3);
    if (!placed) throw new Error(`No room for ${name || style}`);
    const b = buildings[buildings.length - 1];
    if (name) zones.push({ name, at: [b.x, b.z] });
  }

  // Towers follow the ring boulevard in rows on both sides.
  const n = ring.pts.length - 1;
  for (const off of [-36, 36, -92, 92, -146])
    for (let i = 0; i < n; i += 3) {
      const [x, z] = ring.pts[i], q = ring.pts[(i + 1) % n];
      const rot = Math.atan2(q[1] - z, q[0] - x);
      tryAdd({
        x: x - Math.sin(rot) * off, z: z + Math.cos(rot) * off, rot,
        w: between(28, 40), d: between(20, 25),
        h: Math.round(Math.abs(off) > 90 ? between(18, 40) : between(28, 62)) * 3.5,
        style: pick(["glass", "white", "white", "beige"]),
      }, 13, 20);
    }

  const fill = (poly: P[], cell: number, rot: number, coast: number, gap: number, make: () => Omit<Building, "x" | "z" | "rot">) => {
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const r = Math.ceil(Math.hypot(Math.max(...xs) - cx, Math.max(...zs) - cz) / cell);
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        const x = cx + (i * Math.cos(rot) - j * Math.sin(rot)) * cell, z = cz + (i * Math.sin(rot) + j * Math.cos(rot)) * cell;
        if (inPoly([x, z], poly)) tryAdd({ x, z, rot, ...make() }, gap, coast);
      }
  };
  // Creek Beach: dense low blocks.
  fill(trace("690,430 838,480 760,540 660,605 616,590 640,530 668,468"), 33, 0.5, 24, 6, () => ({
    w: between(19, 25), d: between(17, 22), h: Math.round(between(6, 10)) * 3.5, style: pick(["low", "white", "beige"]),
  }));
  // North-east quarter beside the BG32 site.
  fill(trace("715,330 850,350 835,460 705,420"), 52, 0.35, 20, 12, () => ({
    w: between(28, 38), d: between(20, 26), h: Math.round(between(10, 24)) * 3.5, style: pick(["glass", "white", "beige"]),
  }));
  // Al Jadaf: dry-dock sheds with a few apartment blocks.
  fill(trace("95,190 250,12 440,-20 400,75 300,150 262,205 238,325"), 34, 0.77, 14, 5, () =>
    rand() < 0.75
      ? { w: between(24, 31), d: between(18, 27), h: between(7, 12), style: "shed" }
      : { w: between(20, 28), d: between(18, 24), h: Math.round(between(5, 14)) * 3.5, style: pick(["low", "beige"]) });
  fill(trace("0,60 70,60 90,170 60,250 0,265"), 42, 0.5, 14, 10, () => ({
    w: between(22, 30), d: between(18, 24), h: Math.round(between(4, 9)) * 3.5, style: "low",
  }));
}

/** The deck over a point: exact height, position along it (0..1) and distance from its centre line. */
export function deckAt(p: P) {
  for (const d of decks) {
    const l = len(d.a, d.b), ux = (d.b[0] - d.a[0]) / l, uz = (d.b[1] - d.a[1]) / l;
    const dx = p[0] - d.a[0], dz = p[1] - d.a[1], t = (dx * ux + dz * uz) / l, side = Math.abs(dz * ux - dx * uz);
    if (t >= 0 && t <= 1 && side <= d.width / 2) return { deck: d, t, side, y: deckHeight(d, t) };
  }
  return null;
}
/** Walkable block height at a point, or null over water. */
export function groundAt(p: P): number | null {
  const q = snap(p), d = deckAt(q);
  return d ? Math.round(d.y * 2) / 2 : onLand(q) ? LAND : null;
}
export const deckHeight = (d: Deck, t: number) => LAND + d.rise * (d.kind === "view" ? t : Math.sin(Math.PI * t) ** 2);

/** Glazed ground floor under the metro station. */
export const concourse = { x: station.at[0], z: station.at[1], w: 40, d: 20, rot: station.rot };
export const blocked = (p: P) => (lineDist(p, cemetery, true) < 1 && len(p, cemeteryGate) > 5) || [concourse, ...props].some(b => inBox(p, b, 0.6)) || buildings.some(b => inBox(p, b, tower(b) ? 4.6 : 0.6));

/** One storey block of a tower, by centre, size and height range. */
export type Part = { x: number; z: number; w: number; d: number; y0: number; y1: number };
/** Generates a tower above its shop floor, or a low block from the ground, from a seed: twin slabs, or up to four tiers that shrink on random sides and may
 *  have notched corners. Every edge stays on the 4 m window grid, and the last part is always the highest. */
function shape(b: Building, seed: number): Part[] {
  const r = rng(seed * 7919 + 13), y = tower(b) ? LAND + 4 : LAND, top = LAND + b.h, whole = { x: b.x, z: b.z, w: b.w, d: b.d, y0: y, y1: top };
  if (b.name || b.h < (tower(b) ? 28 : 16) || Math.min(b.w, b.d) < (tower(b) ? 20 : 16)) return [whole];
  const at = (k: number) => LAND + Math.round((b.h * k) / 4) * 4, size = Math.max(b.w, b.d);
  if (size >= 36 && b.h > 80 && r() < 0.35) {
    const base = at(0.1 + r() * 0.3), off = ((size - 16) / 2) * (r() < 0.5 ? 1 : -1);
    const slab = (o: number, y1: number): Part => (b.w >= b.d ? { ...whole, x: b.x + o, w: 16, y0: base, y1 } : { ...whole, z: b.z + o, d: 16, y0: base, y1 });
    return [{ ...whole, y1: base }, slab(-off, at(0.6 + r() * 0.3)), slab(off, top)];
  }
  const parts: Part[] = [], tiers = 1 + Math.floor(r() * 4);
  let { x, z, w, d } = b, y0 = y;
  for (let i = 1; i <= tiers; i++) {
    const y1 = i === tiers ? top : at(0.3 + (0.62 * (i - 1 + r())) / (tiers - 1));
    if (y1 <= y0) continue;
    const notched = w >= 20 && d >= 20 && r() < 0.35;
    parts.push(...(notched ? [{ x, z, w: w - 8, d, y0, y1 }, { x, z, w, d: d - 8, y0, y1 }] : [{ x, z, w, d, y0, y1 }]));
    y0 = y1;
    // How far each side steps in. Above notched corners all four must, or the corners would hang in the air.
    const step = (left: number) => (notched || (left >= 16 && r() < 0.55) ? 4 : 0);
    const a = step(w), c = step(w - a), e = step(d), f = step(d - e);
    [x, z, w, d] = [x + (a - c) / 2, z + (e - f) / 2, w - a - c, d - e - f];
  }
  return parts;
}
/** The parts of each building, in the order of `buildings`; empty for sheds and landmarks. */
export const shapes = buildings.map((b, i) => (tower(b) || b.style === "low" ? shape(b, i) : []));
/** Everything that can be landed on or flown into, as boxes from the ground to `top`. */
export const solids = [
  { ...concourse, top: LAND + 23 }, ...props,
  ...buildings.flatMap((b, i) => {
    const top = LAND + b.h, last = shapes[i].at(-1), box = (w: number, d: number, top: number) => ({ x: b.x, z: b.z, w, d, top });
    if (!last) return [box(b.w, b.d, top)];
    const parts = shapes[i].map(({ x, z, w, d, y1 }) => ({ x, z, w, d, top: y1 }));
    if (!tower(b)) return parts;
    return [box(b.w + 8, b.d + 8, LAND + 4), ...parts, ...(b.h > 60 ? [{ x: last.x, z: last.z, w: 8, d: 8, top: top + 4 }] : [])];
  }),
];

/** Bridge and pier supports. */
export const pillars = decks.flatMap(d => (d.kind === "pier" ? [0.3, 0.6, 0.9] : [0.35, 0.5, 0.65]).map(t => ({
  at: snap([d.a[0] + (d.b[0] - d.a[0]) * t, d.a[1] + (d.b[1] - d.a[1]) * t]), w: d.kind === "road" ? 8 : 2,
})));
/** Yacht pontoons in the marina, running along x. */
export const pontoons = [420, 432, 460].map(py => ({ x0: Math.round(m(420, py)[0]), x1: Math.round(m(py === 460 ? 456 : 470, py)[0]), z: snap(m(420, py))[1] }));
/** Whether a small boat fits here with room to turn: open water, or under the high part of a bridge. */
export const afloat = ([x, z]: P) => [0, 1, 2, 3, 4, 5, 6, 7, 8].every(i => {
  const r = i && 2.7, q: P = [x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r], c = snap(q), d = deckAt(c);
  return !onLand(c) && (!d || d.y > 4.5) && Math.abs(q[0]) < 2500 && Math.abs(q[1]) < 1900
    && ![...pillars, ...bluePiers, ...mangroves].some(p => Math.max(Math.abs(q[0] - p.at[0]), Math.abs(q[1] - p.at[1])) < p.w / 2)
    && !pontoons.some(p => q[0] > p.x0 - 2 && q[0] < p.x1 + 2 && Math.abs(q[1] - p.z) < 17);
});

/** Points every `step` metres along a line, `off` metres to its side, with the heading there. */
export function* along(pts: P[], step: number, off = 0) {
  let next = step / 2, run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az, l = Math.hypot(dx, dz);
    for (; l && next <= run + l; next += step) {
      const t = (next - run) / l;
      yield { p: [ax + dx * t - (dz / l) * off, az + dz * t + (dx / l) * off] as P, rot: Math.atan2(dz, dx) };
    }
    run += l;
  }
}

/** Evenly spaced points with walking height, for things that move. */
export type Route = { pts: P[]; y: number[]; step: number; closed: boolean };
function route(pts: P[], closed: boolean): Route {
  const p = closed ? pts.slice(0, -1) : pts; // a closed line repeats its first point
  return { pts: p, y: p.map(q => deckAt(q)?.y ?? LAND), step: len(p[0], p[1]), closed };
}
const nearest = (q: P) => ring.pts.reduce((best, p, i) => (len(p, q) < len(ring.pts[best], q) ? i : best), 0);
export const routes = {
  ring: route(ring.pts, true),
  /** In over the east bridge, round the island's east side, out over the south bridge. */
  through: route(smooth([
    ...trace("1500,560 1100,520 948,492 840,470 760,449 700,425 652,405"),
    ...[...ring.pts, ...ring.pts].slice(nearest(m(540, 543)), nearest(m(625, 388)) + (nearest(m(625, 388)) < nearest(m(540, 543)) ? ring.pts.length : 0) + 1).filter((_, i) => i % 6 === 3).reverse(),
    ...trace("570,553 622,605 640,625 600,665 480,760 300,860 0,980 -600,1060"),
  ]), false),
};
const parkLoop = [...circle(562, 362, 78 / M_PER_PX), m(562 + 78 / M_PER_PX, 362)];
export const beach = smooth(trace("687,398 682,420 668,455 650,485 632,520 618,550"));
export const walks = [
  { route: routes.ring, offs: [-15, 15], count: 100 },
  { route: route(smooth(trace("440,380 450,350 464,322 480,300 498,286")), false), offs: [-7, 7], count: 50 },
  { route: route(smooth(parkLoop.slice(0, -1), true), true), offs: [0], count: 26 },
  // South of the road bridge only, so nobody walks through its traffic.
  { route: route([...along(beach, 8, -9)].map(q => q.p).filter(p => p[1] > 5), false), offs: [-1.5, 1.5], count: 30 },
];

/** The two marine stations: 0 is Al Jadaf, 1 is the marina. Boats moor side-on at `b`. */
export const piers = [
  { name: "Al Jadaf", ...decks[4] },
  { name: "Creek Harbour Marina", ...decks[3] },
];
/** The abra's course from station 0 to station 1. It leaves and arrives square to the piers. */
export const crossing = (() => {
  const berth = 3.6, { a, b } = piers[0], l = len(a, b), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
  const start: P = [b[0] + ux * berth, b[1] + uz * berth], end: P = [piers[1].b[0] - berth, piers[1].b[1]];
  const pts: P[] = [start, [start[0] - uz * 14, start[1] + ux * 14],
    ...trace("419,92 418,112 411,160 395,220 378,290 368,350 370,405 384,438 410,449 436,452 450,452.5"), [end[0], end[1] + 12], end];
  return new CatmullRomCurve3(pts.map(([x, z]) => new Vector3(x, 0, z)), false, "centripetal");
})();

/** Blue Line supports, kept off roads, piers and the abra's course. */
export const bluePiers = (() => {
  const course = crossing.getSpacedPoints(300).map((p): P => [p.x, p.z]);
  return [...along(blueLine.pts, 40)].map(q => ({ at: snap(q.p), w: 4 })).filter(({ at }) => lineDist(at, course) > 14
    && [...roads, ...streets].every(r => lineDist(at, r.pts, r === ring) > r.width / 2 + 3) && decks.every(d => segDist(at, d.a, d.b) > d.width / 2 + 5));
})();
/** Mangroves in the shallows of Ras Al Khor, off the south shore. */
export const mangroves = (() => {
  const r = rng(61), out: { at: P; w: number }[] = [];
  for (let i = 0; i < 1500 && out.length < 120; i++) {
    const at = snap([-1500 + r() * 1200, 700 + r() * 900]), shore = coastDist(at);
    if (!onLand(at) && shore > 5 && shore < 50 && out.every(o => len(o.at, at) > 7)) out.push({ at, w: 4 });
  }
  return out;
})();
