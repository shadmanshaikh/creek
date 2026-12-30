// The player: walking, flying, riding the abra, and the first/third person camera.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createAbra, createWake, landing } from "./abra";
import { purchase } from "./items";
import { afloat, blocked, groundAt, inBox, LAND, onLand, piers, shop, solids, type P } from "./map";
import { box, createPerson, flatColors } from "./person";
import type { Save } from "./save";
import type { Noise } from "./sound";
import { models } from "./vehicles";

const EYE = 1.7, WALK = 5, RUN = 14, FLY = 90, BOARDING = 0.9; // metres, metres per second, seconds
const FARE = 4; // dirhams
/** Speeds in m/s, distances in metres. `up` and `back` place the driver, `nose` is the clearance kept ahead, `view` the camera distance. */
const CRAFT = {
  scooter: { top: 24, pull: 0.9, turn: 2, lean: 0.35, nose: 0.6, up: 0.25, back: 0.45, sit: 0.5, view: 6, shadow: [2.6, 1] },
  car: { top: 38, pull: 0.7, turn: 1.8, lean: -0.05, nose: 2.2, up: -0.2, back: 0, sit: 1, view: 9, shadow: [5.8, 2.5] },
  boat: { top: 28, pull: 0.5, turn: 1.4, lean: 0.2, nose: 0, up: 0.58, back: 0.5, sit: 1, view: 10, shadow: [0, 0] },
};
export type Craft = keyof typeof CRAFT;
const HULL = 0.35; // height of the boat's bottom, just under the waterline
const TANK = 8, REFILL = 3, CLIMB = 14, GLIDE = 20; // jet booster: seconds of thrust, seconds to refill, m/s up, m/s forward
const { damp, clamp, lerp, smoothstep } = THREE.MathUtils;

/** Solid for the camera: the shop podium, then the tower above it. */
const over = (s: (typeof solids)[number], x: number, z: number, grow: number) => Math.abs(x - s.x) < s.w / 2 + grow && Math.abs(z - s.z) < s.d / 2 + grow;
const solid = (x: number, y: number, z: number) => y < (groundAt([x, z]) ?? 0.9) + 0.25 || solids.some(s => y < s.top + 1.3 && over(s, x, z, 0.4));

/** Highest ground, deck or roof within a step of `feet` or below it; null over open water. */
function floorAt([x, z]: P, feet: number) {
  const ground = groundAt([x, z]);
  let y = ground !== null && ground <= feet + 1 ? ground : -1;
  for (const s of solids) if (s.top > y && s.top <= feet + 1 && over(s, x, z, 0.6)) y = s.top;
  return y < 0 ? null : y;
}
/** Whether a wall or quay stands in the way at this height. */
const wall = ([x, z]: P, feet: number) => solids.some(s => s.top > feet + 1 && over(s, x, z, 0.6)) || (feet < LAND - 1 && onLand([x, z]));

/** Closest point around `p` that passes `test`, or null. */
function nearest(p: P, far: number, test: (q: P) => boolean): P | null {
  for (let r = 0; r <= far; r++)
    for (let i = 0; i < 24; i++) {
      const q: P = [p[0] + Math.cos((i * Math.PI) / 12) * r, p[1] + Math.sin((i * Math.PI) / 12) * r];
      if (test(q)) return q;
    }
  return null;
}

