// Real places that are not plain towers, and scenery between Creek metro station and Creek Harbour.
import type * as THREE from "three";
import { CELL, LAND, blueGap, blueLine, blueStation, bluePiers, buildings, cemetery, cemeteryGate, inPoly, lineDist, mangroves, rng, shopfronts, tower, type Building } from "./map";
import { Grid, type Block, type Blocks } from "./voxels";
import { sign } from "./world";

const label = (scene: THREE.Scene, b: Building, y: number, out = 0.3) => {
  if (b.name) for (const s of [-1, 1]) sign(scene, b.name, 2.4, b.x, y, b.z + s * (b.d / 2 + out), s > 0 ? 0 : Math.PI, Math.max(b.w, 10));
};

/** Draws one building whose style is not a tower, shed or low block. It stays inside the building's box, except crane jibs and tree tops. */
export function drawLandmark(v: Blocks, scene: THREE.Scene, b: Building) {
  const { x, z, w, d, h } = b, top = LAND + h;
  switch (b.style) {
    case "library": // an open book on its stand: two stepped leaves leaning away from the spine
      for (let y = 0; y < h; y += 4)
        for (const s of [-1, 1]) {
          const out = 3 + (y / h) * (d / 2 - 6);
          v.box(y % 8 ? "white" : "glass", x, LAND + y, z + s * out, w - (y % 8 ? 0 : 2), 4, 6);
        }
      v.box("glass", x, LAND, z, w - 8, 12, 12);
      return label(scene, b, top - 2, -1.6);
    case "parking":
      for (let y = 0; y < h; y += 4) {
        v.box("concrete", x, LAND + y, z, w, 1.4, d);
        for (const i of [-1, 0, 1]) for (const j of [-1, 1]) v.box("concrete", x + i * (w / 2 - 1), LAND + y + 1.4, z + j * (d / 2 - 1), 1.4, 2.6, 1.4, "mid");
        v.box("dark", x, LAND + y + 1.4, z, w - 8, 2.6, d - 8, "mid");
      }
      v.box("concrete", x, top - 0.5, z, w, 0.5, d);
      return label(scene, b, LAND + 6.6);
    case "mall": {
      const wall: Block = b.name === "FLATPACK BARN" ? "blue" : "cream";
      if (wall === "cream" && w > 100) mallSigns(scene, b);
      v.box("shop", x, LAND, z, w - 1, 4, d - 1);
      v.box(wall, x, LAND + 4, z, w, h - 5, d);
      return v.box("glass", x, top - 1, z, w / 2, 1, d / 3);
    }
    case "mosque": { // prayer hall with a stepped dome, four small domes and a minaret
      v.box("white", x, LAND, z, w, 9, d);
      v.box("cream", x, LAND + 9, z, w, 1, d);
      [16, 18, 16, 12, 6].forEach((s, i) => v.box(i ? "cream" : "white", x, LAND + 10 + i * 2, z, s, 2, s));
      v.box("gold", x, LAND + 20, z, 0.6, 3, 0.6, "mid");
      for (const i of [-1, 1]) for (const j of [-1, 1]) if (i + j < 2) v.box("cream", x + i * (w / 2 - 4), LAND + 10, z + j * (d / 2 - 4), 5, 3, 5, "mid");
      for (const [y, h, s] of [[0, 20, 4], [20, 1, 6], [21, 10, 3], [31, 1, 5], [32, 5, 2]]) v.box("white", x + w / 2 - 3, LAND + y, z + d / 2 - 3, s, h, s);
      v.box("gold", x + w / 2 - 3, LAND + 37, z + d / 2 - 3, 0.5, 3, 0.5, "mid");
      for (const u of [-9, -3, 3]) for (const s of [-1, 1]) v.box("glass", x + u, LAND + 1, z + (s * d) / 2, 2.4, 5, 0.3, "mid");
      return label(scene, b, LAND + 7.6);
    }
    case "ship": // a wooden dhow on the slipway
      for (const u of [-14, 0, 14]) v.box("concrete", x + u, LAND, z, 2, 2, 8, "mid");
      v.box("wood", x, LAND + 2, z, w - 12, 2, 6);
      v.box("wood", x, LAND + 4, z, w - 4, 3, 10);
      for (const s of [-1, 1]) v.box("blue", x, LAND + 7, z + s * 5, w, 1, 1, "mid");
      v.box("white", x - 11, LAND + 7, z, 10, 5, 7, "mid");
      v.box("log", x + 6, LAND + 7, z, 0.8, 12, 0.8, "mid");
      return label(scene, b, LAND + 5.5);
    case "crane":
      v.box("red", x, LAND, z, 2, h, 2);
      v.box("red", x + 10, top - 4, z, 40, 1.4, 1.4);
      v.box("concrete", x - 9, top - 7, z, 4, 3, 3);
      return v.box("dark", x + 24, top - 22, z, 0.3, 18, 0.3, "mid");
    case "fountain":
      v.box("stone", x, LAND, z, w, 0.8, d);
      v.box("blue", x, LAND + 0.8, z, w - 2, 0.2, d - 2, "mid");
      (["pink", "blue", "lamp", "pink", "blue"] as const).forEach((c, i) => {
        const a = i * 1.257;
        v.box(c, x + Math.cos(a) * 3.6, LAND + 1, z + Math.sin(a) * 3.6, 0.4, 2.4, 0.4, "mid");
      });
      return v.box("white", x, LAND + 1, z, 0.6, 5, 0.6, "mid");
    case "flowerTree":
      v.box("white", x, LAND, z, 1, h - 4, 1);
      for (const [a, c, y, s] of [[0, 0, 0, 5], [3, 1, -2, 3], [-3, -1, -1, 3], [1, -3, -2, 3], [-1, 3, -1, 3]]) {
        v.box("pink", x + a, top - 4 + y, z + c, s, 1.6, s);
        v.box("lamp", x + a, top - 2.4 + y, z + c, 1, 0.4, 1, "mid");
      }
      return;
    case "play": // a wrecked ship to climb, with a slide and a mast
      v.box("cream", x, LAND, z, w, 0.2, d, "mid");
      v.box("wood", x - 3, LAND, z, 12, 2.4, 5, "mid");
      v.box("log", x - 3, LAND + 2.4, z, 0.6, 7, 0.6, "mid");
      v.box("red", x - 1, LAND + 5, z, 4, 3, 0.3, "mid");
      for (let i = 0; i < 4; i++) v.box("blue", x + 4 + i, LAND, z, 1, 2.4 - i * 0.6, 1.6, "mid");
      return label(scene, b, LAND + 1.2);
    case "towerBase":
      v.box("concrete", x, LAND, z, w, 3, d);
      v.box("stone", x, LAND + 3, z, w - 16, 3, d - 16);
      for (let u = -14; u <= 14; u += 4) for (const s of [-14, 14]) v.box("metal", x + u, LAND + 6, z + s, 0.4, 2, 0.4, "mid"), v.box("metal", x + s, LAND + 6, z + u, 0.4, 2, 0.4, "mid");
      return label(scene, b, LAND + 1.6);
  }
}

