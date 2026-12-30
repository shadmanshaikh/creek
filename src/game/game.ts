import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { cheat, type ItemId } from "./items";
import { createJobs } from "./jobs";
import { blueLine, buildings, corners, crossing, decks, groundAt, diner, lands, metro, parks, places, ring, roads, shop, stalls, streets, zones, type P } from "./map";
import { createPlayer } from "./player";
import { load, store } from "./save";
import { createSound } from "./sound";
import { missions } from "./missions";
import { course, home } from "./spots";
import { createPolice } from "./traffic";
import { pictures } from "./vehicles";
import { createWorld } from "./world";

export function startGame(canvas: HTMLCanvasElement, minimap: HTMLCanvasElement, on: {
  zone(name: string): void;
  prompt(text: string): void;
  job(text: string): void;
  wallet(dirhams: number): void;
  owned(ids: ItemId[]): void;
  locked(v: boolean): void;
  toggleView(): void;
  toggleSound(): void;
  openCheats(): void;
}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  // Phones pack 2 to 3 pixels into one CSS pixel: below half of that the picture looks blurry.
  const sharpest = Math.min(devicePixelRatio, 2), softest = Math.min(sharpest, Math.max(0.7, devicePixelRatio / 2));
  let ratio = Math.max(softest, Math.min(sharpest, 1));
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.shadowMap.enabled = true;
  const shopPictures = pictures(renderer);
  const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 15000);
  const world = createWorld(renderer);
  const controls = new PointerLockControls(camera, canvas);
  controls.addEventListener("lock", () => on.locked(true));
  controls.addEventListener("unlock", () => on.locked(false));

  const off = new AbortController(), listen = { signal: off.signal };
  const keys = new Set<string>();
  const save = load();
  const player = createPlayer(world.scene, camera, keys, save), jobs = createJobs(world.scene, save, player), police = createPolice(save), { pos } = player, dir = new THREE.Vector3();
  const sound = createSound();
  player.goTo(save.mission === missions.length ? { at: home, look: ring.pts[0] } : places[0]); // owners start at home

  addEventListener("keydown", e => {
    keys.add(e.code);
    if (e.repeat) return;
    const place = places[Number(e.code.match(/^Digit(\d)$/)?.[1]) - 1];
    if (place) player.goTo(place);
    if (e.code === "KeyR") player.toggleRide("scooter");
    if (e.code === "KeyT") player.toggleRide("car");
    if (e.code === "KeyB") player.toggleRide("boat");
    if (e.code === "KeyJ") player.toggleJet();
    if (e.code === "KeyF") player.toggleFly();
    if (e.code === "KeyE") player.use(), jobs.use();
    if (e.code === "KeyV") on.toggleView();
    if (e.code === "KeyM") on.toggleSound();
    if (e.code === "KeyQ" && e.shiftKey) {
      e.preventDefault(); // or the Q lands in the input
      controls.unlock();
      on.openCheats();
    }
    if (e.code === "Space") e.preventDefault();
  }, listen);
  addEventListener("keyup", e => keys.delete(e.code), listen);
  addEventListener("blur", () => keys.clear(), listen);
  // Touch screens have no pointer lock: dragging the view looks around.
  const gaze = new THREE.Euler(0, 0, 0, "YXZ");
  let finger = -1, fx = 0, fy = 0;
  canvas.addEventListener("pointerdown", e => { if (e.pointerType === "touch") [finger, fx, fy] = [e.pointerId, e.clientX, e.clientY]; }, listen);
  canvas.addEventListener("pointermove", e => {
    if (e.pointerId !== finger) return;
    gaze.setFromQuaternion(camera.quaternion);
    gaze.y -= (e.clientX - fx) * 0.005;
    gaze.x = THREE.MathUtils.clamp(gaze.x - (e.clientY - fy) * 0.005, -Math.PI / 2, Math.PI / 2);
    camera.quaternion.setFromEuler(gaze);
    [fx, fy] = [e.clientX, e.clientY];
  }, listen);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize, listen);
  resize();

  // Trades sharpness for smoothness: checks the frame rate every 2 s and steps the resolution.
  let since = 0, frames = 0;
  function adapt(now: number) {
    frames++;
    if (now - since < 2000) return;
    const fps = (frames * 1000) / (now - since);
    const next = THREE.MathUtils.clamp(ratio + (fps < 32 ? -0.1 : fps > 55 ? 0.1 : 0), softest, sharpest);
    if (since && next !== ratio) renderer.setPixelRatio((ratio = next));
    since = now;
    frames = 0;
  }

  const drawMap = createMinimap(minimap);
  const timer = new THREE.Timer();
  timer.connect(document);
  let zone = "", prompt = "", job = "", wallet = NaN, owned: ItemId[] | undefined;
  renderer.setAnimationLoop(now => {
    timer.update(now);
    const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.05); // the first frame can be stamped before the timer started
    player.update(dt);
    jobs.update(dt);
    const { driving } = player, hit = driving && driving.speed > 3 ? world.hit(pos.x, pos.z, driving.heading) : null;
    police.update(dt, [pos.x, pos.z], driving, hit, jobs.racing);
    if (hit) player.crash(), sound.crash();
    sound.update(player.noise, [[25, 0], [-25, 0], [0, 25], [0, -25]].filter(([x, z]) => groundAt([pos.x + x, pos.z + z]) === null).length / 4);
    adapt(now);
    world.update(dt, pos);
    renderer.render(world.scene, camera);
    camera.getWorldDirection(dir);
    drawMap(pos.x, pos.z, Math.atan2(dir.x, -dir.z), jobs.target);
    const d = (z: { at: P }) => Math.hypot(z.at[0] - pos.x, z.at[1] - pos.z);
    const near = player.sailing ? "Dubai Creek" : zones.reduce((a, b) => (d(b) < d(a) ? b : a)).name;
    if (near !== zone) on.zone((zone = near));
    const hint = police.message || jobs.message || player.prompt || jobs.prompt, status = [jobs.status, police.status, player.status].filter(Boolean).join("\n");
    if (hint !== prompt) {
      if (hint.startsWith("Splash")) sound.splash();
      if (/^(Job cancelled|Out of time)/.test(hint)) sound.fail();
      on.prompt((prompt = hint));
    }
    if (status !== job) on.job((job = status));
    const bought = owned && save.owned !== owned;
    if (save.owned !== owned) on.owned((owned = save.owned));
    if (save.wallet !== wallet) { // every purchase and payment changes the wallet, so this saves them all
      const gain = save.wallet - wallet; // NaN on the first frame, which plays nothing
      if (bought) sound.bought();
      else if (gain >= 10) sound.reward();
      else if (gain > 0) sound.coin();
      else if (gain < 0) sound.pay();
      on.wallet((wallet = save.wallet));
      store(save);
    }
  });
  if (import.meta.env.DEV) Object.assign(window, { game: { camera, renderer, player, jobs } });

  return {
    setThird: player.setThird,
    setMuted: sound.setMuted,
    buy: player.buy,
    /** Applies a cheat code. Returns false when there is no such code. */
    cheat(code: string) {
      const got = cheat(code, save.wallet, save.owned);
      if (got) store(Object.assign(save, got));
      return !!got;
    },
    shopPictures,
    stop() {
      off.abort();
      sound.stop();
      renderer.setAnimationLoop(null);
      timer.dispose();
      controls.dispose();
      renderer.dispose();
    },
  };
}

