// Block rendering. Every solid thing is an axis-aligned box; its 16 px-per-metre block texture comes from
// world position, so one box can stand for thousands of blocks and no per-block data is stored.
import * as THREE from "three";
import { LAND, rng } from "./map";

const PX = 64; // one texture layer covers 4 x 4 m, i.e. 4 x 4 blocks
type Paint = (set: (x: number, y: number, w: number, h: number, rgb: number, jitter?: number, glow?: boolean) => void, r: () => number) => void;

const plain = (rgb: number, jitter: number, joints = 0): Paint => set => {
  set(0, 0, PX, PX, rgb, jitter);
  if (joints) for (let i = 0; i < PX; i += joints) {
    set(i, 0, 1, PX, shade(rgb, 0.82), 6);
    set(0, i, PX, 1, shade(rgb, 0.82), 6);
  }
};
const shade = (rgb: number, k: number) => [16, 8, 0].reduce((v, s) => v | (Math.min(255, ((rgb >> s) & 255) * k) << s), 0);
const pane = (set: Parameters<Paint>[0], x: number, y: number, w: number, h: number) => {
  set(x - 1, y - 1, w + 2, h + 2, 0x3a3f45);
  set(x, y, w, h, 0x4f7186, 10, true);
  for (let i = 0; i < Math.min(w, h) - 3; i++) set(x + 2 + i, y + 2 + i, 2, 1, 0x86aebd, 0, true); // glint
  set(x + Math.floor(w / 2), y, 1, h, 0x3a3f45);
};
/** Wall with one window per 4 m bay. */
const wall = (rgb: number, x: number, y: number, w: number, h: number): Paint => set => {
  set(0, 0, PX, PX, rgb, 14);
  for (let i = 0; i < PX; i += 16) set(0, i, PX, 1, shade(rgb, 0.88), 6);
  pane(set, x, y, w, h);
};

const LAYERS = {
  sand: plain(0xd8bd8a, 22), dirt: plain(0x86613f, 26), grass: plain(0x6a9a3e, 34), paving: plain(0xc9bda9, 14, 16), stone: plain(0x9a958c, 20, 32),
  asphalt: plain(0x4a4a50, 14), line: plain(0xd9d5c6, 14), concrete: plain(0xbdb4a5, 14), white: plain(0xece6da, 10), dark: plain(0x34363c, 10),
  metal: plain(0xa5abb0, 10), glass: plain(0x7fa9b8, 12, 16), gold: plain(0xe0a93c, 26, 16), leaves: plain(0x4c7d34, 48), palm: plain(0x5f9240, 44),
  red: plain(0xb5443a, 16), pink: plain(0xf08fa0, 16), blue: plain(0x3d6ea8, 16), cream: plain(0xf0dfb8, 12),
  log: (set, r) => { set(0, 0, PX, PX, 0x7a5a3a, 16); for (let x = 0; x < PX; x += 4) set(x, 0, 1 + Math.floor(r() * 2), PX, 0x5d432b, 14); },
  wood: set => { set(0, 0, PX, PX, 0xa87c4f, 18); for (let y = 0; y < PX; y += 4) set(0, y, PX, 1, 0x7e5b38, 10); },
  wallShed: set => { set(0, 0, PX, PX, 0xaaa79e, 10); for (let x = 0; x < PX; x += 4) set(x, 0, 1, PX, 0x8b8982, 6); },
  // From here on, pixels marked `glow` light up at random per window; `shop` and `lamp` always do.
  wallGlass: wall(0x7f8f9b, 3, 8, 58, 53), wallWhite: wall(0xe9e2d4, 8, 14, 48, 42), wallBeige: wall(0xcda878, 14, 16, 36, 36), wallLow: wall(0xe0cba4, 18, 18, 28, 30),
  shop: (set, r) => {
    set(0, 0, PX, PX, 0x4a3a2c, 10);
    set(4, 4, 56, 44, 0xf0b45c, 26, true);
    for (const y of [16, 26, 36]) {
      set(4, y, 38, 1, 0x4a3018);
      for (let x = 6; x < 40; x += 4) set(x, y + 1, 3, 3 + Math.floor(r() * 5), [0xa8543c, 0x4d7a8a, 0xd8c27a, 0x6f8a4a][Math.floor(r() * 4)], 16);
    }
    set(42, 4, 2, 44, 0x33291f);
    set(0, 50, PX, 12, 0x2c2622, 6);
    for (let x = 10; x < 54; x += 6) set(x, 53, 4, 6, 0xffe3a6, 0, true); // sign lettering
  },
  lamp: set => { set(0, 0, PX, PX, 0xffd98a, 30, true); for (let i = 0; i < PX; i += 16) { set(i, 0, 1, PX, 0xd89a45, 10, true); set(0, i, PX, 1, 0xd89a45, 10, true); } },
} satisfies Record<string, Paint>;
export type Block = keyof typeof LAYERS;
const NAMES = Object.keys(LAYERS) as Block[];
const id = (b: Block) => NAMES.indexOf(b);

