// Ways to earn: coins, beach litter, tourist photos, the promenade run, karak delivery and Creek Chicken shifts.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { groundAt, inBox, diner, LAND, piers, shop, stalls, type P } from "./map";
import { brief, complete, current, HOME_PRICE, type MissionId } from "./missions";
import { box, createPerson, flatColors } from "./person";
import type { Save } from "./save";
import { circuit, circuitTime, coins, counter, course, courseTime, home, karak, litter, photos, roof, shiftTime, tables, tipTime } from "./spots";
import { sign } from "./world";

const PAY = { coin: 1, litter: 2, photo: 5, run: 10, karak: 10, table: 3, tip: 5 }; // dirhams
const RESPAWN = 300; // seconds until coins and litter come back

type Job = { kind: "run" | "karak" | "waiter" | "race"; from?: string; stops: P[]; next: number; left: number };

export function createJobs(scene: THREE.Scene, save: Save, player: { pos: THREE.Vector3; onFoot: boolean; riding: boolean; inCar: boolean; sailing: boolean; airborne: boolean; abra: { dock: number }; body: THREE.Group }) {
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
    return { o, at, wait: at.map(() => 0), y: at.map(p => groundAt(p)!) };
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

  // Karak stalls, open to the west.
  const kiosk = mergeGeometries([
    box(-1.6, 0.55, 0, 0.6, 1.1, 3.6, 0xa87c4f), box(1.7, 1.5, 0, 0.3, 3, 3.6, 0x8a5a34), box(0, 3.1, 0, 4.4, 0.25, 4.2, 0xe08a2e),
    ...[-1.7, 1.7].map(z => box(-1.7, 1.5, z, 0.2, 3, 0.2, 0x8a5a34)), box(-1.6, 1.35, -0.9, 0.4, 0.5, 0.4, 0xa5abb0),
    ...[0.4, 0.8, 1.2].map(z => box(-1.6, 1.2, z, 0.18, 0.2, 0.18, 0xf4f1ea)),
  ]);
  const person = (x: number, y: number, z: number, turn: number, ...look: Parameters<typeof createPerson>) => {
    const p = createPerson(...look);
    p.group.position.set(x, LAND + y, z);
    p.group.rotation.y = turn;
    scene.add(p.group);
    return p;
  };
  for (const { name, x, z } of stalls) {
    mesh(kiosk, [x, z]);
    sign(scene, name, 0.9, x - 2.22, LAND + 3.6, z, -Math.PI / 2, 4.2);
    person(x - 0.4, 0, z, Math.PI, 0xf4f1ea, 0x3c3a38, 0x9a6544);
  }

  // Creek Chicken terrace: counter with an awning against the tower's shop front, then tables with a guest each.
  const RED = 0xc8202c, WHITE = 0xf4f1ea, bucket = (x: number, y: number, z: number) => [box(x, y + 0.2, z, 0.34, 0.4, 0.34, WHITE), box(x, y + 0.2, z, 0.36, 0.16, 0.36, RED), box(x, y + 0.44, z, 0.28, 0.12, 0.28, 0xc98a3c)];
  const { x: cx, z: cz } = diner.counter;
  mesh(mergeGeometries([
    box(0, 0.5, 0, 1.2, 1, 8, RED), box(0, 1.05, 0, 1.3, 0.1, 8.2, WHITE), ...[-3, -1.8, 3].flatMap(z => bucket(0, 1.1, z)),
    ...[-3, -2, -1, 0, 1, 2, 3].map(i => box(0.6, 3.3, i * 1.3, 3.4, 0.2, 1.3, i % 2 ? WHITE : RED)), ...[-4.3, 4.3].map(z => box(-0.9, 1.65, z, 0.16, 3.3, 0.16, WHITE)),
  ]), [cx, cz]);
  sign(scene, "CREEK CHICKEN", 1.6, cx - 1.15, LAND + 4.2, cz, -Math.PI / 2, 8);
  person(cx + 1.4, 0, cz, Math.PI, RED, 0x22252c, 0xc58c66, 0x1c1d21);
  const table = mergeGeometries([
    box(0, 0.4, 0, 0.16, 0.8, 0.16, 0x34363c), box(0, 0.85, 0, 1.4, 0.1, 1.4, WHITE), box(-1.15, 0.25, 0, 0.55, 0.5, 0.6, RED),
    box(0, 1.7, 0, 0.1, 1.8, 0.1, 0x34363c), box(0, 2.7, 0, 2.6, 0.2, 2.6, RED), box(0, 2.85, 0, 1.3, 0.2, 1.3, WHITE),
  ]);
  tables.forEach((t, i) => {
    mesh(table, t);
    person(t[0] - 1.15, -0.22, t[1], 0, [0x2f4a6d, 0x6d7f5b, 0xc9b28a, 0x8c3b2e, 0x1b1b1f][i], 0x31415e, [0xc58c66, 0x9a6544, 0xe0b08c, 0x6e4630, 0xc58c66][i]).pose(0, 1);
  });
  const tray = new THREE.Mesh(mergeGeometries([box(0, 0, 0, 0.5, 0.06, 0.8, 0x34363c), ...bucket(0, 0.03, -0.12), box(0, 0.15, 0.24, 0.16, 0.26, 0.16, RED)]), flatColors);
  tray.position.set(0.55, 1.05, 0);
  tray.visible = false;
  player.body.add(tray);

  // Column of light over the place to go next.
  const beacon = mesh(new THREE.BoxGeometry(2.4, 60, 2.4).translate(0, 30, 0), s0, new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));

  let job: Job | null = null, message = "", showing = 0, time = 0;
  const last = pos.clone();
  const say = (text: string) => { message = text; showing = 3; };
  const earn = (dirhams: number, why: string) => {
    save.wallet += dirhams;
    say(`+${dirhams} Dhs ${why}`);
  };

  /** Ends the mission if it is the one being played, and says so in place of the job's own message. */
  const finish = (id: MissionId) => { const text = complete(save, id); if (text) say(text); };
  let sailed = false;
  const onRoof = () => player.onFoot && !player.airborne && pos.y - 1.7 > LAND + roof.h - 0.5 && inBox([pos.x, pos.z], roof, 0.6);
  /** Where the mission leads next. */
  function goal(): P | null {
    const m = current(save);
    if (!m || player.sailing) return null;
    if (m.missing) return [shop.x, shop.z];
    const stall = karak.find(s => !save.tour.includes(s.name)) ?? karak[0];
    return { abra: piers[player.abra.dock].b, shift: counter, tour: stall.at, roof: [roof.x, roof.z] as P, race: circuit[0], home }[m.id];
  }

  const around = () => (player.onFoot || player.riding) && Math.abs(pos.y - 1.7 - (groundAt([pos.x, pos.z]) ?? 0)) < 3; // near the ground, not overhead
  /** What pressing E would do here, if anything. */
  function action(): { text: string; run(): void } | null {
    if (!around()) return null;
    const i = litter.findIndex((p, i) => !trash.wait[i] && far(p) < 2.5);
    if (i >= 0) return { text: `Press E to pick up litter (${PAY.litter} Dhs)`, run() { trash.wait[i] = RESPAWN; earn(PAY.litter, "for litter"); } };
    const k = photos.findIndex(q => !save.photos.includes(q.id) && far(q.at) < 3);
    if (k >= 0) return { text: `Press E to take a tourist photo (${PAY.photo} Dhs)`, run() { save.photos.push(photos[k].id); tripods[k].visible = false; earn(PAY.photo, "for the photo"); } };
    if (job) return null;
    const mission = current(save);
    if (mission?.id === "race" && !mission.missing && far(circuit[0]) < 12) return player.inCar
      ? { text: `Press E to start the race: one lap in ${circuitTime} s`, run() { job = { kind: "race", stops: circuit.slice(1), next: 0, left: circuitTime }; } }
      : { text: "Come back in your car to race", run() {} };
    if (mission?.id === "home" && far(home) < 4) return save.wallet < HOME_PRICE
      ? { text: `The apartment costs ${HOME_PRICE} Dhs. You have ${save.wallet} Dhs`, run() {} }
      : { text: `Press E to buy the apartment (${HOME_PRICE} Dhs)`, run() { save.wallet -= HOME_PRICE; finish("home"); } };
    const from = karak.find(s => far(s.at) < 4);
    if (from) return { text: `Press E to deliver karak (${PAY.karak} Dhs, +${PAY.tip} if fast)`, run() {
      const door = from.doors[Math.floor(Math.random() * from.doors.length)];
      job = { kind: "karak", from: from.name, stops: [door], next: 0, left: tipTime(from.at, door) };
    } };
    if (player.onFoot && far(counter) < 3) return { text: `Press E to wait tables at Creek Chicken (${PAY.table} Dhs a table, +${PAY.tip} if fast)`, run() {
      job = { kind: "waiter", stops: tables.flatMap(t => [t, counter, t]), next: 0, left: shiftTime };
    } };
    if (player.onFoot && far(s0) < 4) return { text: `Press E to run the promenade in ${courseTime} s (${PAY.run} Dhs)`, run() { job = { kind: "run", stops: course.slice(1), next: 0, left: courseTime }; } };
    return null;
  }

  function work(dt: number, j: Job) {
    j.left = Math.max(0, j.left - dt);
    // Flying, jumping across the map or sailing off would make timed jobs free money.
    if (!(j.kind === "race" ? player.inCar : player.onFoot || (player.riding && j.kind === "karak")) || (player.airborne && j.kind !== "karak") || last.distanceTo(pos) > 5) { job = null; return say("Job cancelled"); }
    if (around() && far(j.stops[j.next]) < (j.kind === "waiter" ? 2.6 : j.kind === "race" ? 14 : 6)) {
      const done = ++j.next === j.stops.length;
      if (j.kind === "waiter" && j.next % 3 === 0) earn(PAY.table + (done && j.left ? PAY.tip : 0), !done ? "table served" : j.left ? "shift done, with a tip" : "shift done");
      if (!done) return;
      job = null;
      if (j.kind === "waiter") return finish("shift");
      if (j.kind === "race") return finish("race");
      if (j.kind === "run") earn(PAY.run, "for the run");
      else {
        earn(PAY.karak + (j.left ? PAY.tip : 0), j.left ? "with a tip" : "for the karak");
        if (current(save)?.id === "tour" && !save.tour.includes(j.from!)) save.tour.push(j.from!);
        if (karak.every(s => save.tour.includes(s.name))) finish("tour");
      }
    } else if ((j.kind === "run" || j.kind === "race") && !j.left) { job = null; say("Out of time"); }
  }

  return {
    get message() { return showing > 0 ? message : ""; },
    get prompt() { return action()?.text ?? ""; },
    /** One line about the running job. */
    get status() {
      if (!job) return brief(save);
      const { kind, stops, next } = job, left = Math.ceil(job.left);
      if (kind === "waiter") return `Creek Chicken table ${Math.floor(next / 3) + 1} of ${tables.length}: ${["take the order", "fetch the food from the counter", "serve the food"][next % 3]}, ${left ? `tip for ${left} s` : "too late for a tip"}`;
      if (kind === "race") return `Race: gate ${next + 1} of ${stops.length}, ${left} s left`;
      return kind === "run" ? `Promenade run: gate ${next + 1} of ${stops.length}, ${left} s left`
        : `Karak delivery: ${Math.round(far(stops[0]) / 10) * 10} m to go, ${left ? `tip for ${left} s` : "too late for a tip"}`;
    },
    get racing() { return job?.kind === "race"; },
    get target(): P | null { return job ? job.stops[job.next] : goal(); },
    use() { action()?.run(); },
    update(dt: number) {
      time += dt;
      showing -= dt;
      if (job) work(dt, job);
      if (player.sailing) sailed = true;
      else if (sailed && player.onFoot) {
        sailed = false;
        if (far(piers[player.abra.dock].b) < 15) finish("abra"); // not when the player jumped to another place on the way
      }
      if (current(save)?.id === "roof" && onRoof()) finish("roof");
      last.copy(pos);
      tray.visible = job?.kind === "waiter" && job.next % 3 === 2;
      for (const { o, at, wait, y } of [gold, trash]) {
        at.forEach((p, i) => {
          wait[i] = Math.max(0, wait[i] - dt);
          if (o === gold.o && !wait[i] && around() && far(p) < 1.8) { wait[i] = RESPAWN; earn(PAY.coin, "coin"); }
          o.setMatrixAt(i, wait[i] ? hidden : M.makeRotationY(o === gold.o ? time * 2.5 + i : i).setPosition(p[0], y[i], p[1]));
        });
        o.instanceMatrix.needsUpdate = true;
      }
      const to = job ? job.stops[job.next] : goal();
      beacon.visible = !!to;
      if (to) beacon.position.set(to[0], groundAt(to)!, to[1]);
    },
  };
}