/** GTA-style radar: the map turns so that the player always faces up. */
function createMinimap(el: HTMLCanvasElement) {
  const K = 0.5, W = 2600, H = 2000; // px per metre; canvas centred on the world origin
  const base = document.createElement("canvas");
  base.width = W;
  base.height = H;
  const c = base.getContext("2d")!;
  const line = (pts: P[], close: boolean) => {
    c.beginPath();
    pts.forEach(([x, z]) => c.lineTo(x * K + W / 2, z * K + H / 2));
    if (close) c.closePath();
  };
  const fill = (polys: P[][], color: string) => {
    c.fillStyle = color;
    for (const p of polys) line(p, true), c.fill();
  };
  c.fillStyle = "#5d8fa8";
  c.fillRect(0, 0, W, H);
  fill(lands, "#4a4a48");
  fill(parks, "#55703f");
  fill(buildings.map(b => corners(b).filter((_, i) => i % 2 === 0 && i < 8)), "#77756f");
  c.lineJoin = c.lineCap = "round";
  for (const [lines, color] of [
    [[...streets, ...roads, ...decks.map(d => ({ pts: [d.a, d.b], width: d.width }))], "#d8d5cd"],
    [[metro], "#3fae5a"],
    [[blueLine], "#3f7fe0"],
  ] as const)
    for (const l of lines) {
      line(l.pts as P[], l === ring);
      c.strokeStyle = color;
      c.lineWidth = l.width * K;
      c.stroke();
    }
  line(crossing.getSpacedPoints(120).map((p): P => [p.x, p.z]), false);
  c.setLineDash([8, 10]);
  c.strokeStyle = "#e8f4ff";
  c.lineWidth = 3;
  c.stroke();
  for (const [[x, z], color] of [...places.map(p => [p.at, "#ff3ea5"] as const), [[shop.x, shop.z], "#ffd24a"] as const, ...stalls.map(s => [[s.x, s.z], "#ff8a2e"] as const), [[diner.counter.x, diner.counter.z], "#ff3b3b"] as const, [course[0], "#4fd0ff"] as const]) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x * K + W / 2, z * K + H / 2, 7, 0, 7);
    c.fill();
  }
  const out = el.getContext("2d")!, w = el.width, h = el.height;
  out.imageSmoothingEnabled = false;
  return (x: number, z: number, heading: number, target: P | null) => {
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.fillStyle = "#5d8fa8";
    out.fillRect(0, 0, w, h);
    out.translate(w / 2, h * 0.62);
    out.rotate(-heading);
    out.drawImage(base, -(x * K + W / 2), -(z * K + H / 2));
    out.rotate(heading);
    if (target) { // stays on the rim when the target is off the radar
      const dx = (target[0] - x) * K, dz = (target[1] - z) * K, cos = Math.cos(heading), sin = Math.sin(heading);
      const u = dx * cos + dz * sin, v = dz * cos - dx * sin;
      const k = Math.min(1, (w / 2 - 12) / Math.abs(u), (v < 0 ? h * 0.62 - 12 : h * 0.38 - 12) / Math.abs(v));
      out.fillStyle = "#ffe14a";
      out.fillRect(u * k - 7, v * k - 7, 14, 14);
    }
    out.fillStyle = "#fff";
    out.strokeStyle = "#111";
    out.lineWidth = 2;
    out.beginPath();
    for (const [a, b] of [[0, -11], [8, 9], [0, 4], [-8, 9]]) out.lineTo(a, b);
    out.closePath();
    out.fill();
    out.stroke();
  };
}