function texture() {
  const data = new Uint8Array(PX * PX * 4 * NAMES.length);
  NAMES.forEach((name, layer) => {
    const r = rng(layer * 97 + 5), paint: Paint = LAYERS[name];
    paint((x0, y0, w, h, rgb, jitter = 8, glow = false) => {
      for (let y = Math.max(0, y0); y < Math.min(PX, y0 + h); y++)
        for (let x = Math.max(0, x0); x < Math.min(PX, x0 + w); x++) {
          const i = (layer * PX * PX + y * PX + x) * 4, n = (r() - 0.5) * jitter;
          for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, ((rgb >> (16 - 8 * k)) & 255) + n));
          data[i + 3] = glow ? 0 : 255;
        }
    }, r);
  });
  const t = new THREE.DataArrayTexture(data, PX, PX, NAMES.length);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Of a box's six faces a viewer sees three at most, so only three are drawn, and each box turns them to the viewer.
 *  Corners come as (u, v, axis). A face on the far side is turned, not mirrored, so its front stays outside. */
const FACES = /* glsl */ `
  attribute vec3 middle;
  attribute vec3 size;
  vec3 facing( vec3 toViewer ) {
    vec3 s = mix( vec3( - 1.0 ), vec3( 1.0 ), step( 0.0, toViewer ) );
    return position.z < 0.5 ? vec3( s.x, 0.0, 0.0 ) : position.z < 1.5 ? vec3( 0.0, s.y, 0.0 ) : vec3( 0.0, 0.0, s.z );
  }
  vec3 corner( vec3 n ) {
    float s = n.x + n.y + n.z, u = position.x * s, v = position.y;
    return middle + size * ( position.z < 0.5 ? vec3( 0.5 * s, u, v ) : position.z < 1.5 ? vec3( v, 0.5 * s, u ) : vec3( u, v, 0.5 * s ) );
  }`;