/** Invented shops and restaurants of the mall. */
const mallShops = ("Camel Mart,Moonbeam Cinema,Corner Wardrobe,Big Basket Hypermarket,Swift Gazelle Sports,Sun Hat Company,Paper Crane Gifts,Left Shoe Right Shoe,Button and Thread,Tiny Teapot,Cloud Nine Pillows,Lamp Alley,Bubble Bath Shop,Sandal Street,"
  + "Good Morning Pyjamas,Bounce Barn,Puzzle Palace,Red Kite Toys,Pearl Bank,Dhow Mobile,Quick Coin Exchange,Seven Herbs Pharmacy,Velvet Coat,Old Atlas Maps,Denim Dune,Wheels and Laces,Sock Drawer,Silk Road Scarves,"
  + "Oud and Amber,Happy Feet Insoles,Rose Water Perfumes,Petal Post,Needle Nook,Gold Thread Jewellers,Sugar Dune Sweets,Linen Loft,Falcon Optics,Desert Drums,Book Nomad,Kite and Kettle,Guitar Pick Diner,Noodle Harbour,"
  + "Mama Basil,Lentil and Lime,Waffle Wagon,Burger Bay,Taco Tide,Pancake Pirates,Smoky Camel Grill,Peri Peri Parrot,Cheesecake Cove,Steak Saddle,Five Olives,Paper Lantern,Saffron Spoon,Sushi Dhow,"
  + "Hot Pot Island,Snowy Dune Gelato,Foot Long Sandwiches,Golden Drumstick,Curry Compass,Dumpling Dock,Tomato Pier,Kebab Corner,Wok This Way,Gyro Hero,Rib Tickler,Maple Mug Coffee,Donut Dunes,Hummus House").split(",");
/** Hangs the shop names round the mall in bands; one sign per band keeps this to eight draws. */
function mallSigns(scene: THREE.Scene, b: Building) {
  const left = [...mallShops], H = 1.65;
  for (const y of [LAND + 5.2, LAND + 7.4])
    for (const alongX of [true, false]) for (const s of [-1, 1]) {
      const width = (alongX ? b.w : b.d) - 4, fits = (width / H) * 20 / 8.6 - 2; // characters, at the sign font's size
      let band = "";
      while (left.length && band.length + left[0].length + 3 < fits) band += (band && " | ") + left.shift();
      if (band) sign(scene, band, H, b.x + (alongX ? 0 : s * (b.w / 2 + 0.2)), y, b.z + (alongX ? s * (b.d / 2 + 0.2) : 0), alongX ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2, width);
    }
}

