// The abra: a double-ended wooden boat that crosses between the two marine stations.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { crossing, piers, type P } from "./map";
import { HIP, box, createPerson, flatColors } from "./person";

const SPEED = 14, PUSH = 2.2; // cruising speed in m/s, and how hard it speeds up and slows down
const LENGTH = crossing.getLength(), BENCH = 1.8, FOAM = 40;
/** Where the player sits, in boat space: the side that faces the skyline. */
const SEAT = new THREE.Vector3(1.5, BENCH - HIP + 0.1, -0.45);

function hull() {
  const wood = 0x8a5a34, dark = 0x5e3b22, cream = 0xf0e2c0, red = 0xb5443a, parts = [
    box(0, 0.75, 0, 7.4, 1.1, 3.2, wood), box(0, 1.32, 0, 7, 0.06, 2.9, 0xb98a5a),
    box(0, 4.1, 0, 7, 0.22, 3.4, cream),
  ];
  for (const s of [-1, 1]) {
    parts.push(box(s * 4.1, 0.95, 0, 0.8, 1.1, 2.4, wood), box(s * 4.8, 1.25, 0, 0.6, 1.1, 1.4, wood), box(s * 5.25, 1.65, 0, 0.3, 1.1, 0.6, dark));
    parts.push(box(0, 1.4, s * 1.55, 7.4, 0.24, 0.14, dark), box(s * 1.9, 1.56, 0, 2.6, 0.48, 1, dark), box(s * 1.9, 1.8, 0, 2.7, 0.06, 1.1, 0xa87c4f));
    for (const z of [-1.45, 1.45]) parts.push(box(s * 3.2, 2.7, z, 0.14, 2.7, 0.14, dark));
    for (let i = 0; i < 7; i++) parts.push(box(i - 3, 3.86, s * 1.66, 1, 0.3, 0.08, i % 2 ? cream : red));
  }
  return mergeGeometries(parts);
}

/** Foam behind a boat that moves along the unit vector (ux, uz); `stern` and `half` say where it leaves the hull. */
export function createWake(scene: THREE.Scene, stern: number, half: number) {
  const foam = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ color: 0xffe9da, transparent: true, opacity: 0.6 }), FOAM);
  foam.frustumCulled = false;
  scene.add(foam);
  const puffs = Array.from({ length: FOAM }, () => ({ x: 0, z: 0, age: 9 })), M = new THREE.Matrix4(), size = new THREE.Vector3();
  let gap = 0, next = 0;
  return (dt: number, x: number, z: number, ux: number, uz: number, speed: number) => {
    gap += speed * dt;
    if (gap > 1.1) { // a puff on each side of the stern
      gap = 0;
      for (const k of [-half, half]) puffs[next++ % FOAM] = { x: x - ux * stern - uz * k, z: z - uz * stern + ux * k, age: 0 };
    }
    puffs.forEach((f, i) => {
      f.age += dt;
      const k = Math.max(0, 1 - f.age / 1.7), w = 0.5 + f.age * 0.9;
      foam.setMatrixAt(i, M.identity().scale(size.set(w * k, 0.12 * k, w * k)).setPosition(f.x, 0.74, f.z));
    });
    foam.instanceMatrix.needsUpdate = true;
  };
}

export function createAbra(scene: THREE.Scene) {
  const boat = new THREE.Group(), wake = createWake(scene, 4.5, 1.3);
  boat.add(new THREE.Mesh(hull(), flatColors), new THREE.Mesh(mergeGeometries([-3, 3].map(x => box(x, 3.7, 0, 0.3, 0.4, 0.3))), new THREE.MeshBasicMaterial({ color: 0xffc46a })));
  const captain = createPerson(0xf4f1ea, 0xf4f1ea, 0x9a6544, 0xf4f1ea);
  captain.group.position.set(0, 1.35, 0);
  boat.add(captain.group);
  for (const [x, side, shirt, trousers, skin] of [[2.6, -1, 0x2f4a6d, 0x22252c, 0xc58c66], [-1.5, -1, 0x8c3b2e, 0x31415e, 0x6e4630], [-2.5, 1, 0x1b1b1f, 0x1b1b1f, 0xe0b08c], [1.2, 1, 0xc9b28a, 0x3c3a38, 0x9a6544]]) {
    const p = createPerson(shirt, trousers, skin);
    p.pose(0, 1);
    p.group.position.set(x, SEAT.y, side * -SEAT.z);
    p.group.rotation.y = (-side * Math.PI) / 2;
    boat.add(p.group);
  }
  scene.add(boat);

  let s = 0, speed = 0, dir: 1 | -1 = 1, sailing = false, time = 0;

  return {
    boat,
    /** Index in `piers` of the station the boat is moored at. */
    get dock() { return s < LENGTH / 2 ? 0 : 1; },
    moor(dock: number) {
      s = dock ? LENGTH : 0;
      speed = 0;
      sailing = false;
    },
    depart() {
      dir = s < LENGTH / 2 ? 1 : -1;
      sailing = true;
    },
    /** Puts the boat at its destination; the next update reports the arrival. */
    skip() { s = dir > 0 ? LENGTH : 0; },
    seat: (out: THREE.Vector3) => boat.localToWorld(out.copy(SEAT)),
    /** World heading of someone in the player's seat, who faces the side of the boat. */
    seatHeading: () => boat.rotation.y + Math.PI / 2,
    /** Moves the boat; returns true in the frame it arrives. */
    update(dt: number) {
      time += dt;
      let arrived = false;
      if (sailing) {
        const left = dir > 0 ? LENGTH - s : s;
        speed = Math.min(SPEED, speed + PUSH * dt, Math.sqrt(2 * PUSH * left) + 0.15);
        s = THREE.MathUtils.clamp(s + dir * speed * dt, 0, LENGTH);
        if (left < 0.05) {
          this.moor(dir > 0 ? 1 : 0);
          arrived = true;
        }
      }
      const u = s / LENGTH, p = crossing.getPointAt(u), t = crossing.getTangentAt(u);
      boat.position.set(p.x, Math.sin(time * 1.3) * 0.05, p.z);
      boat.rotation.set(Math.sin(time * 0.9) * 0.018, Math.atan2(-t.z, t.x), Math.sin(time * 1.1) * 0.01 + (speed / SPEED) * dir * 0.02, "YXZ");

      wake(dt, p.x, p.z, t.x * dir, t.z * dir, speed);
      return arrived;
    },
  };
}

/** Standing spot on a pier, a few metres in from the boat. */
export const landing = (dock: number): P => {
  const { a, b } = piers[dock], l = Math.hypot(a[0] - b[0], a[1] - b[1]);
  return [b[0] + ((a[0] - b[0]) / l) * 3, b[1] + ((a[1] - b[1]) / l) * 3];
};
