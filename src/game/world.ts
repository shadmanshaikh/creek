import * as THREE from "three";
import { items } from "./items";
import { daylight } from "./daylight";
import { drawLandmark, drawScenery } from "./landmarks";
import { createLife } from "./life";
import {
  CELL, LAND, along, beach, buildings, cemetery, concourse, deckAt, decks, eastBank, groundAt, inBox, inPoly, island, lineDist, m, metro, onLand,
  blueLine, parks, pillars, pitches, places, pontoons, props, ring, rng, roads, shapes, shop, snap, stands, station, streets, tower, westBank, type Building, type P,
} from "./map";
import { createPerson, flatColors } from "./person";
import { chats } from "./spots";
import { models } from "./vehicles";
import { Blocks, Grid, type Block } from "./voxels";

/** The hour's look for the shaders: 0 sun direction, 1 to 7 the first colours of daylight(), 8 lit windows, stars, water. */
const day = new Float32Array(27);

/** Sky colour in a direction. Sky, haze and water all use it, so the horizon has no seam. */
const SKY = /* glsl */ `
  uniform vec3 day[ 9 ];
  vec3 skyColor( vec3 d ) {
    float toSun = pow( 0.5 + 0.5 * dot( d, day[ 0 ] ), 2.0 ), up = max( d.y, 0.0 );
    vec3 c = mix( mix( day[ 1 ], day[ 2 ], toSun ), mix( day[ 3 ], day[ 4 ], toSun ), smoothstep( 0.0, 0.22, up ) );
    return mix( c, day[ 5 ], smoothstep( 0.12, 0.75, up ) );
  }`;

function hazeLikeSky() {
  // three.js copies these uniforms per material but keeps typed arrays shared, so one write reaches them all.
  for (const { uniforms } of Object.values(THREE.ShaderLib)) if (uniforms.fogColor) uniforms.day = { value: day };
  const c = THREE.ShaderChunk;
  if (c.fog_pars_vertex.includes("vFogDir")) return; // already patched by an earlier start
  c.fog_pars_vertex = c.fog_pars_vertex.replace("varying float vFogDepth;", "varying float vFogDepth;\n\tvarying vec3 vFogDir;");
  c.fog_vertex = c.fog_vertex.replace("vFogDepth = - mvPosition.z;", "vFogDepth = - mvPosition.z;\n\tvFogDir = mvPosition.xyz * mat3( viewMatrix );");
  c.fog_pars_fragment = c.fog_pars_fragment.replace("varying float vFogDepth;", `varying float vFogDepth;\n\tvarying vec3 vFogDir;\n${SKY}`);
  c.fog_fragment = c.fog_fragment.replace("fogColor, fogFactor", "skyColor( normalize( vFogDir ) * vec3( 1.0, 0.0, 1.0 ) ), fogFactor");
}

function skyDome() {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), new THREE.ShaderMaterial({
    uniforms: { day: { value: day } },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
    fragmentShader: /* glsl */ `varying vec3 vDir; ${SKY}
      void main() {
        vec3 d = normalize( vDir ), s = day[ 0 ], right = normalize( cross( s, vec3( 0.0, 1.0, 0.0 ) ) ), up = cross( right, s );
        float edge = max( abs( dot( d, right ) ), abs( dot( d, up ) ) ), ahead = step( 0.0, dot( d, s ) );
        vec3 c = skyColor( d );
        c += step( 0.997, fract( sin( dot( floor( d * 160.0 ), vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.55 ) ) * smoothstep( 0.02, 0.25, d.y ) * day[ 8 ].y * 0.7; // stars
        c = mix( c, day[ 7 ], ahead * ( 0.35 * step( edge, 0.085 ) + 0.25 * step( edge, 0.125 ) ) );
        gl_FragColor = vec4( mix( c, day[ 6 ], ahead * step( edge, 0.05 ) ), 1.0 ); // square sun or moon with square halos
      }`,
  }));
  sky.renderOrder = 2;
  return sky;
}