export function drawScenery(v: Blocks, scene: THREE.Scene) {
  // New metro line viaduct, with a gap in the middle where the two sides have yet to meet.
  const H = LAND + 9, cells = new Grid(CELL, -2600, -1920, 2600, 1920), gap = (x: number) => x > blueGap[0] && x < blueGap[1];
  cells.stroke(blueLine.pts, blueLine.width, (x, z) => { if (!gap(x)) v.box("concrete", x, H - 1, z, CELL, 1, CELL); });
  for (const { at: [x, z], w } of bluePiers) {
    if (gap(x)) continue;
    v.box("concrete", x, -4, z, w, H + 2, w);
    v.box("concrete", x, H - 2, z, 8, 1, 8);
  }
  const { x, z } = blueStation;
  v.box("stone", x, H - 1, z, 80, 1, 32);
  for (let u = -36; u <= 36; u += 12) for (const s of [-1, 1]) { // station frame, not clad yet
    v.box("metal", x + u, H, z + s * 14, 1, 12, 1);
    v.box("concrete", x + u, LAND, z + s * 14, 2, H - LAND - 1, 2);
    if (s > 0) v.box("metal", x + u, H + 12, z, 1, 1, 29);
  }
  for (const s of [-1, 1]) sign(scene, "New metro line - opening soon", 2.4, x, H + 2, z + s * 16.2, s > 0 ? 0 : Math.PI);

  // Cemetery: rows of headstones inside a low wall.
  cells.stroke([...cemetery, cemetery[0]], 2, (a, c) => { if (Math.hypot(a - cemeteryGate[0], c - cemeteryGate[1]) > 5) v.box("cream", a, LAND, c, CELL, 1.4, CELL, "mid"); });
  const xs = cemetery.map(p => p[0]), zs = cemetery.map(p => p[1]);
  for (let a = Math.min(...xs); a < Math.max(...xs); a += 5)
    for (let c = Math.min(...zs); c < Math.max(...zs); c += 3) {
      if (!inPoly([a, c], cemetery) || lineDist([a, c], cemetery, true) < 5 || Math.abs(c - cemeteryGate[1]) < 3) continue;
      v.box("stone", a + 0.9, LAND, c, 1.8, 0.2, 0.9, "near");
      v.box("white", a, LAND, c, 0.2, 1.2, 0.3, "near");
      v.box("white", a, LAND + 0.75, c, 0.2, 0.22, 0.9, "near");
    }

  // Ras Al Khor: mangroves with flamingos wading between them.
  const r = rng(62);
  mangroves.forEach(({ at: [a, c] }, i) => {
    const s = 3.6 + r() * 2, h = 1.4 + r() * 1.2;
    v.box("log", a, -1, c, 0.8, 3, 0.8, "mid");
    v.box("leaves", a, 1.6, c, s, h, 3.6 + r() * 2, "mid");
    v.box("leaves", a + (r() - 0.5) * 2, 1.6 + h, c + (r() - 0.5) * 2, s * 0.6, 0.6 + r(), s * 0.6, "mid");
    if (i % 2) return;
    for (let k = 0; k < 4; k++) {
      const p = a + 3.5 + r() * 2, q = c - 4 + k * 2.4;
      v.box("pink", p, 0, q, 0.12, 1.7, 0.12, "near");
      v.box("pink", p, 1.7, q, 1, 0.5, 0.5, "mid");
      v.box("pink", p + 0.45, 2.2, q, 0.16, 0.9, 0.16, "near");
      v.box("dark", p + 0.65, 3, q, 0.4, 0.16, 0.16, "near");
    }
  });

  // Shop names over the podium fronts, one to a side.
  const used = new Map<Building, number>(), towers = buildings.filter(tower);
  for (const { name, at } of shopfronts) {
    const far = (b: Building) => Math.hypot(b.x - at[0], b.z - at[1]);
    const b = towers.filter(b => (used.get(b) ?? 0) < 4).reduce((p, q) => (far(q) < far(p) ? q : p)), side = used.get(b) ?? 0;
    used.set(b, side + 1);
    const s = side % 2 ? -1 : 1, alongX = side < 2;
    sign(scene, name, 1.8, b.x + (alongX ? 0 : s * (b.w / 2 + 4.2)), LAND + 5, b.z + (alongX ? s * (b.d / 2 + 4.2) : 0), alongX ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2, alongX ? b.w : b.d);
  }
}
