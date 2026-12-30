// Things that move: cars and pedestrians. Drawn as a few instanced meshes, updated every frame.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { box } from "./person";
import { chats } from "./spots";
import { kerbside, loops, type Hit } from "./traffic";
import { along, decks, groundAt, LAND, lineDist, rng, roads, routes, walks, type P, type Route } from "./map";

/** Car facing +x. The cabin is separate, with its middle at the bottom of the windows, so that traffic can vary it. */
export function carGeometry(paint = 0xffffff) {
  const wheels = [-1.35, 1.35].flatMap(x => [-0.85, 0.85].map(z => box(x, 0.35, z, 0.7, 0.7, 0.3, 0x141416)));
  const body = mergeGeometries([box(0, 0.75, 0, 4.4, 0.7, 1.8, paint), ...wheels]);
  const cabin = mergeGeometries([box(0, 0.25, 0, 2.3, 0.5, 1.6, 0x16202a), box(0, 0.55, 0, 2.1, 0.12, 1.6, paint)]);
  const lights = mergeGeometries([-0.6, 0.6].flatMap(z => [box(2.2, 0.8, z, 0.1, 0.25, 0.4, 0xfff0c0), box(-2.2, 0.85, z, 0.1, 0.25, 0.4, 0xff2a18)]));
  return { body, cabin, lights };
}
/** Where the cabin sits on the body of an ordinary car. */
export const CABIN = { x: -0.4, y: 1.1 };

type Place = { x: number; y: number; z: number; rot: number; pitch: number };
/** `still`: stands there instead of following the route. */
type Mover = { route: Route; s: number; dir: 1 | -1; off: number; speed: number; size: THREE.Vector3; phase: number; still?: Place };

const TURN = 3.4; // seconds each line is shown
const TALKS = [
  ["Salam! Kaif halak?", "Alhamdulillah, all good!", "Karak after this?", "Always karak."],
  ["Did you see the sunset?", "Every day. Never gets old.", "Best view in Dubai."],
  ["The abra is still 4 dirhams.", "Cheapest boat ride in town!", "And no traffic."],
  ["I want a jet booster.", "2500 dirhams, habibi!", "Then I need a second job."],
  ["Creek Chicken is looking for waiters.", "20 dirhams a shift, I heard.", "Only if you are fast!"],
  ["Who left litter on the beach?", "Pick it up, they pay 2 dirhams.", "Yalla, let's go!"],
  ["I ran the promenade today.", "Did you beat the clock?", "Almost..."],
  ["Which karak is the best?", "Sunset Karak, of course.", "No way, Karak Garden!"],
  ["So hot today.", "This is winter, my friend.", "Let's find some shade."],
  ["Rent went up again.", "But look at that skyline.", "True. Worth it."],
];
const HELLOS = ["Salam!", "Marhaba!", "Hello, habibi!", "Nice day, no?", "Yalla, I'm late!"];

/** One speech bubble, moved to whoever talks near the player. */
function createBubble(scene: THREE.Scene) {
  const el = document.createElement("canvas"), c = el.getContext("2d")!, map = new THREE.CanvasTexture(el);
  el.width = 640;
  el.height = 96;
  map.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, toneMapped: false }));
  o.scale.set(5.6, 0.84, 1);
  o.visible = false;
  scene.add(o);
  let shown = "";
  return (text: string, at?: Place) => {
    o.visible = !!at;
    if (at) o.position.set(at.x, at.y + 2.75, at.z);
    if (!at || text === shown) return;
    shown = text;
    c.clearRect(0, 0, 640, 96);
    c.font = "bold 32px 'Courier New', monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const w = c.measureText(text).width + 32;
    c.fillStyle = "#1c1d21";
    c.fillRect(320 - w / 2, 0, w, 72);
    c.fillRect(308, 72, 24, 20);
    c.fillStyle = "#fff";
    c.fillRect(326 - w / 2, 6, w - 12, 60);
    c.fillRect(314, 66, 12, 20);
    c.fillStyle = "#1c1d21";
    c.fillText(text, 320, 37);
    map.needsUpdate = true;
  };
}

/** Position on a route at distance `s`, `off` metres to the right of travel. */
function locate({ route, s, dir, off, still }: Mover): Place {
  if (still) return still;
  const n = route.pts.length, k = (((s / route.step) % n) + n) % n, i = Math.floor(k), t = k - i, j = (i + 1) % n;
  const [ax, az] = route.pts[i], [bx, bz] = route.pts[j], l = Math.hypot(bx - ax, bz - az) || 1;
  const ux = ((bx - ax) / l) * dir, uz = ((bz - az) / l) * dir;
  // The last point of an open route has no successor: hide whoever is on it while they wrap to the start.
  const y = !route.closed && i === n - 1 ? -50 : route.y[i] + (route.y[j] - route.y[i]) * t;
  return { x: ax + (bx - ax) * t - uz * off, y, z: az + (bz - az) * t + ux * off, rot: -Math.atan2(uz, ux), pitch: Math.atan2(route.y[j] - route.y[i], l) * dir };
}