/** Water made of 1 m blocks that shimmer in steps and mirror the sky colour, without rendering the scene twice. */
function waterPlane() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, day: { value: day } },
    vertexShader: "varying vec3 vPos; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `uniform float time; varying vec3 vPos; ${SKY}
      float hash( vec2 p ) { return fract( sin( dot( mod( p, 512.0 ), vec2( 12.99, 78.23 ) ) ) * 43758.55 ); }
      void main() {
        vec3 view = vPos - cameraPosition; float dist = length( view ); view /= dist;
        float size = exp2( floor( log2( max( dist / 60.0, 1.0 ) ) ) ); // blocks grow with distance, so they never flicker
        vec2 block = floor( vPos.xz / size );
        float t = time * 0.9 + hash( block ) * 6.0, a = hash( block + floor( t ) ), b = hash( block + floor( t ) + 1.0 );
        float wave = mix( a, b, smoothstep( 0.0, 1.0, fract( t ) ) ) - 0.5;
        vec3 r = normalize( reflect( view, normalize( vec3( wave * 0.10, 1.0, ( hash( block + 7.0 ) - 0.5 ) * 0.10 ) ) ) );
        r.y = abs( r.y );
        float fresnel = 0.12 + 0.75 * pow( 1.0 + min( view.y, 0.0 ), 4.0 );
        vec3 c = mix( vec3( 0.10, 0.33, 0.42 ) * day[ 8 ].z * ( 1.0 + wave * 0.35 ), skyColor( r ), fresnel );
        c += day[ 7 ] * day[ 7 ] * step( 0.984, dot( r, day[ 0 ] ) ) * 0.55; // glitter path
        gl_FragColor = vec4( mix( c, skyColor( normalize( view * vec3( 1.0, 0.0, 1.0 ) ) ), 1.0 - exp( - pow( dist * 0.00022, 2.0 ) ) ), 1.0 );
      }`,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(18000, 18000).rotateX(-Math.PI / 2), mat);
  o.position.y = 0.7;
  o.renderOrder = 1;
  return o;
}

const closed = (l: P[]) => [...l, l[0]];
/** Fence post, with bars towards neighbours that are fenced too. */
function fence(v: Blocks, x: number, y: number, z: number, has: (x: number, z: number) => boolean) {
  v.box("dark", x, y, z, 0.3, 1.2, 0.3, "near");
  for (const h of [0.5, 0.95]) {
    if (has(x + CELL, z)) v.add("metal", x, y + h, z - 0.08, x + CELL, y + h + 0.15, z + 0.08, "near");
    if (has(x, z + CELL)) v.add("metal", x - 0.08, y + h, z, x + 0.08, y + h + 0.15, z + CELL, "near");
  }
}

function ground(v: Blocks) {
  const B = [-2600, -1920, 2600, 1920] as const, g = new Grid(CELL, ...B);
  g.fill(westBank, "sand");
  g.fill(eastBank, "sand");
  g.fill(island, "paving");
  for (const p of parks) g.fill(p, "grass");
  for (const { x, z, w, d, block } of pitches)
    g.stroke([[x, z - d / 2 + w / 2], [x, z + d / 2 - w / 2]], w * 2, (a, b) => {
      const u = w / 2 - Math.abs(a - x), t = d / 2 - Math.abs(b - z);
      if (u > 0 && t > 0) g.set(a, b, u < CELL || t < CELL || Math.abs(b - z) < 1.1 ? "line" : block);
    });
  const c = m(562, 362), loop = Array.from({ length: 49 }, (_, i): P => [c[0] + 78 * Math.cos((i / 24) * Math.PI), c[1] + 78 * Math.sin((i / 24) * Math.PI)]);
  const paint = (pts: P[], w: number, b: Block | null) => g.stroke(pts, w, (x, z) => g.set(x, z, b));
  for (const path of [loop, [m(562, 392), m(552, 463)]]) paint(path, 6, "paving");
  paint([c, c], 60, null); // pond: a hole down to the water
  const lines = roads.map(r => ({ ...r, pts: r === ring ? closed(r.pts) : r.pts }));
  for (const r of lines) paint(r.pts, r.width + 8, "stone");
  for (const r of lines) paint(r.pts, r.width, "asphalt");
  for (const r of lines) {
    if (r.width >= 18) paint(r.pts, 2.4, "grass");
    for (const off of r.width >= 18 ? [-r.width / 4 - 0.6, r.width / 4 + 0.6] : [0])
      for (const { p } of along(r.pts, 10, off)) g.set(...p, "line");
  }

  // Bridge and pier decks: level blocks that climb in half steps. Where they meet the shore they are the ground.
  const seen = new Set<string>(), raised = new Map<string, number>(), key = (x: number, z: number) => `${x},${z}`;
  for (const d of decks)
    g.stroke([d.a, d.b], d.width + 2, (x, z) => {
      const y = groundAt([x, z]), here = deckAt([x, z]);
      if (y === null || !here || seen.has(key(x, z))) return;
      seen.add(key(x, z));
      const b: Block = d.kind === "pier" || d.kind === "view" ? "wood" : d.kind === "foot" || here.side > 9 ? "stone" : here.side < 1.2 ? "grass" : "asphalt";
      if (y === LAND && g.get(x, z)) return g.set(x, z, b);
      v.box(b, x, y - 1, z, CELL, 1, CELL, "all");
      if (here.side > d.width / 2 - 2 || (d.kind === "view" && here.t > 0.95)) raised.set(key(x, z), y);
    });
  for (const [k, y] of raised) {
    const [x, z] = k.split(",").map(Number);
    fence(v, x, y, z, (a, b) => raised.get(key(a, b)) === y);
  }
  for (const { at, w } of pillars) v.box("concrete", at[0], -4, at[1], w, groundAt(at)! + 3, w);

  // Railing round the island's quay.
  const edge = new Set<string>();
  g.stroke(closed(island), 6, (x, z) => {
    if (g.get(x, z) && [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]].some(([a, b]) => !g.get(x + a, z + b)) && decks.every(d => lineDist([x, z], [d.a, d.b]) > d.width / 2 + 1)) edge.add(key(x, z));
  });
  for (const k of edge) {
    const [x, z] = k.split(",").map(Number);
    fence(v, x, LAND, z, (a, b) => edge.has(key(a, b)));
  }

  g.build((b, x0, z0, x1, z1) => v.add(b, x0, -4, z0, x1, LAND, z1, "all", b === "grass" ? "dirt" : b === "sand" ? "sand" : "stone"));
  // Minor streets lie on top of the ground, so the ground under them still merges into large boxes.
  const lanes = new Grid(CELL, ...B);
  for (const { pts, width } of streets)
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az) || 1, h = width / 2, ux = ((bx - ax) / l) * h, uz = ((bz - az) / l) * h;
      lanes.fill([[ax - ux - uz, az - uz + ux], [bx + ux - uz, bz + uz + ux], [bx + ux + uz, bz + uz - ux], [ax - ux + uz, az - uz - ux]], "asphalt");
    }
  lanes.build((b, x0, z0, x1, z1) => v.add(b, x0, LAND, z0, x1, LAND + 0.1, z1, "mid"));
  // Beyond the detailed area the same shores continue in 40 m blocks.
  const far = new Grid(40, -9000, -8960, 9000, 9000);
  far.fill(westBank, "sand");
  far.fill(eastBank, "sand");
  far.build((b, x0, z0, x1, z1) => {
    const cut = (a: number, c: number, lo: number, hi: number) => [[a, Math.min(c, lo)], [Math.max(a, lo), Math.min(c, hi)], [Math.max(a, hi), c]];
    cut(x0, x1, B[0], B[2]).forEach(([a, c], i) => cut(z0, z1, B[1], B[3]).forEach(([e, f], j) => {
      if (c > a && f > e && !(i === 1 && j === 1)) v.add(b, a, -4, e, c, LAND, f);
    }));
  });
}

function city(v: Blocks, scene: THREE.Scene) {
  const r = rng(99), WALL = { glass: "wallGlass", white: "wallWhite", beige: "wallBeige", low: "wallLow", shed: "wallShed" } as const;
  const roof = (x: number, z: number, w: number, d: number, y: number, trim: Block) => {
    for (const s of [-1, 1]) {
      v.box(trim, x, y, z + s * (d / 2 - 0.5), w, 1, 1, "mid");
      v.box(trim, x + s * (w / 2 - 0.5), y, z, 1, 1, d - 2, "mid");
    }
  };
  buildings.forEach((b, n) => {
    const wall = WALL[b.style as keyof typeof WALL], trim: Block = b.style === "beige" ? "cream" : b.style === "glass" ? "metal" : "white", top = LAND + b.h;
    const block = (x: number, z: number, w: number, d: number, y0: number, y1: number) => v.add("concrete", x - w / 2, y0, z - d / 2, x + w / 2, y1, z + d / 2, "all", wall);
    if (b.name && (b.style === "shed" || b.style === "low" || b.style === "mall")) for (const s of [-1, 1]) for (const alongX of [true, false]) signOn(scene, b, top - 3, s, alongX);
    if (!tower(b) && b.style !== "shed" && b.style !== "low") return drawLandmark(v, scene, b);
    if (!tower(b)) {
      const parts = shapes[n].length ? shapes[n] : [{ ...b, y0: LAND, y1: top }], { x, z, w, d } = parts.at(-1)!;
      for (const p of parts) {
        block(p.x, p.z, p.w, p.d, p.y0, p.y1);
        roof(p.x, p.z, p.w + 0.3, p.d + 0.3, p.y1, trim);
      }
      // Rooftop: a raised skylight on some sheds, and cooling units or water tanks.
      if (b.style === "shed" && r() < 0.5) v.box("glass", x, top, z, w >= d ? w - 6 : 3, 1.2, w >= d ? 3 : d - 6, "mid");
      else for (let i = 1 + Math.floor(r() * 3); i--;) {
        const s = 1.5 + r() * 1.5;
        v.box(r() < 0.7 ? "metal" : "white", x + (r() - 0.5) * (w - 6), top, z + (r() - 0.5) * (d - 6), s, 1 + r() * 1.4, s, "mid");
      }
      return;
    }
    const P = LAND + 4;
    v.add("concrete", b.x - b.w / 2 - 4, LAND, b.z - b.d / 2 - 4, b.x + b.w / 2 + 4, P, b.z + b.d / 2 + 4, "all", "shop");
    for (const s of [-1, 1]) { // striped awnings over the shop fronts
      for (let x = -b.w / 2 - 4, i = 0; x < b.w / 2 + 4; x += 2, i++)
        v.box(i % 2 ? "white" : n % 2 ? "red" : "blue", b.x + x + 1, P - 1, b.z + s * (b.d / 2 + 5), 2, 0.5, 2, "near");
    }
    roof(b.x, b.z, b.w + 8, b.d + 8, P, trim);
    const facade = Math.floor(r() * 4); // 0 long balconies, 1 short pairs, 2 staggered, 3 upright fins
    for (const { x, z, w, d, y0, y1 } of shapes[n]) {
      block(x, z, w, d, y0, y1);
      roof(x, z, w + 0.3, d + 0.3, y1, trim); // stands out a little, so it never flickers against the wall of the next tier
      const long = w >= d, len = long ? w : d, off = (long ? d : w) / 2 + 0.75, part = facade ? len / 2 - 4 : len - 8;
      const put = (s: number, u: number, y: number, width: number, h: number) => v.box(trim, long ? x + u : x + s * off, y, long ? z + s * off : z + u, long ? width : 1.5, h, long ? 1.5 : width, "mid");
      for (const s of [-1, 1]) {
        if (facade === 3) for (let u = -len / 2; u <= len / 2; u += 8) put(s, u, y0, 0.6, y1 - y0);
        else for (let y = y0 + 4, i = 0; y < y1; y += 4, i++)
          for (const k of facade === 0 ? [0] : facade === 1 ? [-1, 1] : [i % 2 ? s : -s]) put(s, (k * len) / 4, y - 0.25, part, 0.75);
      }
    }
    if (b.h > 60) { // crown: plant floor, then a mast, a lit lantern, a stepped tip or a frame
      const { x, z } = shapes[n].at(-1)!, y = top + 4;
      v.box(trim, x, top, z, 8, 4, 8);
      const tip = Math.floor(r() * 4);
      if (tip === 0) v.box("metal", x, y, z, 1, 14, 1);
      if (tip === 1) v.box("lamp", x, y, z, 4, 3, 4);
      if (tip === 2) [6, 4, 2].forEach((s, i) => v.box(trim, x, y + i * 3, z, s, 3, s));
      if (tip === 3) {
        for (const a of [-3.5, 3.5]) for (const c of [-3.5, 3.5]) v.box("metal", x + a, y, z + c, 1, 8, 1);
        roof(x, z, 8, 8, y + 8, "metal");
      }
    }
    if (b.name) for (const s of [-1, 1]) for (const alongX of [true, false]) signOn(scene, b, top - 6, s, alongX);
  });
}

function signMaterial(text: string, bg: string, fg: string) {
  const el = document.createElement("canvas"), c = el.getContext("2d")!;
  c.font = "bold 14px 'Courier New', monospace";
  el.width = Math.ceil(c.measureText(text).width) + 10;
  el.height = 20;
  c.fillStyle = bg;
  c.fillRect(0, 0, el.width, 20);
  c.fillStyle = fg;
  c.font = "bold 14px 'Courier New', monospace"; // resizing a canvas resets its state
  c.textBaseline = "middle";
  c.fillText(text, 5, 11);
  const map = new THREE.CanvasTexture(el);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  return { mat: new THREE.MeshBasicMaterial({ map }), ratio: el.width / 20 };
}
export function sign(scene: THREE.Scene, text: string, h: number, x: number, y: number, z: number, turn: number, maxWidth = Infinity) {
  const { mat, ratio } = signMaterial(text, "#1d2a4a", "#ffe9b8"), high = Math.min(h, maxWidth / ratio), o = new THREE.Mesh(new THREE.PlaneGeometry(high * ratio, high), mat);
  o.position.set(x, y, z);
  o.rotation.y = turn;
  scene.add(o);
}
const signOn = (scene: THREE.Scene, b: Building, y: number, s: number, alongX: boolean) => alongX
  ? sign(scene, b.name!, 4.5, b.x, y, b.z + s * (b.d / 2 + 1.6), s > 0 ? 0 : Math.PI, b.w)
  : sign(scene, b.name!, 4.5, b.x + s * (b.w / 2 + 1.6), y, b.z, (s * Math.PI) / 2, b.d);

function transit(v: Blocks, scene: THREE.Scene) {
  // Marine stations: a flat roof over the middle of each pier.
  const names = ["Creek Harbour Marine Station", "Al Jadaf Marine Station"];
  const cells = new Grid(CELL, -2600, -1920, 2600, 1920);
  decks.filter(d => d.kind === "pier").forEach((d, i) => {
    cells.stroke([d.a, d.b], d.width, (x, z) => {
      const here = deckAt([x, z]);
      if (!here || here.t < 0.15 || here.t > 0.8) return;
      v.box("white", x, LAND + 4, z, CELL, 0.5, CELL, "mid");
      if (here.side > d.width / 2 - 2 && Math.round(here.t * 20) % 4 === 0) v.box("blue", x, LAND, z, 0.5, 4, 0.5, "mid");
    });
    for (const turn of [-1, 1]) sign(scene, names[i], 1.4, d.a[0] + (d.b[0] - d.a[0]) * 0.1, LAND + 5.2, d.a[1] + (d.b[1] - d.a[1]) * 0.1, -Math.atan2(d.b[1] - d.a[1], d.b[0] - d.a[0]) + (turn * Math.PI) / 2);
  });

  // Creek metro station: a stepped gold shell over a glazed concourse, on an elevated line.
  const H = LAND + 9, [x, z] = snap(station.at);
  cells.stroke(metro.pts, metro.width, (a, c) => v.box("concrete", a, H - 1, c, CELL, 1, CELL));
  for (const { p } of along(metro.pts, 34)) {
    const [a, c] = snap(p);
    v.box("concrete", a, LAND, c, 2, H - LAND - 1, 2);
    v.box("concrete", a, H - 2, c, 6, 1, 6);
  }
  v.box("stone", x, H - 1.5, z, station.length, 1.6, station.width + 4);
  for (let u = -46; u <= 46; u += 4)
    for (let y = 0; y < 14; y += 2) {
      const k = 1 - (u / 48) ** 2 - (y / 14) ** 2;
      if (k > 0.01) v.box(Math.abs(u) % 12 === 2 ? "dark" : "gold", x + u, H + y, z, 4, 2, Math.max(2, Math.round((station.width / 2 + 2) * Math.sqrt(k)) * 2));
    }
  v.add("glass", concourse.x - concourse.w / 2, LAND, concourse.z - concourse.d / 2, concourse.x + concourse.w / 2, H - 1.5, concourse.z + concourse.d / 2);
  for (const u of [-42, -28, 28, 42]) for (const s of [-1, 1]) v.box("concrete", x + u, LAND, z + s * 12, 2, H - LAND - 1.5, 2);
  for (const s of [-1, 1]) sign(scene, "Creek Metro Station", 3, x, H - 2.6, z + s * (concourse.d / 2 + 0.2), s > 0 ? 0 : Math.PI);
}

function vehicleShop(v: Blocks, scene: THREE.Scene) {
  const x0 = shop.x - shop.w / 2, x1 = shop.x + shop.w / 2, z0 = shop.z - shop.d / 2, z1 = shop.z + shop.d / 2;
  v.add("shop", x1 - 1, LAND, z0, x1, LAND + 4, z1);
  for (const z of [z0, z1 - 1]) v.add("blue", x0, LAND, z, x1 - 1, LAND + 4, z + 1);
  v.add("white", x0 - 2, LAND + 4, z0 - 0.5, x1, LAND + 4.6, z1 + 0.5);
  v.add("dark", x0 - 1.9, LAND + 4.6, z0 + 3, x0 - 1.6, LAND + 7, z1 - 3);
  v.add("wood", x0 + 0.4, LAND, z0 + 4, x0 + 1.6, LAND + 1.1, z1 - 4);
  for (const z of [-6, 0, 6]) v.box("lamp", shop.x, LAND + 3.6, shop.z + z, 1, 0.4, 1);
  sign(scene, "MARINA MOTORS", 2.2, x0 - 1.95, LAND + 5.8, shop.z, -Math.PI / 2);
  const keeper = createPerson(0x3d6ea8, 0x22252c, 0x9a6544);
  keeper.group.position.set(x0 + 2.4, LAND, shop.z);
  keeper.group.rotation.y = Math.PI;
  scene.add(keeper.group);
  stands.forEach((s, i) => {
    v.box("stone", s.x, LAND, s.z, s.w, 0.6, s.d);
    const o = new THREE.Mesh(models[items[i].id](), flatColors);
    o.position.set(s.x, LAND + 0.6, s.z);
    o.rotation.y = Math.PI;
    scene.add(o);
    sign(scene, `${items[i].price} Dhs`, 0.5, s.x - s.w / 2 - 0.02, LAND + 0.3, s.z, -Math.PI / 2);
  });
}

function greenery(v: Blocks, scene: THREE.Scene) {
  const r = rng(5), taken = new Set<string>();
  const clear = (p: P) => onLand(p) && !buildings.some(b => inBox(p, b, 7)) && roads.every(q => lineDist(p, q.pts, q === ring) > q.width / 2 + 1)
    && decks.every(d => lineDist(p, [d.a, d.b]) > d.width / 2 + 2) && lineDist(p, metro.pts) > 18 && lineDist(p, blueLine.pts) > 10 && !pitches.some(b => inBox(p, b, 3)) && !inPoly(p, cemetery) && streets.every(q => lineDist(p, q.pts) > q.width / 2 + 1) && places.every(s => lineDist(p, [s.at, s.at]) > 14)
    && props.every(b => !inBox(p, b, 10)) && chats.every(q => lineDist(p, [q, q]) > 5);
  /** One plant per cell. */
  const spot = (q: P): P | null => {
    const p = snap(q), k = p.join();
    if (taken.has(k) || !clear(p)) return null;
    taken.add(k);
    return p;
  };
  const palm = (q: P) => {
    const p = spot(q);
    if (!p) return;
    const [x, z] = p, h = 5 + Math.floor(r() * 5), y = LAND + h, bend = Math.round(h * (0.4 + r() * 0.3));
    const tx = x + (r() - 0.5) * 1.4, tz = z + (r() - 0.5) * 1.4; // the upper trunk leans away from the lower one
    v.box("log", x, LAND, z, 0.9, bend, 0.9, "mid");
    v.box("log", tx, LAND + bend - 0.3, tz, 0.7, h - bend + 0.3, 0.7, "mid");
    v.box("palm", tx, y, tz, 2, 1, 2, "mid");
    if (r() < 0.3) v.box("gold", tx + 0.6, y - 1, tz, 0.7, 1, 0.7, "near"); // dates
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // four fronds that droop in steps
      const l = 1.5 + r() * 1.8, wide = 0.8 + r() * 0.5, drop = 0.5 + r() * 0.7;
      v.box("palm", tx + a * (1 + l / 2), y + 0.1, tz + b * (1 + l / 2), a ? l : wide, 0.6, b ? l : wide, "mid");
      v.box("palm", tx + a * (1.4 + l), y + 0.1 - drop, tz + b * (1.4 + l), 1, 0.9, 1, "mid");
    }
  };
  const tree = (q: P) => {
    const p = spot(q);
    if (!p) return;
    const [x, z] = p, h = 3 + Math.floor(r() * 3), kind = r(), leaf = (a: number, y: number, c: number, w: number, high: number, d = w) => v.box("leaves", x + a, LAND + y, z + c, w, high, d, "mid");
    const trunk = 0.6 + r() * 0.6;
    v.box("log", x, LAND, z, trunk, h, trunk, "mid");
    if (kind < 0.55) { // round crown: a core with lumps on it
      const s = 3.5 + r() * 2;
      leaf(0, h - 1, 0, s, 2.6);
      for (let i = 0; i < 3; i++) leaf((r() - 0.5) * s, h - 1.4 + r() * 2.4, (r() - 0.5) * s, s * (0.45 + r() * 0.25), 1.6 + r());
    } else if (kind < 0.8) { // ghaf: a wide, flat shade
      leaf(0, h, 0, 5 + r() * 3, 1, 5 + r() * 3);
      leaf(r() - 0.5, h + 1, r() - 0.5, 3 + r() * 1.5, 0.8);
    } else for (let i = 0, n = 3 + Math.floor(r() * 2); i < n; i++) leaf(0, 1 + i * 1.8, 0, 3 - (i * 2.2) / n, 1.8); // cypress
  };

  for (const q of roads.filter(q => q.width >= 18))
    for (const s of [-1, 1]) for (const { p } of along(q === ring ? closed(q.pts) : q.pts, 18, s * (q.width / 2 + 3))) if (Math.hypot(...p) < 1800) palm(p);
  for (const { p } of along(closed(island), 14, 9)) if (inPoly(p, island) && lineDist(p, island, true) > 7) palm(p);
  for (const park of parks) {
    const xs = park.map(p => p[0]), zs = park.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0;
    for (let i = 0; i < (w * d) / 260; i++) {
      const p: P = [x0 + r() * w, z0 + r() * d], c = m(562, 362);
      if (inPoly(p, park) && lineDist(p, park, true) > 4 && Math.hypot(p[0] - c[0], p[1] - c[1]) > 36) (r() < 0.25 ? palm : tree)(p);
    }
  }
  for (const { p } of along(closed(ring.pts), 6)) if (r() < 0.7) v.box("leaves", ...((q: P) => [q[0], LAND, q[1]] as const)(snap(p)), 1.6, 1, 1.6, "near");

  // Lamp posts, with a square pool of light under each.
  const pools: THREE.Matrix4[] = [];
  for (const q of [...roads.filter(q => q.width >= 12), ...streets])
    for (const { p } of along(q === ring ? closed(q.pts) : q.pts, q.width >= 12 ? 36 : 46, q.width / 2 + (q.width >= 12 ? 2 : 4))) {
      const at = (q.width < 12 || Math.hypot(...p) < 1800) && spot(p);
      if (!at) continue;
      v.box("dark", at[0], LAND, at[1], 0.4, 5, 0.4, "mid");
      v.box("lamp", at[0], LAND + 5, at[1], 1, 1, 1, "mid");
      for (const s of [15, 11, 7]) pools.push(new THREE.Matrix4().makeScale(s, 1, s).setPosition(at[0], LAND + (q.width >= 12 ? 0.04 : 0.13), at[1]));
    }
  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    color: 0xff9a3c, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16,
  }), pools.length);
  pools.forEach((p, i) => glow.setMatrixAt(i, p));
  scene.add(glow);

  // Benches along the quay, umbrellas and loungers on the beach.
  for (const { p } of along(closed(island), 26, 5)) {
    const at = inPoly(p, island) && lineDist(p, island, true) > 3.5 && spot(p);
    if (!at) continue;
    v.box("wood", at[0], LAND + 0.5, at[1], 2, 0.25, 1, "near");
    for (const s of [-0.75, 0.75]) v.box("dark", at[0] + s, LAND, at[1], 0.25, 0.5, 0.8, "near");
  }
  let n = 0;
  for (const off of [-11, -19])
    for (const { p } of along(beach, 9, off)) {
      const at = spot(p);
      if (!at) continue;
      const [x, z] = at, cloth: Block = (["red", "cream", "blue"] as const)[n++ % 3];
      v.box("wood", x, LAND, z, 0.3, 3, 0.3, "near");
      v.box(cloth, x, LAND + 2.5, z, 3, 0.5, 3, "mid");
      v.box("white", x, LAND + 3, z, 1, 0.5, 1, "mid");
      for (const s of [-1.6, 1.6]) v.box("white", x, LAND, z + s, 2, 0.5, 0.9, "near");
    }
  return glow.material;
}

function marina(v: Blocks) {
  const r = rng(77);
  for (const { x0: ax, x1: bx, z } of pontoons) {
    v.add("wood", ax, 0.6, z - 1, bx, 1.2, z + 1);
    for (let x = ax + 6; x < bx - 4; x += 8)
      for (const s of [-1, 1]) {
        const L = 9 + Math.floor(r() * 7), W = 2.8 + (L - 9) * 0.2, at = (q: number) => z + s * (2 + q);
        if (r() < 0.2 || groundAt([x, at(L + 6)]) !== null) continue;
        // Bow points away from the pontoon; `q` is the distance from the stern.
        const part = (b: Block, w: number, q0: number, q1: number, y0: number, y1: number) =>
          v.add(b, x - w / 2, y0, Math.min(at(q0), at(q1)), x + w / 2, y1, Math.max(at(q0), at(q1)), "mid");
        const kind = r(), hull: Block = r() < 0.7 ? "white" : r() < 0.5 ? "blue" : "dark";
        part(hull, W, 0, L - 4, 0.3, 2);
        part(hull, W * 0.75, L - 4, L - 2, 0.5, 2.2);
        part(hull, W * 0.4, L - 2, L, 0.8, 2.4);
        part("wood", W * 0.8, 0, 2.4, 2, 2.1);
        if (kind < 0.25) { // sailing boat: low cabin, tall mast, sail rolled up on the boom
          part("white", W * 0.6, 3, L - 4, 2, 2.7);
          part("metal", 0.25, L / 2, L / 2 + 0.25, 2.7, 6 + L * 0.6);
          part(r() < 0.5 ? "blue" : "cream", 0.5, 1.5, L / 2, 3.6, 4.1);
          continue;
        }
        const decks = L < 11 ? 1 : 1 + Math.floor(r() * 3), back = 2 + r();
        let y = 2, bow = L - 4.4 - r();
        for (let i = 0; i < decks && bow - back - i > 2; i++, y += 1.4, bow -= 1.4 + r()) { // each deck is shorter than the one below
          part("dark", W * (0.76 - i * 0.12), back + i, bow, y, y + 1);
          part("white", W * (0.82 - i * 0.12), back + i - 0.3, bow - 0.3, y + 1, y + 1.4);
        }
        part("metal", 0.25, back + decks, back + decks + 0.25, y, y + 1.5 + r() * 2);
      }
  }
}

/** Downtown and Burj Khalifa on the western horizon, about 6 km away. */
function skyline(v: Blocks) {
  const r = rng(12), x = -5900, z = 900;
  [[64, 0, 130], [52, 130, 250], [40, 250, 370], [30, 370, 480], [20, 480, 590], [12, 590, 680], [6, 680, 760], [3, 760, 828]].forEach(([w, a, b]) => {
    v.box("metal", x, a, z, w, b - a, w * 0.5);
    v.box("metal", x, a, z, w * 0.5, b - a - 18, w);
  });
  for (let i = 0; i < 130; i++) {
    const h = 50 + r() ** 2.4 * 270, w = 28 + r() * 28, tiers = 1 + Math.floor(r() * 3), k = 0.7 + r() * 0.5, px = x + (r() - 0.6) * 1700, pz = z + (r() + r() - 1) * 2900;
    if (Math.hypot(px - x, pz - z) < 90) continue;
    const skin: Block = r() < 0.5 ? "metal" : "concrete";
    for (let i = 0; i < tiers; i++) v.box(skin, px, (i * h) / tiers, pz, w * (1 - i * 0.25), h / tiers, w * k * (1 - i * 0.25));
    if (r() < 0.4) v.box("metal", px, h, pz, 4, h * 0.2, 4);
  }
}

function cloudLayer() {
  const r = rng(31), list: THREE.Matrix4[] = [];
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * 9000, z = (r() - 0.5) * 9000;
    const y = 400 + Math.floor(r() * 5) * 20, size = 0.6 + r() * 0.8;
    for (let k = 0, n = 2 + Math.floor(r() * 4); k < n; k++) { // up to five slabs; later ones are smaller and may sit on top
      const f = size * (1 - k * 0.13), w = (80 + r() * 140) * f, d = (60 + r() * 80) * f, up = k && r() < 0.5 ? 12 : 0;
      list.push(new THREE.Matrix4().makeScale(w, 14, d).setPosition(x + (r() - 0.5) * 160 * size, y + up + k * 0.1, z + (r() - 0.5) * 120 * size)); // k * 0.1 keeps tops from flickering
    }
  }
  const o = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ color: 0xffe2d6 }), list.length);
  list.forEach((q, i) => o.setMatrixAt(i, q));
  return o;
}

export function createWorld(renderer: THREE.WebGLRenderer) {
  hazeLikeSky();
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xffffff, 0.00022); // its colour comes from hazeLikeSky

  const sun = new THREE.DirectionalLight(), R = 220;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 2400 });
  sun.shadow.normalBias = 0.3;
  const ambient = new THREE.HemisphereLight();
  scene.add(sun, sun.target, ambient);

  const v = new Blocks();
  ground(v);
  city(v, scene);
  transit(v, scene);
  drawScenery(v, scene);
  vehicleShop(v, scene);
  const pools = greenery(v, scene);
  marina(v);
  skyline(v);
  const cull = v.build(scene), live = createLife(scene);
  const sky = skyDome(), water = waterPlane(), clouds = cloudLayer();
  scene.add(sky, water, clouds);

  // The shadow map only needs redrawing when the player has moved.
  renderer.shadowMap.autoUpdate = false;
  const last = new THREE.Vector3(Infinity), toSun = new THREE.Vector3();
  /** Dresses the world for the time on the player's clock. */
  function dress() {
    const now = new Date(), look = daylight(now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600);
    day.set([...look.sun, ...look.colours.slice(0, 7).flat(), look.lit, look.stars, look.water]);
    [sun.color, ambient.color, ambient.groundColor, clouds.material.emissive].forEach((c, i) => {
      const [r, g, b] = look.colours[7 + i];
      c.setRGB(r, g, b, THREE.SRGBColorSpace);
    });
    sun.intensity = look.light;
    ambient.intensity = look.ambient;
    pools.opacity = look.lit * 0.54;
    toSun.fromArray(look.sun).setY(Math.max(look.sun[1], 0.08)); // never lit from below the ground
    last.set(Infinity, 0, 0); // redraw the shadows
  }
  let wait = 0; // seconds until the next look at the clock
  return {
    scene,
    hit: live.hit,
    update(dt: number, eye: THREE.Vector3) {
      water.material.uniforms.time.value += dt;
      clouds.position.x = ((clouds.position.x + dt * 4 + 4500) % 9000) - 4500;
      sky.position.copy(eye);
      if ((wait -= dt) <= 0) {
        wait = 10;
        dress();
      }
      live.update(dt, eye);
      cull(eye);
      if (last.distanceToSquared(eye) < 600) return;
      last.copy(eye);
      sun.target.position.set(eye.x, 0, eye.z);
      sun.position.copy(sun.target.position).addScaledVector(toSun, 1200);
      renderer.shadowMap.needsUpdate = true;
    },
  };
}
