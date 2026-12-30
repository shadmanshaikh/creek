// Models of the things on sale. All face +x with their lowest point at y = 0.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { items, type ItemId } from "./items";
import { CABIN, carGeometry } from "./life";
import { box, flatColors } from "./person";

const dark = 0x1c1d21, metal = 0xa5abb0, white = 0xf2f2ee;

export const models: Record<ItemId, () => THREE.BufferGeometry> = {
  scooter: () => mergeGeometries([
    box(0.75, 0.28, 0, 0.56, 0.56, 0.16, dark), box(-0.65, 0.28, 0, 0.56, 0.56, 0.16, dark),
    box(0.05, 0.36, 0, 0.9, 0.12, 0.4, 0x1f9e94), box(-0.6, 0.66, 0, 0.8, 0.4, 0.42, 0x1f9e94), box(-0.55, 0.91, 0, 0.8, 0.12, 0.4, dark),
    box(0.55, 0.78, 0, 0.14, 0.8, 0.44, 0x1f9e94), box(0.55, 1.22, 0, 0.12, 0.1, 0.8, dark), box(0.64, 1.05, 0, 0.08, 0.18, 0.22, 0xfff0c0),
  ]),
  jet: () => mergeGeometries([
    box(0, 0.95, 0, 0.22, 0.7, 0.36, dark),
    ...[-0.32, 0.32].flatMap(z => [box(0, 0.95, z, 0.32, 0.9, 0.3, 0xd8482f), box(0, 1.46, z, 0.2, 0.14, 0.2, metal), box(0, 0.42, z, 0.24, 0.18, 0.22, metal), box(0, 0.17, z, 0.16, 0.34, 0.16, 0xffb347)]),
  ]),
  car: () => {
    const { body, cabin, lights } = carGeometry(0xb5281f);
    return mergeGeometries([body, cabin.translate(CABIN.x, CABIN.y, 0), lights]);
  },
  boat: () => mergeGeometries([
    box(-0.5, 0.45, 0, 3.4, 0.9, 1.9, white), box(1.6, 0.5, 0, 0.9, 0.8, 1.4, white), box(2.25, 0.58, 0, 0.5, 0.64, 0.7, white),
    box(-0.5, 0.62, 0, 3.44, 0.16, 1.94, 0x1d3557), box(-0.9, 0.93, 0, 2.4, 0.08, 1.5, 0xa87c4f), box(0.5, 1.2, 0, 0.12, 0.6, 1.6, 0x7fa9b8),
    box(-0.5, 1.1, 0, 0.6, 0.4, 1.2, dark), box(-2.35, 0.75, 0, 0.4, 1, 0.45, dark),
  ]),
};

/** A picture of each item, in shop order, as data URLs. Resizes the renderer, so call it before the game sets its own size. */
export function pictures(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 100), sun = new THREE.DirectionalLight(0xffd9b0, 3.5);
  scene.background = new THREE.Color(0x46558c);
  sun.position.set(3, 5, 4);
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x8a7a90, 2.5));
  renderer.setSize(400, 300, false);
  return items.map(({ id }) => {
    const o = new THREE.Mesh(models[id](), flatColors);
    o.geometry.computeBoundingSphere();
    const { center, radius } = o.geometry.boundingSphere!;
    camera.position.set(0.75, 0.42, 0.8).setLength(radius * 4.2).add(center);
    camera.lookAt(center);
    scene.add(o);
    renderer.render(scene, camera);
    scene.remove(o);
    o.geometry.dispose();
    return renderer.domElement.toDataURL();
  });
}