export function createPlayer(scene: THREE.Scene, camera: THREE.PerspectiveCamera, keys: Set<string>, save: Save) {
  const abra = createAbra(scene), body = createPerson(0x1f9e94, 0x3b4a78, 0xc58c66);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -24 }));
  const parked = (id: Craft) => {
    const o = new THREE.Mesh(models[id](), flatColors);
    o.visible = false; // until its first ride
    o.rotation.order = "YXZ";
    scene.add(o);
    return o;
  };
  const meshes = { scooter: parked("scooter"), car: parked("car"), boat: parked("boat") }, wake = createWake(scene, 2.4, 0.7);
  const pack = new THREE.Mesh(models.jet(), flatColors), flame = new THREE.Mesh(mergeGeometries([-0.32, 0.32].flatMap(z => [box(0, -0.4, z, 0.22, 0.8, 0.22, 0xff8a2e), box(0, -0.25, z, 0.26, 0.5, 0.12, 0xfff0a8)])), new THREE.MeshBasicMaterial({ vertexColors: true }));
  pack.position.set(-0.34, 0.25, 0);
  pack.add(flame);
  body.group.add(pack);
  scene.add(body.group, shadow);

  /** Eye position. The camera sits here in first person. */
  const pos = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), velocity = new THREE.Vector3(), wish = new THREE.Vector3();
  const seat = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), back = new THREE.Vector3();
  let mode: "walk" | "ride" | "fly" | "board" | "sail" | "leave" = "walk", safe: P = [0, 0], t = 0;
  let third = true, view = 1, reach = 4.5, room = 1, facing = 0, stride = 0, swing = 0, sit = 0, grip = 0;

  let craft: Craft = "scooter", throttle = 0, lean = 0; // speed along the heading, and tilt in turns
  let jet = false, fuel = TANK, air = false, rise = 0, thrust = false; // `rise` is the vertical speed while in the air
  let note = "", noted = 0;
  const say = (text: string) => { note = text; noted = 3; };
  const nearPier = () => Math.hypot(pos.x - piers[abra.dock].b[0], pos.z - piers[abra.dock].b[1]) < 9;

  const nearBoat = () => mode === "walk" && !air && nearPier();
  const nearShop = () => (mode === "walk" || mode === "ride") && inBox([pos.x, pos.z], shop, 18);

  const axis = (a: string[], b: string[]) => Number(a.some(k => keys.has(k))) - Number(b.some(k => keys.has(k)));
  const steering = () => ({ fwd: axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]), right: axis(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]) });

  /** Moves by `velocity`, one axis at a time, to slide along walls and edges. `free` also gets the direction of the step. */
  function slide(dt: number, free: (p: P, sx: number, sz: number) => boolean) {
    for (const k of ["x", "z"] as const) {
      const step = velocity[k] * dt, p: P = k === "x" ? [pos.x + step, pos.z] : [pos.x, pos.z + step];
      if (free(p, k === "x" ? Math.sign(step) : 0, k === "z" ? Math.sign(step) : 0)) [pos.x, pos.z] = p;
      else velocity[k] = 0;
    }
  }

  function ride(dt: number) {
    const { top, pull, turn: agility, lean: tilt, nose, up } = CRAFT[craft], mesh = meshes[craft];
    const { fwd, right } = steering(), braking = fwd * throttle < 0;
    throttle = damp(throttle, fwd > 0 ? top : fwd * 5, braking ? 2.5 : fwd ? pull : 0.7, dt);
    // Tighter turns at low speed, none at a standstill, mirrored in reverse.
    const turn = -right * clamp(throttle / 4, -1, 1) * (agility / (1 + Math.abs(throttle) / 20)) * dt;
    facing += turn;
    camera.rotateOnWorldAxis(camera.up, turn); // the view turns along; the mouse still looks around
    lean = damp(lean, right * clamp(throttle / top, 0, 1) * tilt, 8, dt);
    const ux = Math.cos(facing), uz = -Math.sin(facing);
    velocity.set(ux * throttle, 0, uz * throttle);
    if (craft === "boat") slide(dt, afloat);
    else {
      const now = groundAt([pos.x, pos.z]);
      slide(dt, (p, sx, sz) => {
        const h = groundAt(p), front: P = [p[0] + sx * nose, p[1] + sz * nose];
        return h !== null && Math.abs(h - (now ?? h)) < 1 && groundAt(front) !== null && !blocked(p) && !blocked(front);
      });
      safe = [pos.x, pos.z];
    }
    pos.y = damp(pos.y, (craft === "boat" ? HULL : groundAt(safe) ?? 0) + up + EYE, 14, dt);
    throttle = damp(throttle, velocity.x * ux + velocity.z * uz, 6, dt); // walls take speed out, less when only grazed
    mesh.position.set(pos.x, pos.y - EYE - up, pos.z);
    mesh.rotation.set(lean, facing, craft === "boat" ? clamp(throttle / top, 0, 1) * 0.07 : 0); // the bow lifts at speed
  }

  function walk(dt: number) {
    const { fwd, right } = steering();
    const fast = keys.has("ShiftLeft") || keys.has("ShiftRight"), flying = mode === "fly";
    camera.getWorldDirection(dir);
    side.crossVectors(dir, camera.up).normalize();
    if (!flying) dir.crossVectors(camera.up, side); // level heading, even when looking up or down
    wish.set(0, 0, 0).addScaledVector(dir, fwd).addScaledVector(side, right);
    if (wish.lengthSq()) wish.normalize().multiplyScalar(flying ? FLY * (fast ? 3 : 1) : air ? GLIDE : fast ? RUN : WALK);
    for (const k of ["x", "y", "z"] as const) velocity[k] = damp(velocity[k], wish[k], air ? 4 : 11, dt); // ease in and out of every step
    if (flying) {
      pos.addScaledVector(velocity, dt);
      pos.y = clamp(pos.y + axis(["Space"], ["KeyC"]) * FLY * dt, 3, 2500);
      return;
    }
    // Without the booster only roof edges can be stepped off; quays and bridge sides hold you back.
    const feet = pos.y - EYE, here = floorAt([pos.x, pos.z], feet), loose = jet || air || here !== groundAt([pos.x, pos.z]);
    slide(dt, p => {
      const to = floorAt(p, feet);
      return !wall(p, feet) && (loose || (to !== null && Math.abs(to - here!) < 1));
    });
    const floor = floorAt([pos.x, pos.z], feet);
    thrust = jet && keys.has("Space") && fuel > 0;
    if (!thrust && floor !== null && feet <= floor + (air ? 0.05 : 0.9)) {
      air = false;
      rise = 0;
      fuel = Math.min(TANK, fuel + (dt * TANK) / REFILL);
      safe = [pos.x, pos.z];
      pos.y = damp(pos.y, floor + EYE, 14, dt);
      return;
    }
    air = true;
    if (thrust) fuel = Math.max(0, fuel - dt);
    rise = thrust ? damp(rise, CLIMB, 2.5, dt) : Math.max(rise - 20 * dt, -24);
    pos.y = Math.max(pos.y + rise * dt, (floor ?? -9) + EYE); // never through the surface below
    if (floor === null && pos.y < EYE) {
      goTo({ at: safe });
      say("Splash! Back on dry land");
    }
  }

  /** Hop between pier and seat: an arc that starts and ends gently. */
  function hop(dt: number) {
    t = Math.min(1, t + dt / BOARDING);
    const k = smoothstep(t, 0, 1);
    pos.lerpVectors(from, to, k);
    pos.y += Math.sin(k * Math.PI) * 0.7;
  }

  function animate(dt: number) {
    const speed = mode === "walk" ? (air ? 0 : Math.hypot(velocity.x, velocity.z)) : mode === "board" || mode === "leave" ? 3 : 0;
    const riding = mode === "ride", seated = mode === "sail" || (mode === "board" && t > 0.6);
    stride += dt * (3 + speed * 1.35) * Number(speed > 0.2);
    swing = damp(swing, clamp(speed / 7, 0, 1), 10, dt);
    sit = damp(sit, riding ? CRAFT[craft].sit : Number(seated), 9, dt);
    grip = damp(grip, Number(riding), 9, dt);
    body.pose(Math.sin(stride) * swing, sit, grip * 0.9);

    let aim = facing;
    if (seated) aim = abra.seatHeading();
    else if (mode === "board" || mode === "leave") aim = Math.atan2(from.z - to.z, to.x - from.x);
    else if (!riding && Math.hypot(velocity.x, velocity.z) > 0.4) aim = Math.atan2(-velocity.z, velocity.x);
    facing += Math.atan2(Math.sin(aim - facing), Math.cos(aim - facing)) * (1 - Math.exp(-10 * dt)); // the short way round
    const feet = pos.y - EYE;
    const saddle = grip * CRAFT[craft].back; // the seat is behind the vehicle's middle
    body.group.position.set(pos.x - Math.cos(facing) * saddle, feet + Math.abs(Math.sin(stride)) * swing * 0.06, pos.z + Math.sin(facing) * saddle);
    body.group.rotation.set(riding ? lean : 0, facing, 0, "YXZ");
    const inside = mode === "fly" || (riding && craft === "car");
    body.group.visible = !inside && view > 0.22; // hidden once the camera is inside the head
    pack.visible = jet;
    flame.visible = thrust && mode === "walk";
    flame.scale.y = 0.7 + Math.random() * 0.6;
    const [long, wide] = riding ? CRAFT[craft].shadow : [1, 1];
    shadow.visible = (mode === "walk" || (riding && craft !== "boat")) && (floorAt([pos.x, pos.z], feet) !== null);
    shadow.scale.set(long, 1, wide);
    shadow.rotation.y = facing;
    shadow.position.set(pos.x, (floorAt([pos.x, pos.z], feet) ?? 0) + 0.03, pos.z);
  }

  /** Slides the camera between the eyes and a spot behind the shoulder, pulling in when something is in the way. */
  function follow(dt: number) {
    view = damp(view, Number(third && mode !== "fly"), 5, dt);
    if (view < 0.001) view = 0;
    reach = damp(reach, mode === "walk" ? (air ? 7 : 4.5) : mode === "ride" ? CRAFT[craft].view : 8, 2.5, dt);
    camera.getWorldDirection(dir);
    side.crossVectors(dir, camera.up).normalize();
    back.copy(dir).multiplyScalar(-reach).addScaledVector(side, 0.7);
    back.y += 0.45;
    let free = 1;
    if (view) for (let i = 1; i <= 12; i++) {
      const k = i / 12;
      if (solid(pos.x + back.x * k, pos.y + back.y * k, pos.z + back.z * k)) {
        free = (i - 1) / 12;
        break;
      }
    }
    room = free < room ? free : damp(room, free, 4, dt); // in at once, out gently
    camera.position.copy(pos).addScaledVector(back, view * room);
  }

  function goTo({ at, look }: { at: P; look?: P }) {
    if (mode === "board" || mode === "sail" || mode === "leave") abra.moor(abra.dock); // jumped off mid-crossing
    mode = "walk";
    sit = rise = 0;
    air = false;
    velocity.set(0, 0, 0);
    pos.set(at[0], groundAt(at)! + EYE, at[1]);
    safe = at;
    if (!look) return;
    camera.position.copy(pos);
    camera.lookAt(look[0], pos.y, look[1]);
    facing = Math.atan2(at[1] - look[1], look[0] - at[0]);
  }

  /** Steps out beside the vehicle, or ashore from the boat. Returns false when there is nowhere to stand. */
  function getOff() {
    const here: P = [pos.x, pos.z], ux = Math.cos(facing), uz = -Math.sin(facing);
    const dry = (q: P) => (groundAt(q) ?? 99) < LAND + 1 && !blocked(q);
    let to: P | null = here;
    if (craft === "boat") to = nearest(here, 12, dry);
    else if (craft === "car") to = [1.7, -1.7].map((k): P => [pos.x + uz * k, pos.z - ux * k]).find(q => floorAt(q, pos.y - EYE) !== null && !blocked(q)) ?? here;
    if (!to) {
      say("Get closer to the shore first");
      return false;
    }
    [pos.x, pos.z] = safe = to;
    pos.y = Math.max(pos.y, groundAt(to)! + EYE); // up on to the pier, not under it
    velocity.set(0, 0, 0);
    mode = "walk";
    return true;
  }

  return {
    pos,
    body: body.group,
    goTo,
    /** True while the jet booster holds the player up, or during a fall. */
    get airborne() { return air && mode === "walk"; },
    get status() { return jet ? `Jet fuel: ${Math.round((fuel / TANK) * 100)}% (hold Space)` : ""; },
    abra,
    get sailing() { return mode === "sail" || mode === "board"; },
    get onFoot() { return mode === "walk"; },
    /** Heading and speed on the scooter or in the car, else null. */
    get driving() { return mode === "ride" && craft !== "boat" ? { heading: facing, speed: throttle } : null; },
    /** Stops the vehicle dead, after a collision. */
    crash() { throttle = 0; },
    /** True at the wheel of the car. */
    get inCar() { return mode === "ride" && craft === "car"; },
    get riding() { return mode === "ride"; },
    get noise(): Noise {
      return {
        step: Math.floor(stride / Math.PI), thrust, wind: mode === "fly" ? Math.min(1, velocity.length() / FLY) : 0,
        engine: mode === "ride" ? { craft, pace: Math.min(1, Math.abs(throttle) / CRAFT[craft].top) } : mode === "sail" ? { craft: "abra", pace: 0.5 } : null,
      };
    },
    buy(i: number) {
      Object.assign(save, purchase(i, save.wallet, save.owned));
    },
    get prompt() {
      if (noted > 0) return note;
      if (mode === "ride" && craft !== "boat" && nearPier()) return "Get off to board the abra";
      if (nearShop()) return "Press Esc, then click Shop";
      if (nearBoat()) return save.wallet < FARE ? `The abra costs ${FARE} Dhs. You have ${save.wallet} Dhs` : `Press E to take the abra to ${piers[1 - abra.dock].name} (${FARE} Dhs)`;
      return mode === "sail" ? "Crossing Dubai Creek. Press E to skip the ride" : "";
    },
    setThird(v: boolean) { third = v; },
    /** Gets off, or on to an owned vehicle wherever it was left. The boat needs water nearby. */
    toggleRide(id: Craft) {
      if (mode === "ride") return getOff();
      if (mode !== "walk" || air || !save.owned.includes(id)) return;
      const here: P = [pos.x, pos.z], at = id === "boat" ? nearest(here, 20, q => afloat(q) && Math.hypot(q[0] - abra.boat.position.x, q[1] - abra.boat.position.z) > 9) : groundAt(here) === floorAt(here, pos.y - EYE) && here;
      if (!at) return say(id === "boat" ? "Go to the water's edge to use the boat" : "No driving on the roof");
      [pos.x, pos.z] = at;
      mode = "ride";
      craft = id;
      meshes[id].visible = true;
      throttle = lean = 0;
      camera.getWorldDirection(dir);
      facing = Math.atan2(-dir.z, dir.x);
    },
    toggleJet() { if (save.owned.includes("jet")) jet = !jet; },
    toggleFly() {
      if (mode === "walk") mode = "fly";
      else if (mode === "fly") {
        mode = "walk";
        velocity.set(0, 0, 0);
        const here: P = [pos.x, pos.z];
        goTo({ at: groundAt(here) === null || blocked(here) ? safe : here });
      }
    },
    use() {
      if (mode === "sail") abra.skip();
      if (!nearBoat() || save.wallet < FARE) return;
      save.wallet -= FARE;
      mode = "board";
      t = 0;
      velocity.set(0, 0, 0);
      from.copy(pos);
    },
    update(dt: number) {
      const arrived = abra.update(dt), sailingOwn = mode === "ride" && craft === "boat";
      wake(dt, pos.x, pos.z, Math.cos(facing), -Math.sin(facing), sailingOwn ? Math.max(0, throttle) : 0);
      noted -= dt;
      thrust = false;
      abra.boat.updateMatrixWorld();
      abra.seat(seat).y += EYE;
      if (mode === "walk" || mode === "fly" || mode === "ride") {
        (mode === "ride" ? ride : walk)(dt);
        // Out of sight, the boat returns to whichever station the player is closer to.
        const [near, far] = [abra.dock, 1 - abra.dock].map(i => Math.hypot(pos.x - piers[i].b[0], pos.z - piers[i].b[1]));
        if (near > 700 && far < near) abra.moor(1 - abra.dock);
      } else if (mode === "sail") {
        pos.copy(seat);
        if (arrived) {
          const [x, z] = landing(abra.dock);
          mode = "leave";
          t = 0;
          from.copy(pos);
          to.set(x, groundAt([x, z])! + EYE, z);
        }
      } else {
        if (mode === "board") to.copy(seat);
        hop(dt);
        if (t === 1) {
          if (mode === "board") abra.depart();
          else safe = [pos.x, pos.z];
          mode = mode === "board" ? "sail" : "walk";
        }
      }
      animate(dt);
      follow(dt);
    },
  };
}