/** Draws the boxes into the shadow map. three.js draws back faces there, so the boxes turn the faces away from the sun. */
function shadowMaterial() {
  const mat = new THREE.MeshDepthMaterial();
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${FACES}`)
      .replace("#include <begin_vertex>", "vec3 transformed = corner( facing( - vec3( viewMatrix[ 0 ].z, viewMatrix[ 1 ].z, viewMatrix[ 2 ].z ) ) );");
  };
  return mat;
}

function blockMaterial() {
  const mat = new THREE.MeshLambertMaterial(), blocks = { value: texture() };
  mat.defines = { HAS_NORMAL: "" }; // the shader makes the normals; without this three.js skips the shadow offset
  mat.onBeforeCompile = s => {
    s.uniforms.blocks = blocks;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${FACES}\nattribute vec2 tiles;\nvarying vec3 vWorld;\nvarying vec3 vFace;\nvarying float vTile;`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = facing( cameraPosition - middle );")
      .replace("#include <begin_vertex>", `vec3 transformed = corner( objectNormal );
        vWorld = transformed;
        vFace = objectNormal;
        vTile = abs( objectNormal.y ) > 0.5 ? tiles.x : tiles.y;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray blocks;\nvarying vec3 vWorld;\nvarying vec3 vFace;\nvarying float vTile;")
      .replace("#include <map_fragment>", `
        vec3 q = vec3( vWorld.x, vWorld.y - ${LAND.toFixed(1)}, vWorld.z ) / 4.0;
        bool flatFace = abs( vFace.y ) > 0.5;
        vec4 texel = texture( blocks, vec3( flatFace ? q.xz : abs( vFace.x ) > 0.5 ? q.zy : q.xy, floor( vTile + 0.5 ) ) );
        diffuseColor.rgb *= texel.rgb;
        if ( ! flatFace ) diffuseColor.rgb *= mix( 0.62, 1.0, smoothstep( 0.0, 1.0, q.y ) ); // shade where walls meet the ground
        float glow = 1.0 - texel.a;`)
      .replace("#include <emissivemap_fragment>", `
        vec3 bay = floor( q - vFace * 0.01 );
        float dice = fract( sin( dot( bay, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.55 );
        if ( vTile > ${(id("shop") - 0.5).toFixed(1)} ) totalEmissiveRadiance += texel.rgb * glow * 1.5;
        else if ( dice < day[ 8 ].x ) totalEmissiveRadiance += mix( vec3( 0.75, 0.30, 0.06 ), vec3( 0.8, 0.48, 0.16 ), fract( dice * 4.0 ) ) * glow;`);
  };
  return mat;
}

const SPLIT = 260; // metres per culling cell
type Range = "near" | "mid" | "all";
const REACH: Record<Range, number> = { near: 260, mid: 900, all: Infinity };

/** Collects boxes and draws them as a few instanced meshes, one per map cell and view range. */
export class Blocks {
  private lists = new Map<string, number[]>();
  count = 0;
  /** Box between two corners. `side` is the block shown on vertical faces, when it differs from the top. */
  add(top: Block, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, range: Range = "all", side = top) {
    const key = `${Math.floor((x0 + x1) / 2 / SPLIT)},${Math.floor((z0 + z1) / 2 / SPLIT)},${range}`;
    (this.lists.get(key) ?? this.lists.set(key, []).get(key)!).push(x0, y0, z0, x1, y1, z1, id(top), id(side));
    this.count++;
  }
  /** Box by centre and size; `y` is its bottom. */
  box(top: Block, x: number, y: number, z: number, w: number, h: number, d: number, range: Range = "all") {
    this.add(top, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, range);
  }
  /** Adds everything to the scene. The returned function hides cells too far from the viewpoint. */
  build(scene: THREE.Scene) {
    const mat = blockMaterial(), shadow = shadowMaterial(), cells: { o: THREE.Mesh; x: number; z: number; far: number }[] = [];
    const corners = new THREE.BufferAttribute(new Float32Array([0, 1, 2].flatMap(axis => [-0.5, -0.5, axis, 0.5, -0.5, axis, 0.5, 0.5, axis, -0.5, 0.5, axis])), 3);
    const index = [0, 4, 8].flatMap(i => [i, i + 1, i + 2, i, i + 2, i + 3]), all = new THREE.Box3(), box = new THREE.Box3();
    for (const [key, v] of this.lists) {
      const n = v.length / 8, [cx, cz, range] = key.split(","), far = REACH[range as Range], tiles = new Uint8Array(n * 2), middle = new Float32Array(n * 3), size = new Float32Array(n * 3);
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute("position", corners);
      geo.setIndex(index);
      geo.instanceCount = n;
      const o = new THREE.Mesh(geo, mat);
      o.customDepthMaterial = shadow;
      all.makeEmpty();
      for (let i = 0; i < n; i++) {
        const [x0, y0, z0, x1, y1, z1, top, side] = v.slice(i * 8, i * 8 + 8);
        middle.set([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], i * 3);
        size.set([x1 - x0, y1 - y0, z1 - z0], i * 3);
        all.union(box.set(box.min.set(x0, y0, z0), box.max.set(x1, y1, z1)));
        tiles.set([top, side], i * 2);
      }
      geo.setAttribute("tiles", new THREE.InstancedBufferAttribute(tiles, 2));
      geo.setAttribute("middle", new THREE.InstancedBufferAttribute(middle, 3));
      geo.setAttribute("size", new THREE.InstancedBufferAttribute(size, 3));
      geo.boundingSphere = all.getBoundingSphere(new THREE.Sphere());
      o.castShadow = o.receiveShadow = true;
      scene.add(o);
      if (far < Infinity) cells.push({ o, x: (Number(cx) + 0.5) * SPLIT, z: (Number(cz) + 0.5) * SPLIT, far: far + SPLIT * 0.71 });
    }
    this.lists.clear();
    return (eye: THREE.Vector3) => {
      for (const c of cells) c.o.visible = Math.hypot(c.x - eye.x, eye.y, c.z - eye.z) < c.far;
    };
  }
}

/** Flat grid of block ids that merges into as few boxes as it can. */
export class Grid {
  private data: Uint8Array;
  private nx: number;
  private nz: number;
  constructor(readonly size: number, readonly x0: number, readonly z0: number, x1: number, z1: number) {
    this.nx = Math.round((x1 - x0) / size);
    this.nz = Math.round((z1 - z0) / size);
    this.data = new Uint8Array(this.nx * this.nz);
  }
  private at = (x: number, z: number) => {
    const i = Math.floor((x - this.x0) / this.size), j = Math.floor((z - this.z0) / this.size);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i;
  };
  get(x: number, z: number): Block | null {
    const v = this.data[this.at(x, z)];
    return v ? NAMES[v - 1] : null;
  }
  /** Overwrites land only; water stays water. */
  set(x: number, z: number, b: Block | null) {
    const i = this.at(x, z);
    if (i >= 0 && this.data[i]) this.data[i] = b ? id(b) + 1 : 0;
  }
  fill(poly: [number, number][], b: Block) {
    for (let j = 0; j < this.nz; j++) {
      const z = this.z0 + (j + 0.5) * this.size, cuts: number[] = [];
      for (let i = 0, k = poly.length - 1; i < poly.length; k = i++)
        if (poly[i][1] > z !== poly[k][1] > z) cuts.push(poly[i][0] + ((z - poly[i][1]) * (poly[k][0] - poly[i][0])) / (poly[k][1] - poly[i][1]));
      cuts.sort((a, c) => a - c);
      for (let c = 0; c + 1 < cuts.length; c += 2) {
        const from = Math.max(0, Math.ceil((cuts[c] - this.x0) / this.size - 0.5)), to = Math.min(this.nx, Math.ceil((cuts[c + 1] - this.x0) / this.size - 0.5));
        if (to > from) this.data.fill(id(b) + 1, j * this.nx + from, j * this.nx + to);
      }
    }
  }
  /** Calls back for each cell centre within `width` / 2 of a line. */
  stroke(pts: [number, number][], width: number, each: (x: number, z: number) => void) {
    const s = this.size, h = width / 2, seen = new Set<number>();
    for (let k = 1; k < pts.length; k++) {
      const [ax, az] = pts[k - 1], dx = pts[k][0] - ax, dz = pts[k][1] - az, l2 = dx * dx + dz * dz || 1;
      for (let z = Math.floor((Math.min(az, az + dz) - h) / s) * s + s / 2; z < Math.max(az, az + dz) + h; z += s)
        for (let x = Math.floor((Math.min(ax, ax + dx) - h) / s) * s + s / 2; x < Math.max(ax, ax + dx) + h; x += s) {
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), i = this.at(x, z);
          if (i >= 0 && !seen.has(i) && Math.hypot(x - ax - t * dx, z - az - t * dz) <= h) {
            seen.add(i);
            each(x, z);
          }
        }
    }
  }
  /** Greedy merge: widest run, then as deep as that run repeats. */
  build(out: (b: Block, x0: number, z0: number, x1: number, z1: number) => void) {
    const { data, nx, nz, size } = this;
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const v = data[j * nx + i];
        if (!v) continue;
        let w = 1, d = 1;
        while (i + w < nx && data[j * nx + i + w] === v) w++;
        grow: for (; j + d < nz; d++) for (let k = 0; k < w; k++) if (data[(j + d) * nx + i + k] !== v) break grow;
        for (let k = 0; k < d; k++) data.fill(0, (j + k) * nx + i, (j + k) * nx + i + w);
        out(NAMES[v - 1], this.x0 + i * size, this.z0 + j * size, this.x0 + (i + w) * size, this.z0 + (j + d) * size);
      }
  }
}
