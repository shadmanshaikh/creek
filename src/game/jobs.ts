// Ways to earn: coins, beach litter, tourist photos, the promenade run and karak delivery.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { groundAt, LAND, stall, type P } from "./map";
import { box, createPerson, flatColors } from "./person";
import type { Save } from "./save";
import { coins, course, courseTime, doors, kitchen, litter, photos, tipTime } from "./spots";
import { sign } from "./world";

const PAY = { coin: 1, litter: 2, photo: 5, run: 10, karak: 10, tip: 5 }; // dirhams
const RESPAWN = 300; // seconds until coins and litter come back

type Job = { kind: "run" | "karak"; stops: P[]; next: number; left: number };

export function createJobs(scene: THREE.Scene, save: Save, player: { pos: THREE.Vector3; onFoot: boolean; riding: boolean; airborne: boolean }) {
  const { pos } = player, M = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const far = (p: P) => Math.hypot(p[0] - pos.x, p[1] - pos.z);
  const mesh = (g: THREE.BufferGeometry, [x, z]: P, mat: THREE.Material = flatColors) => {
    const o = new THREE.Mesh(g, mat);
    o.position.set(x, groundAt([x, z]) ?? LAND, z);
    scene.add(o);
    return o;
  };
  /** Things that vanish when taken and come back later. `wait` holds the seconds until then. */
  const pickups = (g: THREE.BufferGeometry, mat: THREE.Material, at: P[]) => {
    const o = new THREE.InstancedMesh(g, mat, at.length);
    o.frustumCulled = false; // spread over the whole map
    scene.add(o);
    return { o, at, wait: at.map(() => 0) };
  };
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const gold = pickups(mergeGeometries([box(0, 1, 0, 0.7, 0.5, 0.14, 0xffc62e), box(0, 1, 0, 0.5, 0.7, 0.14, 0xffc62e), box(0, 1, 0, 0.3, 0.3, 0.18, 0xfff0a8)]), glow, coins);
  const trash = pickups(mergeGeometries([box(0, 0.2, 0, 0.5, 0.4, 0.4, 0xf4f1ea), box(0, 0.42, 0, 0.56, 0.06, 0.46, 0xd8482f), box(0.5, 0.12, 0.2, 0.5, 0.2, 0.2, 0x3f9ad8)]), flatColors, litter);
  const tripods = photos.map(({ id, at }) => {
    const o = mesh(mergeGeometries([
      ...[[-0.25, -0.2], [-0.25, 0.2], [0.25, 0]].map(([x, z]) => box(x, 0.6, z, 0.08, 1.2, 0.08, 0x34363c)),
      box(0, 1.35, 0, 0.5, 0.36, 0.36, 0x1c1d21), box(0.34, 1.35, 0, 0.2, 0.22, 0.22, 0x7fa9b8), box(-0.05, 1.58, 0, 0.2, 0.1, 0.2, 0xd8482f),
    ]), at);
    o.visible = !save.photos.includes(id);
    return o;
  });

  // Start arch of the run, across the promenade.
  const [s0, s1] = course, arch = mesh(mergeGeometries([box(0, 2, -3, 0.5, 4, 0.5, 0x3d6ea8), box(0, 2, 3, 0.5, 4, 0.5, 0x3d6ea8), box(0, 4.4, 0, 0.6, 0.9, 7, 0x1d2a4a)]), s0);
  arch.rotation.y = Math.atan2(s0[1] - s1[1], s1[0] - s0[0]);
  for (const s of [-1, 1]) {
    const [ux, uz] = [Math.cos(arch.rotation.y), -Math.sin(arch.rotation.y)];
    sign(scene, "RUN", 0.8, s0[0] + ux * s * 0.32, LAND + 4.4, s0[1] + uz * s * 0.32, arch.rotation.y + (s * Math.PI) / 2);
  }

  // Karak stall, open to the west.
  mesh(mergeGeometries([
    box(-1.6, 0.55, 0, 0.6, 1.1, 3.6, 0xa87c4f), box(1.7, 1.5, 0, 0.3, 3, 3.6, 0x8a5a34), box(0, 3.1, 0, 4.4, 0.25, 4.2, 0xe08a2e),
    ...[-1.7, 1.7].map(z => box(-1.7, 1.5, z, 0.2, 3, 0.2, 0x8a5a34)), box(-1.6, 1.35, -0.9, 0.4, 0.5, 0.4, 0xa5abb0),
    ...[0.4, 0.8, 1.2].map(z => box(-1.6, 1.2, z, 0.18, 0.2, 0.18, 0xf4f1ea)),
  ]), [stall.x, stall.z]);
  sign(scene, "KARAK", 0.9, stall.x - 2.22, LAND + 3.6, stall.z, -Math.PI / 2);
  const cook = createPerson(0xf4f1ea, 0x3c3a38, 0x9a6544);
  cook.group.position.set(stall.x - 0.4, LAND, stall.z);
  cook.group.rotation.y = Math.PI;
  scene.add(cook.group);

  // Column of light over the place to go next.
  const beacon = mesh(new THREE.BoxGeometry(2.4, 60, 2.4).translate(0, 30, 0), s0, new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));

  let job: Job | null = null, message = "", showing = 0, time = 0;
  const last = pos.clone();
  const say = (text: string) => { message = text; showing = 3; };
  const earn = (dirhams: number, why: string) => {
    save.wallet += dirhams;
    say(`+${dirhams} Dhs ${why}`);
  };

  const around = () => (player.onFoot || player.riding) && Math.abs(pos.y - 1.7 - (groundAt([pos.x, pos.z]) ?? 0)) < 3; // near the ground, not overhead
  /** What pressing E would do here, if anything. */
  function action(): { text: string; run(): void } | null {
    if (!around()) return null;
    const i = litter.findIndex((p, i) => !trash.wait[i] && far(p) < 2.5);
    if (i >= 0) return { text: `Press E to pick up litter (${PAY.litter} Dhs)`, run() { trash.wait[i] = RESPAWN; earn(PAY.litter, "for litter"); } };
    const k = photos.findIndex(q => !save.photos.includes(q.id) && far(q.at) < 3);
    if (k >= 0) return { text: `Press E to take a tourist photo (${PAY.photo} Dhs)`, run() { save.photos.push(photos[k].id); tripods[k].visible = false; earn(PAY.photo, "for the photo"); } };
    if (job) return null;
    if (far(kitchen) < 4) return { text: `Press E to deliver karak (${PAY.karak} Dhs, +${PAY.tip} if fast)`, run() {
      const door = doors[Math.floor(Math.random() * doors.length)];
      job = { kind: "karak", stops: [door], next: 0, left: tipTime(door) };
    } };
    if (player.onFoot && far(s0) < 4) return { text: `Press E to run the promenade in ${courseTime} s (${PAY.run} Dhs)`, run() { job = { kind: "run", stops: course.slice(1), next: 0, left: courseTime }; } };
    return null;
  }

  function work(dt: number, j: Job) {
    j.left = Math.max(0, j.left - dt);
    // Flying, jumping across the map or sailing off would make timed jobs free money.
    if (!(player.onFoot || (player.riding && j.kind !== "run")) || (player.airborne && j.kind === "run") || last.distanceTo(pos) > 5) { job = null; return say("Job cancelled"); }
    if (around() && far(j.stops[j.next]) < 6 && ++j.next === j.stops.length) {
      job = null;
      if (j.kind === "run") earn(PAY.run, "for the run");
      else earn(PAY.karak + (j.left ? PAY.tip : 0), j.left ? "with a tip" : "for the karak");
    } else if (j.kind === "run" && !j.left) { job = null; say("Out of time"); }
  }

  return {
    get message() { return showing > 0 ? message : ""; },
    get prompt() { return action()?.text ?? ""; },
    /** One line about the running job. */
    get status() {
      if (!job) return "";
      const { kind, stops, next } = job, left = Math.ceil(job.left);
      return kind === "run" ? `Promenade run: gate ${next + 1} of ${stops.length}, ${left} s left`
        : `Karak delivery: ${Math.round(far(stops[0]) / 10) * 10} m to go, ${left ? `tip for ${left} s` : "too late for a tip"}`;
    },
    get target(): P | null { return job && job.stops[job.next]; },
    use() { action()?.run(); },
    update(dt: number) {
      time += dt;
      showing -= dt;
      if (job) work(dt, job);
      last.copy(pos);
      for (const { o, at, wait } of [gold, trash]) {
        at.forEach((p, i) => {
          wait[i] = Math.max(0, wait[i] - dt);
          if (o === gold.o && !wait[i] && around() && far(p) < 1.8) { wait[i] = RESPAWN; earn(PAY.coin, "coin"); }
          o.setMatrixAt(i, wait[i] ? hidden : M.makeRotationY(o === gold.o ? time * 2.5 + i : i).setPosition(p[0], groundAt(p)!, p[1]));
        });
        o.instanceMatrix.needsUpdate = true;
      }
      const to = job && job.stops[job.next];
      beacon.visible = !!to;
      if (to) beacon.position.set(to[0], groundAt(to)!, to[1]);
    },
  };
}
