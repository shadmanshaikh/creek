import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Box part in one flat colour, in a form that merges with other parts. */
export const box = (x: number, y: number, z: number, w: number, h: number, d: number, color = 0xffffff) => {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z), c = new THREE.Color(color).toArray();
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute("position").count * 3 }, (_, i) => c[i % 3]), 3));
  return g;
};
export const flatColors = new THREE.MeshLambertMaterial({ vertexColors: true });

/** Height of the hips above the feet. */
export const HIP = 0.82;

/** One blocky person facing +x with feet at y = 0. `pose` sets the limbs: stride from -1 to 1, sit and reach (arms forward) from 0 to 1. */
export function createPerson(shirt: number, trousers: number, skin: number, hair = 0x2a1a12) {
  const group = new THREE.Group(), part = (g: THREE.BufferGeometry) => {
    const o = new THREE.Mesh(g, flatColors);
    o.receiveShadow = true;
    group.add(o);
    return o;
  };
  part(mergeGeometries([
    box(0, 1.15, 0, 0.28, 0.66, 0.5, shirt), box(0, 1.72, 0, 0.46, 0.46, 0.46, skin),
    box(-0.02, 1.9, 0, 0.5, 0.14, 0.5, hair), box(-0.2, 1.76, 0, 0.12, 0.34, 0.5, hair),
    box(0.232, 1.72, -0.11, 0.01, 0.07, 0.09, 0x222222), box(0.232, 1.72, 0.11, 0.01, 0.07, 0.09, 0x222222),
  ]));
  const limb = (y: number, z: number, g: THREE.BufferGeometry) => {
    const o = part(g);
    o.position.set(0, y, z);
    return o;
  };
  const leg = () => mergeGeometries([box(0, -0.32, 0, 0.23, 0.68, 0.23, trousers), box(0.03, -0.74, 0, 0.3, 0.16, 0.24, 0x2a2a2e)]);
  const arm = () => mergeGeometries([box(0, -0.18, 0, 0.21, 0.42, 0.21, shirt), box(0, -0.52, 0, 0.2, 0.28, 0.2, skin)]);
  const legs = [-1, 1].map(s => limb(HIP, s * 0.125, leg())), arms = [-1, 1].map(s => limb(1.44, s * 0.36, arm()));
  return {
    group,
    pose(stride: number, sit = 0, reach = 0) {
      legs.forEach((o, i) => (o.rotation.z = (i ? 1 : -1) * stride * 0.8 * (1 - sit) + (sit * Math.PI) / 2));
      arms.forEach((o, i) => (o.rotation.z = (i ? -1 : 1) * stride * 0.7 * (1 - sit) + sit * 0.5 + reach));
    },
  };
}