export function createLife(scene: THREE.Scene) {
  const r = rng(404), pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
    const o = new THREE.InstancedMesh(geo, mat, n);
    o.frustumCulled = false; // instances roam the whole map
    o.receiveShadow = true;
    scene.add(o);
    return o;
  };
  const blobMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -24 });
  const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, "YZX"), V = new THREE.Vector3(), color = new THREE.Color();
  const put = (o: THREE.InstancedMesh, i: number, x: number, y: number, z: number, ry: number, rz: number, s: THREE.Vector3) =>
    o.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, rz)), s));

  // Cars: moving ones share a speed per lane, so they never run into each other.
  const cars: Mover[] = [];
  for (const { route, off, count } of [{ route: routes.ring, off: 3, count: 12 }, { route: routes.through, off: 6.6, count: 40 }])
    for (const dir of [1, -1] as const)
      for (let i = 0; i < count; i++) {
        cars.push({ route, dir, off, speed: route.closed ? 9 : 14, phase: 0, size: new THREE.Vector3(0.94 + r() * 0.1, 0.95 + r() * 0.2, 1.03),
          s: ((i + r() * 0.6) / count) * route.pts.length * route.step });
      }
  for (const { route, count } of loops)
    for (let i = 0; i < count; i++)
      cars.push({ route, dir: 1, off: 0, speed: 8, phase: 0, size: new THREE.Vector3(0.94 + r() * 0.1, 0.95 + r() * 0.2, 1), s: ((i + r() * 0.6) / count) * route.pts.length * route.step });
  const parked: { p: P; rot: number }[] = [...kerbside];
  for (const road of roads.filter(q => q.width <= 10))
    for (const off of road.width === 8 ? [2.9] : [-3.8, 3.8])
      for (const { p, rot } of along(road.pts, 7.5, off))
        if (r() < 0.25 && roads.every(o => o === road || lineDist(p, o.pts) > o.width / 2 + 4) && decks.every(d => lineDist(p, [d.a, d.b]) > d.width / 2 + 2))
          parked.push({ p, rot: -rot + (off < 0 ? Math.PI : 0) });
  const { body, cabin, lights } = carGeometry(), paintwork = new THREE.MeshLambertMaterial({ vertexColors: true });
  const paints = [0xf2f2ee, 0xf2f2ee, 0xe2e0da, 0x15171a, 0x15171a, 0x8b8f94, 0x5b6067, 0x7a1f1c, 0x1d3557, 0xb89a68];
  const bodies = add(body, paintwork, cars.length);
  const lamps = add(lights, new THREE.MeshBasicMaterial({ vertexColors: true }), cars.length);
  const carBlobs = add(flat(), blobMat, cars.length);
  const blobSize = new THREE.Vector3(4.6, 1, 2), one = new THREE.Vector3(1, 1, 1);
  const cabins = add(cabin, paintwork, cars.length);
  /** A random car: saloon, hatchback, SUV, van or pickup by cabin length, height and place, in one paint or as a Dubai taxi with a red roof. */
  const model = () => {
    const [x, long, high] = pick([[-0.4, 1, 1], [-0.4, 1, 1], [-0.75, 1.15, 1.05], [-0.55, 1.35, 1.4], [-0.1, 1.72, 1.8], [0.3, 0.75, 1.2]]), paint = pick(paints), taxi = high < 1.1 && r() < 0.25;
    return { x, size: new THREE.Vector3(long * (0.95 + r() * 0.1), high * (0.93 + r() * 0.14), 1), body: taxi ? 0xe9dcb8 : paint, roof: taxi ? 0xc8202c : paint };
  };
  const putCabin = (o: THREE.InstancedMesh, i: number, { x, size }: ReturnType<typeof model>, at: Place, tall = 1) =>
    put(o, i, at.x + Math.cos(at.rot) * x, at.y + CABIN.y * tall + Math.sin(at.pitch) * x, at.z - Math.sin(at.rot) * x, at.rot, at.pitch, size);
  const models = cars.map(model);
  models.forEach((q, i) => (bodies.setColorAt(i, color.set(q.body)), cabins.setColorAt(i, color.set(q.roof))));
  // Parked cars never move, so they are drawn in 400 m squares that can be skipped when out of view.
  const squares = new Map<string, typeof parked>(), lots: { o: THREE.InstancedMesh; x: number; z: number }[] = [];
  for (const q of parked) {
    const k = q.p.map(v => Math.floor(v / 400)).join();
    squares.get(k)?.push(q) ?? squares.set(k, [q]);
  }
  for (const [k, list] of squares) {
    const still = add(body, paintwork, list.length), tops = add(cabin, paintwork, list.length), [x, z] = k.split(",").map(v => (Number(v) + 0.5) * 400);
    list.forEach(({ p, rot }, i) => {
      const q = model();
      put(still, i, p[0], LAND, p[1], rot, 0, one);
      putCabin(tops, i, q, { x: p[0], y: LAND, z: p[1], rot, pitch: 0 });
      still.setColorAt(i, color.set(q.body));
      tops.setColorAt(i, color.set(q.roof));
    });
    for (const o of [still, tops]) {
      o.frustumCulled = true;
      o.computeBoundingSphere();
      lots.push({ o, x, z });
    }
  }

  // People: torso and head move as one, four limbs swing from hip and shoulder.
  const people: Mover[] = [];
  for (const { route, offs, count } of walks)
    for (let i = 0; i < count; i++) {
      const h = 0.88 + r() * 0.2, b = h * (0.88 + r() * 0.28);
      people.push({ route, dir: r() < 0.5 ? 1 : -1, off: pick(offs) + (r() - 0.5) * 2, speed: 1.1 + r() * 0.5, phase: r() * 6, size: new THREE.Vector3(b, h, b), s: r() * route.pts.length * route.step });
    }
  const groups = chats.map(([x, z], g) => {
    const first = people.length, size = 2 + (g % 2);
    for (let i = 0; i < size; i++) {
      const t = g + (i / size) * Math.PI * 2, h = 0.88 + r() * 0.2, b = h * (0.88 + r() * 0.28); // in a ring, facing its middle
      people.push({ route: walks[0].route, s: 0, dir: 1, off: 0, speed: 0, phase: 0, size: new THREE.Vector3(b, h, b),
        still: { x: x + Math.cos(t) * 0.8, y: groundAt([x, z])!, z: z + Math.sin(t) * 0.8, rot: Math.PI - t, pitch: 0 } });
    }
    return { x, z, first, size, talk: TALKS[g % TALKS.length] };
  });
  const speakers = new Set<number>(), bubble = createBubble(scene);
  let time = 0;
  const cloth = new THREE.MeshLambertMaterial({ vertexColors: true });
  const torso = add(box(0, 1.15, 0, 0.28, 0.66, 0.5), cloth, people.length);
  const head = add(mergeGeometries([
    box(0, 1.72, 0, 0.46, 0.46, 0.46),
    box(0.232, 1.72, -0.11, 0.01, 0.07, 0.09, 0x222222), box(0.232, 1.72, 0.11, 0.01, 0.07, 0.09, 0x222222),
  ]), cloth, people.length);
  const hair = add(mergeGeometries([box(-0.02, -0.07, 0, 0.5, 0.14, 0.5), box(-0.2, -0.22, 0, 0.12, 0.44, 0.5)]), cloth, people.length); // hangs from the crown, so a taller scale is longer hair
  const robes = add(box(0, 0.45, 0, 0.32, 0.78, 0.52), cloth, people.length);
  const limbs = add(box(0, -0.38, 0, 0.23, 0.8, 0.23), cloth, people.length * 4);
  const feet = add(flat(), blobMat, people.length), footSize = new THREE.Vector3(0.6, 1, 0.6);
  const looks = people.map((_, i) => {
    // Kandura with a white headdress, abaya with a black one, or a shirt and trousers with hair or a cap.
    const dress = r(), robe = dress < 0.35, top = dress < 0.2 ? 0xf4f1ea : robe ? 0x1b1b1f : pick([0xf4f1ea, 0x2f4a6d, 0x8c3b2e, 0x6d7f5b, 0xc9b28a, 0x4a4a52, 0x3f8f8a, 0xd08a3c]);
    const legs = robe ? top : pick([0x22252c, 0x31415e, 0xb9ab90, 0x3c3a38]);
    torso.setColorAt(i, color.set(top));
    robes.setColorAt(i, color.set(top));
    hair.setColorAt(i, color.set(robe ? top : pick([0x2a1a12, 0x2a1a12, 0x15110f, 0x5a3a22, 0x8a8a88, 0xb5443a, 0x2f4a6d])));
    head.setColorAt(i, color.set(pick([0xc58c66, 0x9a6544, 0xe0b08c, 0x6e4630])));
    for (let k = 0; k < 4; k++) limbs.setColorAt(i * 4 + k, color.set(k < 2 ? legs : top));
    return { robe, hair: new THREE.Vector3(1.04, robe ? 1.7 : 0.9 + r() * r() * 1.2, 1.06) };
  });
  const none = new THREE.Vector3(), hairSize = new THREE.Vector3();
  const limbSize = new THREE.Vector3();

  /** Whether the point is inside a car's outline grown by half a scooter. */
  const inCar = (x: number, z: number, cx: number, cz: number, rot: number) => {
    const dx = x - cx, dz = z - cz, c = Math.cos(rot), s = Math.sin(rot);
    return Math.abs(dx * c - dz * s) < 2.5 && Math.abs(dx * s + dz * c) < 1.3;
  };
  /** What the front of a vehicle at x, z is running into. Being run into from behind does not count. */
  const hit = (x: number, z: number, heading: number): Hit => {
    const fx = x + Math.cos(heading) * 1.8, fz = z - Math.sin(heading) * 1.8;
    const close = (a: number, b: number) => Math.abs(a - fx) < 4 && Math.abs(b - fz) < 4 && (a - x) * Math.cos(heading) - (b - z) * Math.sin(heading) > 0;
    for (const c of people) {
      const a = locate(c);
      if (close(a.x, a.z) && Math.hypot(a.x - fx, a.z - fz) < 1.1) return "person";
    }
    for (const c of cars) {
      const a = locate(c);
      if (close(a.x, a.z) && inCar(fx, fz, a.x, a.z, a.rot)) return "car";
    }
    return parked.some(({ p, rot }) => close(p[0], p[1]) && inCar(fx, fz, p[0], p[1], rot)) ? "car" : null;
  };

  return { hit, update: (dt: number, eye: THREE.Vector3) => {
    for (const { o, x, z } of lots) o.visible = Math.hypot(x - eye.x, eye.y, z - eye.z) < 1100;
    cars.forEach((c, i) => {
      c.s += c.speed * c.dir * dt;
      const a = locate(c);
      put(bodies, i, a.x, a.y + 0.07, a.z, a.rot, a.pitch, c.size);
      putCabin(cabins, i, models[i], { ...a, y: a.y + 0.07 }, c.size.y);
      put(lamps, i, a.x, a.y + 0.07, a.z, a.rot, a.pitch, c.size);
      put(carBlobs, i, a.x, a.y + 0.12, a.z, a.rot, a.pitch, blobSize);
    });
    time += dt;
    const line = Math.floor(time / TURN), far = (x: number, z: number) => Math.hypot(x - eye.x, eye.y - LAND - 1.7, z - eye.z);
    speakers.clear();
    let says = "", who: Place | undefined, best = 14;
    for (const { x, z, first, size, talk } of groups) {
      const i = first + (line % talk.length) % size, d = far(x, z);
      speakers.add(i);
      if (d < best) [best, says, who] = [d, talk[line % talk.length], locate(people[i])];
    }
    if (!who) {
      best = 5;
      for (let i = 0; i < groups[0].first; i++) {
        const a = locate(people[i]), d = far(a.x, a.z);
        if (d < best) [best, says, who] = [d, HELLOS[i % HELLOS.length], a];
      }
    }
    bubble(says, who);
    people.forEach((c, i) => {
      c.s += c.speed * c.dir * dt;
      c.phase += c.speed * dt * 4.1;
      const { robe, hair: cut } = looks[i], a = locate(c), swing = Math.sin(c.phase) * (robe ? 0.2 : 0.48), y = a.y + 0.03 + Math.abs(Math.cos(c.phase)) * 0.03, h = c.size.y;
      put(torso, i, a.x, y, a.z, a.rot, 0, c.size);
      put(head, i, a.x, y, a.z, a.rot, 0, c.size);
      put(hair, i, a.x, y + 1.97 * h, a.z, a.rot, 0, hairSize.copy(cut).multiply(c.size));
      put(robes, i, a.x, y, a.z, a.rot, 0, robe ? c.size : none);
      put(feet, i, a.x, a.y + 0.09, a.z, a.rot, 0, footSize);
      for (let k = 0; k < 4; k++) {
        const leg = k < 2, out = (k % 2 ? 1 : -1) * (leg ? 0.125 : 0.36) * c.size.z;
        put(limbs, i * 4 + k, a.x + Math.sin(a.rot) * out, y + (leg ? 0.82 : 1.44) * h, a.z + Math.cos(a.rot) * out, a.rot,
          !leg && speakers.has(i) ? 0.8 + Math.sin(time * 5 + k * 2) * 0.4 : (k % 2 ? 1 : -1) * (leg ? swing : -swing * 0.7), limbSize.set(c.size.x, leg ? h : h * 0.84, c.size.z));
      }
    });
    for (const o of [bodies, cabins, lamps, carBlobs, torso, head, hair, robes, feet, limbs]) o.instanceMatrix.needsUpdate = true;
  } };
}
