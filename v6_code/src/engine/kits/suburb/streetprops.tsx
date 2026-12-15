// ENGINE kit suburb / STREET PROPS (spaces agent, 2026-11-29): everything that makes the street feel lived-in.
// Called once from suburb.tsx build() (`streetProps(bag, cars, ctx)`); all geometry goes into the same per-material Bag (merged, built once).
//   per house : hedges / flower beds, window curtains + blinds + sill plants + a sill cat, wreath, pumpkins, garden path lights, L-plan side wings,
//               roof antenna / weather vane, wheelie bins at the kerb, lawn items (fallen bike, scooter, wagon, flamingos, gnome, lawn chairs,
//               sandbox, kiddie pool, swing set), basketball hoop at garages
//   street    : parked cars on the far kerb, street trees on the far sidewalk, benches, bins, kids-at-play signs, manholes, storm drains,
//               sidewalk cracks, asphalt patches, drifting autumn leaves
// Rule of the kit: nothing is placed in the near lane (z 9.4..11.8) or on the near sidewalk inside the encounter zone (x -16..10).
import * as THREE from 'three';

type B = {add: (key: string, g: THREE.BufferGeometry, x: number, y: number, z: number, ry?: number, rx?: number, rz?: number) => void};
export type StreetCtx = {wbox: (w: number, h: number, d: number, bevel?: number) => THREE.BufferGeometry; hipRoof: (w: number, d: number, h: number, o: number) => THREE.BufferGeometry;
  houses: () => any[]; tree: (bag: any, x: number, z: number, s: number, leaf: string, r: () => number) => void; R: (s: number) => () => number;
  FRONT_N: number; FRONT_F: number; FENCE_N: number; FENCE_F: number; CROSS_X: number[]; lampsAll: number[]};

// ---------------------------------------------------------------- spaces agent: new materials (keys: tire, soil, woodL, dark, paint:#hex, curt:#hex, glowp)
export function spacesMat(key: string): THREE.Material | null {
  const [k, col] = key.split(':');
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({roughness: 0.7, metalness: 0, ...o});
  switch (k) {
    case 'paint': return std({color: col, roughness: 0.55});
    case 'curt': return std({color: col, emissive: col, emissiveIntensity: 0.3, roughness: 0.95});
    case 'tire': return std({color: '#1b1b1e', roughness: 0.85});
    case 'soil': return std({color: '#4a3424', roughness: 1});
    case 'woodL': return std({color: '#b98a55', roughness: 0.6});
    case 'dark': return std({color: '#17181c', roughness: 0.8});
    case 'glowp': return std({color: '#fff4d6', emissive: '#ffe0a0', emissiveIntensity: 2.4});
  }
  return null;
}

// ---------------------------------------------------------------- composite helper: pieces in a local frame, placed with one matrix
const ONE = new THREE.Vector3(1, 1, 1);
class Comp {
  M: THREE.Matrix4;
  constructor(public bag: B, x: number, y: number, z: number, yaw = 0, rx = 0, rz = 0) {
    this.M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, yaw, rz, 'YXZ')), ONE);
  }
  p(key: string, geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const L = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), ONE);
    const g = geo.clone(); g.applyMatrix4(this.M.clone().multiply(L)); this.bag.add(key, g, 0, 0, 0);
  }
  /** round rod from (x1,y1) to (x2,y2) in the local xy plane at depth z */
  rod(key: string, x1: number, y1: number, x2: number, y2: number, z: number, r: number) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    this.p(key, new THREE.CylinderGeometry(r, r, L, 5), (x1 + x2) / 2, (y1 + y2) / 2, z, 0, 0, Math.atan2(-dx, dy));
  }
}
const cyl = (rt: number, rb: number, h: number, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
const ico = (r: number, d = 1) => new THREE.IcosahedronGeometry(r, d);
const ball = (r: number) => new THREE.SphereGeometry(r, 12, 8);
const P = (c: string) => 'paint:' + c;
const CURT = ['#e9dcb8', '#b8484a', '#3f6fa6', '#f1efe8', '#d9a441', '#5f9f72', '#8a5fa8'];
const PAINT = ['#d0342c', '#2f63a8', '#e8b020', '#2e9a5a', '#e8872a', '#8a5fa8'];

// ---------------------------------------------------------------- props
function bike(bag: B, x: number, z: number, yaw: number, fallen: boolean, col: string) {
  const c = fallen ? new Comp(bag, x, 0.1, z, yaw, 1.3) : new Comp(bag, x, 0.0, z, yaw, 0, 0.22);
  const w = new THREE.TorusGeometry(0.32, 0.035, 6, 16);
  c.p('tire', w, -0.55, 0.35, 0); c.p('tire', w, 0.55, 0.35, 0);
  c.rod(P(col), -0.55, 0.35, -0.05, 0.32, 0, 0.03); c.rod(P(col), -0.05, 0.32, 0.35, 0.78, 0, 0.03); c.rod(P(col), -0.55, 0.35, -0.2, 0.8, 0, 0.03);
  c.rod(P(col), -0.2, 0.8, 0.35, 0.78, 0, 0.03); c.rod(P(col), 0.35, 0.78, 0.55, 0.35, 0, 0.03);
  c.p('dark', new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5), 0.37, 0.9, 0, Math.PI / 2); c.p('dark', new THREE.BoxGeometry(0.26, 0.06, 0.12), -0.22, 0.84, 0);
  c.p('metal', cyl(0.1, 0.1, 0.04, 8), 0.0, 0.32, 0.04, Math.PI / 2);
}
function scooter(bag: B, x: number, z: number, yaw: number, col: string) {
  const c = new Comp(bag, x, 0.0, z, yaw, 0, 0.18);
  c.p(P(col), new THREE.BoxGeometry(0.7, 0.05, 0.2), 0, 0.12, 0); c.p('tire', cyl(0.09, 0.09, 0.05, 10), -0.4, 0.09, 0, Math.PI / 2); c.p('tire', cyl(0.09, 0.09, 0.05, 10), 0.42, 0.09, 0, Math.PI / 2);
  c.rod('metal', 0.38, 0.12, 0.33, 0.95, 0, 0.022); c.p('dark', cyl(0.02, 0.02, 0.42, 5), 0.33, 0.95, 0, Math.PI / 2);
}
function flamingo(bag: B, x: number, z: number, yaw: number) {
  const c = new Comp(bag, x, 0.08, z, yaw), pk = P('#f47fa8');
  c.rod('metal', 0.0, 0.0, 0.0, 0.5, 0.04, 0.012); c.rod('metal', 0.0, 0.0, 0.03, 0.5, -0.04, 0.012);
  c.p(pk, ico(0.17).scale(1.35, 0.95, 0.95), 0, 0.64, 0); c.rod(pk, 0.14, 0.7, 0.24, 0.98, 0, 0.028); c.p(pk, ball(0.055), 0.27, 1.02, 0); c.p(P('#2a2a2e'), new THREE.BoxGeometry(0.12, 0.025, 0.03), 0.34, 1.0, 0);
  c.p(pk, new THREE.ConeGeometry(0.07, 0.22, 5), -0.22, 0.66, 0, 0, 0, Math.PI / 2 + 0.2);
}
function gnome(bag: B, x: number, z: number, yaw: number, hat: string, coat: string) {
  const c = new Comp(bag, x, 0.08, z, yaw);
  c.p(P(coat), cyl(0.07, 0.15, 0.32, 8), 0, 0.16, 0); c.p(P('#f0c8a0'), ball(0.08), 0, 0.37, 0.0); c.p('trim', new THREE.ConeGeometry(0.1, 0.2, 6), 0, 0.28, 0.08, Math.PI);
  c.p(P(hat), new THREE.ConeGeometry(0.1, 0.34, 8), 0, 0.6, 0); c.p(P('#f0c8a0'), ball(0.022), 0, 0.37, 0.09);
}
function lawnChairs(bag: B, x: number, z: number, yaw: number, col: string) {
  const c = new Comp(bag, x, 0.08, z, yaw);
  for (const sx of [-0.45, 0.45]) {
    c.p(P(col), new THREE.BoxGeometry(0.5, 0.05, 0.48), sx, 0.36, 0); c.p(P(col), new THREE.BoxGeometry(0.5, 0.62, 0.05), sx, 0.62, -0.28, -0.25);
    for (const lx of [-0.2, 0.2]) for (const lz of [-0.18, 0.18]) c.p(P(col), new THREE.BoxGeometry(0.05, 0.36, 0.05), sx + lx, 0.18, lz);
    for (const ax of [-0.27, 0.27]) c.p(P(col), new THREE.BoxGeometry(0.05, 0.05, 0.46), sx + ax, 0.5, 0.02);
  }
  c.p('trim', cyl(0.22, 0.22, 0.04, 12), 0, 0.42, 0.0); c.p('metal', cyl(0.03, 0.03, 0.4, 6), 0, 0.2, 0);
}
function wagon(bag: B, x: number, z: number, yaw: number) {
  const c = new Comp(bag, x, 0.08, z, yaw);
  c.p(P('#d0342c'), new THREE.BoxGeometry(0.9, 0.2, 0.5), 0, 0.26, 0); for (const sx of [-0.3, 0.3]) for (const sz of [-0.28, 0.28]) c.p('tire', cyl(0.12, 0.12, 0.06, 10), sx, 0.12, sz, Math.PI / 2);
  c.rod('metal', 0.45, 0.2, 0.95, 0.42, 0, 0.018);
}
function pumpkins(bag: B, x: number, z: number, y: number, n: number, r: () => number) {
  for (let i = 0; i < n; i++) { const s = 0.15 + r() * 0.1, px = x + (i - (n - 1) / 2) * 0.34 + (r() - 0.5) * 0.08, pz = z + (r() - 0.5) * 0.2;
    bag.add(P('#e8872a'), ico(s, 1).scale(1.15, 0.85, 1.15), px, y + s * 0.85, pz); bag.add('leafDark', cyl(0.025, 0.03, 0.08, 5), px, y + s * 1.6, pz); }
}
function sandbox(bag: B, x: number, z: number) {
  const c = new Comp(bag, x, 0.08, z);
  c.p('woodL', new THREE.BoxGeometry(1.3, 0.16, 0.08), 0, 0.08, -0.6); c.p('woodL', new THREE.BoxGeometry(1.3, 0.16, 0.08), 0, 0.08, 0.6);
  for (const sx of [-0.65, 0.65]) c.p('woodL', new THREE.BoxGeometry(0.08, 0.16, 1.28), sx, 0.08, 0); c.p(P('#e2c98a'), new THREE.BoxGeometry(1.2, 0.12, 1.12), 0, 0.07, 0);
  c.p(P('#e0453a'), cyl(0.09, 0.07, 0.12, 8), 0.3, 0.19, 0.2); c.p(P('#3a7bd5'), cyl(0.04, 0.04, 0.25, 5), -0.2, 0.2, -0.1, 0, 0, 0.4);
}
function pool(bag: B, x: number, z: number) { bag.add(P('#4fa3e0'), cyl(0.75, 0.75, 0.24, 16), x, 0.2, z); bag.add(P('#9fd6f5'), cyl(0.66, 0.66, 0.02, 16), x, 0.3, z); bag.add(P('#f2c230'), new THREE.TorusGeometry(0.2, 0.06, 6, 12), x + 0.2, 0.33, z + 0.1, 0, Math.PI / 2); }
function swingSet(bag: B, x: number, z: number, yaw: number, col: string) {
  const c = new Comp(bag, x, 0.08, z, yaw);
  for (const sx of [-1.25, 1.25]) { c.rod(P(col), sx, 2.0, sx - 0.2, 0, 0.35, 0.04); c.rod(P(col), sx, 2.0, sx - 0.2, 0, -0.35, 0.04); c.rod(P(col), sx, 2.0, sx + 0.2, 0, 0.35, 0.04); c.rod(P(col), sx, 2.0, sx + 0.2, 0, -0.35, 0.04); }
  c.p(P(col), cyl(0.045, 0.045, 2.6, 6), 0, 2.0, 0, 0, 0, Math.PI / 2);
  for (const sx of [-0.5, 0.5]) { c.rod('dark', sx - 0.2, 2.0, sx - 0.2, 0.55, 0, 0.012); c.rod('dark', sx + 0.2, 2.0, sx + 0.2, 0.55, 0, 0.012); c.p('woodL', new THREE.BoxGeometry(0.5, 0.05, 0.22), sx, 0.52, 0); }
}
function hoop(bag: B, x: number, z: number, s: number) {   // pole at (x,z), board faces the house (-s direction)
  bag.add('metal', cyl(0.06, 0.07, 3.1, 8), x, 1.55, z); bag.add('metal', new THREE.BoxGeometry(0.08, 0.08, 0.7), x, 3.0, z - s * 0.3);
  bag.add('trim', new THREE.BoxGeometry(1.2, 0.8, 0.05), x, 3.0, z - s * 0.65); bag.add('red', new THREE.BoxGeometry(0.4, 0.28, 0.02), x, 2.95, z - s * 0.68);
  bag.add(P('#e8872a'), new THREE.TorusGeometry(0.23, 0.02, 5, 14), x, 2.85, z - s * 0.9, 0, Math.PI / 2);
  bag.add(P('#e8872a'), new THREE.SphereGeometry(0.12, 10, 8), x + 0.5, 0.2, z - s * 1.8);
}
function wheelie(bag: B, x: number, z: number, col: string) {
  bag.add(P(col), new THREE.CylinderGeometry(0.3, 0.25, 0.9, 10), x, 0.57, z); bag.add(P(col), new THREE.CylinderGeometry(0.33, 0.33, 0.07, 10), x, 1.05, z);
  bag.add('dark', new THREE.BoxGeometry(0.22, 0.05, 0.05), x, 0.98, z - 0.3); bag.add('tire', cyl(0.07, 0.07, 0.06, 8), x - 0.2, 0.09, z + 0.2, 0, 0, Math.PI / 2);
  bag.add('tire', cyl(0.07, 0.07, 0.06, 8), x + 0.2, 0.09, z + 0.2, 0, 0, Math.PI / 2);
}
function bench(bag: B, x: number, z: number, s: number) {   // faces -s... s=+1 : back at +z side (faces -z)
  const c = new Comp(bag, x, 0.12, z, 0);
  c.p('woodL', new THREE.BoxGeometry(1.7, 0.08, 0.5), 0, 0.5, 0); c.p('woodL', new THREE.BoxGeometry(1.7, 0.45, 0.06), 0, 0.82, 0.25 * s, -0.12 * s);
  for (const sx of [-0.75, 0.75]) { c.p('metal', new THREE.BoxGeometry(0.08, 0.5, 0.5), sx, 0.25, 0); c.p('metal', new THREE.BoxGeometry(0.08, 0.5, 0.06), sx, 0.75, 0.26 * s); }
}
function kidsSign(bag: B, x: number, z: number) {   // yellow diamond "children at play": figure in black
  bag.add('metal', cyl(0.04, 0.045, 2.6, 8), x, 1.3, z);
  const c = new Comp(bag, x, 2.35, z, Math.PI / 2);
  c.p('paintY', new THREE.BoxGeometry(0.85, 0.85, 0.03), 0, 0, 0, 0, 0, Math.PI / 4); c.p('dark', new THREE.BoxGeometry(0.62, 0.62, 0.032), 0, 0, 0, 0, 0, Math.PI / 4);
  c.p('paintY', new THREE.BoxGeometry(0.54, 0.54, 0.034), 0, 0, 0, 0, 0, Math.PI / 4);
  c.p('dark', ball(0.06), 0.0, 0.14, 0.02); c.p('dark', new THREE.BoxGeometry(0.12, 0.2, 0.04), 0, -0.02, 0.02); c.p('dark', new THREE.BoxGeometry(0.05, 0.16, 0.04), -0.04, -0.2, 0.02); c.p('dark', new THREE.BoxGeometry(0.05, 0.16, 0.04), 0.04, -0.2, 0.02);
  c.p('dark', ball(0.05), 0.2, -0.1, 0.02);
}
function cat(bag: B, x: number, y: number, z: number, s: number) {   // a black cat silhouette sitting on a lit windowsill
  const c = new Comp(bag, x, y, z, s > 0 ? 0 : Math.PI);
  c.p('dark', ico(0.13).scale(1, 1.15, 0.9), 0, 0.15, 0); c.p('dark', ball(0.085), 0, 0.33, 0.02); c.p('dark', new THREE.ConeGeometry(0.035, 0.08, 4), -0.05, 0.42, 0.02); c.p('dark', new THREE.ConeGeometry(0.035, 0.08, 4), 0.05, 0.42, 0.02);
  c.rod('dark', 0.1, 0.05, 0.22, 0.25, 0, 0.025);
}

// ---------------------------------------------------------------- main
export const PARKED: {x: number; col: string}[] = [{x: -122, col: '#34495e'}, {x: -99, col: '#c0392b'}, {x: -55, col: '#2e86de'}, {x: -40, col: '#ecf0f1'}, {x: -12, col: '#f1c40f'}, {x: 16, col: '#27ae60'}, {x: 29, col: '#e67e22'},
  {x: 46, col: '#2e86de'}, {x: 88, col: '#c0392b'}, {x: 112, col: '#ecf0f1'}, {x: 139, col: '#34495e'}];
export const PARK_Z = 15.5;
export function streetTreeXs(CROSS_X: number[]) { const o: number[] = []; for (let x = -177.5; x < 190; x += 25) { if (Math.abs(x) < 10 || CROSS_X.some((X) => Math.abs(x - X) < 10)) continue; o.push(x); } return o; }

export function streetProps(bag: B, cars: {p: [number, number, number]; ry: number; col: string}[], X: StreetCtx) {
  const {wbox, hipRoof, houses, FRONT_N, FRONT_F, FENCE_N, FENCE_F, CROSS_X, lampsAll} = X;
  const all = houses();
  const nearLamp = (x: number, m = 0.8) => lampsAll.some((l) => Math.abs(l - x) < m);
  const inZone = (x: number, s: number) => s > 0 && x > -16 && x < 10;      // the near sidewalk where the kids run / the encounter happens
  for (const H of all) {
    const s: 1 | -1 = H.side, fz = s > 0 ? FRONT_N : FRONT_F, front = fz + s * 0.06, door = H.garage ? -H.w * 0.12 : 0, gx = H.w * 0.25, gate = H.x + door;
    const fzz = s > 0 ? FENCE_N : FENCE_F, cz = fz - s * H.d / 2, h = H.floors === 2 ? 5.6 : 3.3, d = X.R(9100 + H.idx * 29); d();
    const Z = (u: number) => front + s * u, wxs: number[] = H.garage ? [-H.w * 0.36] : [-H.w * 0.3, H.w * 0.3];
    // --- hedge row behind the fence with gaps, or a flower border
    if (d() > 0.4) { const hz = Z(4.55), hh = 0.62 + d() * 0.2;
      for (let x = H.x - 6.0; x < H.x + 6.0; ) { const len = 0.9 + d() * 1.3;
        const cx = x + len / 2, skip = Math.abs(cx - gate) < 1.1 + len / 2 || (H.garage && Math.abs(cx - H.x - gx) < 1.9 + len / 2) || d() < 0.12;
        if (!skip) bag.add(d() > 0.3 ? 'leaf' : 'leafDark', wbox(len, hh, 0.5, 0.18), cx, hh / 2 + 0.06, hz);
        x += len + 0.05; }
    } else { const hz = Z(4.55);
      for (let x = H.x - 5.8; x < H.x + 5.8; x += 1.6) { if (Math.abs(x - gate) < 1.3 || (H.garage && Math.abs(x - H.x - gx) < 2.2)) continue;
        bag.add('soil', wbox(1.4, 0.14, 0.45), x, 0.1, hz);
        for (let k = 0; k < 5; k++) bag.add(['flowerR', 'flowerY', 'flowerP'][Math.floor(d() * 3)], ico(0.09, 0), x - 0.55 + k * 0.27, 0.26 + d() * 0.1, hz + (d() - 0.5) * 0.2); }
    }
    // --- flower beds under windows that have no window box
    if (!H.flowers) for (const wx of wxs) { bag.add('soil', wbox(1.7, 0.12, 0.45), H.x + wx, 0.1, Z(0.45));
      for (let k = 0; k < 6; k++) bag.add(['flowerR', 'flowerY', 'flowerP'][Math.floor(d() * 3)], ico(0.1, 0), H.x + wx - 0.65 + k * 0.26, 0.25 + d() * 0.1, Z(0.45) + (d() - 0.5) * 0.15); }
    // --- windows: curtains / blinds / plants / cat
    const wins: [number, number, number, number][] = wxs.map((wx) => [wx, 1.75, 1.3, 1.5]);
    if (H.floors === 2) for (const wx of [-H.w * 0.3, 0, H.w * 0.3]) wins.push([wx, 4.25, 1.2, 1.3]);
    let catDone = false;
    for (const [wx, wy, ww, wh] of wins) {
      const v = d(), zc = Z(0.095), cc = CURT[Math.floor(d() * CURT.length)];
      if (v < 0.5) { for (const sx of [-1, 1]) bag.add('curt:' + cc, wbox(ww * 0.3, wh * 0.94, 0.035), H.x + wx + sx * (ww / 2 - ww * 0.15), wy, zc); bag.add('curt:' + cc, wbox(ww + 0.06, 0.12, 0.05), H.x + wx, wy + wh / 2 - 0.05, zc + s * 0.01); }
      else if (v < 0.72) bag.add('curt:#efe6cf', wbox(ww - 0.06, wh * 0.46, 0.03), H.x + wx, wy + wh * 0.25, zc);
      else if (v < 0.86 && wy < 3 && !H.flowers) { const sy = wy - wh / 2 - 0.1;
        bag.add('pot', cyl(0.09, 0.07, 0.16, 8), H.x + wx - 0.3, sy + 0.08, Z(0.14)); bag.add('leafDark', ico(0.13, 1), H.x + wx - 0.3, sy + 0.27, Z(0.14));
        bag.add('pot', cyl(0.07, 0.06, 0.12, 8), H.x + wx + 0.1, sy + 0.06, Z(0.14)); bag.add('leaf', ico(0.1, 0), H.x + wx + 0.1, sy + 0.2, Z(0.14)); }
      if (!catDone && wy < 3 && !H.flowers && d() > 0.8) { catDone = true; cat(bag, H.x + wx + 0.35, wy - wh / 2 - 0.1, Z(0.14), s); }
    }
    // --- door wreath
    if (d() > 0.4) { const wr = bag; wr.add('leafDark', new THREE.TorusGeometry(0.2, 0.055, 6, 14), H.x + door, 1.85, front + s * 0.13, s > 0 ? 0 : Math.PI); wr.add('red', wbox(0.14, 0.12, 0.05), H.x + door, 1.65, front + s * 0.17); }
    // --- porch pumpkins / garden path lights
    if (d() > 0.5) pumpkins(bag, H.x + door + (d() > 0.5 ? 1 : -1) * 0.3, Z(1.1), 0.3, 2 + Math.floor(d() * 2), d);
    if (d() > 0.4) for (let u = 2.2; u < 4.9; u += 1.3) for (const sx of [-0.85, 0.85]) { bag.add('metal', cyl(0.02, 0.02, 0.32, 5), gate + sx, 0.24, Z(u)); bag.add('lamp', ball(0.065), gate + sx, 0.43, Z(u)); }
    // --- L-plan side wing (only where there is room)
    if (H.wing !== 0) { const side = H.wing as number, ww = 2.6, dw = H.d * 0.6;
      const gapOK = !all.some((O) => O !== H && O.side === H.side && (side > 0 ? (O.x - O.w / 2 - (H.x + H.w / 2) < ww + 1.3 && O.x > H.x) : ((H.x - H.w / 2) - (O.x + O.w / 2) < ww + 1.3 && O.x < H.x)));
      if (gapOK) { const wxc = H.x + side * (H.w / 2 + ww / 2), [kind, col] = H.wall.split(':');
        bag.add(H.wall, wbox(ww, 2.7, dw), wxc, 1.4, fz - s * dw / 2); bag.add('trim', wbox(ww + 0.3, 0.16, dw + 0.3), wxc, 2.75, fz - s * dw / 2);
        bag.add('roof:' + H.roof, hipRoof(ww, dw, 0.9, 0.3), wxc, 2.83, fz - s * dw / 2); void kind; void col;
        bag.add('trim', wbox(1.45, 1.4, 0.1), wxc, 1.5, front + s * 0.0); bag.add('glass', wbox(1.2, 1.15, 0.06), wxc, 1.5, front + s * 0.03);
        bag.add('trim', wbox(0.06, 1.15, 0.08), wxc, 1.5, front + s * 0.05); bag.add('trim', wbox(1.2, 0.06, 0.08), wxc, 1.5, front + s * 0.05);
        bag.add('stone', wbox(ww + 0.12, 0.4, dw + 0.12), wxc, 0.22, fz - s * dw / 2); }
    }
    // --- roof extras (gable ridge): TV antenna / weather vane
    if (H.roofKind === 'gable') { const ry0 = h + 0.16 + 2.6, ax = H.x - H.w * 0.3, dr = d();
      if (dr > 0.8) { bag.add('metal', cyl(0.025, 0.025, 1.5, 5), ax, ry0 + 0.75, cz); for (let k = 0; k < 3; k++) bag.add('metal', wbox(0.03, 0.03, 0.9 - k * 0.2), ax, ry0 + 0.6 + k * 0.3, cz); }
      else if (dr > 0.62) { bag.add('metal', cyl(0.02, 0.02, 0.9, 5), ax, ry0 + 0.45, cz); bag.add('metal', wbox(0.6, 0.05, 0.03), ax, ry0 + 0.8, cz); bag.add('metal', new THREE.ConeGeometry(0.07, 0.2, 4), ax + 0.3, ry0 + 0.8, cz, 0, 0, -Math.PI / 2); }
    }
    // --- kerb: wheelie bins
    const binX = H.x + (d() > 0.5 ? 1 : -1) * (H.w * 0.5 + 0.9), binZ = s > 0 ? 7.7 : 17.3;
    if (d() > 0.55 && !nearLamp(binX, 1.0) && !inZone(binX, s) && !CROSS_X.some((q) => Math.abs(binX - q) < 8)) { wheelie(bag, binX, binZ, '#2f7d4a'); wheelie(bag, binX + 0.75, binZ, '#2f5fa8'); }
    // --- lawn slots (free sides of the yard)
    const slots: number[] = H.garage ? [-H.w * 0.42] : [-H.w * 0.42, H.w * 0.42];
    for (const sl of slots) { const x = H.x + sl, u = 2.7 + d() * 0.7, z = Z(u), pick = d(), yaw = (d() - 0.5) * 1.4 + (s > 0 ? 0 : Math.PI);
      if (pick < 0.16) bike(bag, x, z, yaw, d() > 0.45, PAINT[Math.floor(d() * PAINT.length)]);
      else if (pick < 0.26) scooter(bag, x, z, yaw, PAINT[Math.floor(d() * PAINT.length)]);
      else if (pick < 0.4) { flamingo(bag, x - 0.2, z, yaw); flamingo(bag, x + 0.25, z + 0.15, yaw + 0.5); }
      else if (pick < 0.5) gnome(bag, x, z, yaw, '#d0342c', '#2f63a8');
      else if (pick < 0.6) lawnChairs(bag, x, z, yaw, ['#f4f1ea', '#e8b020', '#5aa0d8'][Math.floor(d() * 3)]);
      else if (pick < 0.66) wagon(bag, x, z, yaw);
      else if (pick < 0.72) sandbox(bag, x, z);
      else if (pick < 0.77) pool(bag, x, z);
      else if (pick < 0.83) swingSet(bag, x, z, s > 0 ? 0 : Math.PI, PAINT[Math.floor(d() * PAINT.length)]);
      else if (pick < 0.92) { gnome(bag, x, z, yaw, '#2e9a5a', '#e8b020'); gnome(bag, x + 0.35, z + 0.1, yaw + 0.4, '#d0342c', '#8a5fa8'); }
    }
    if (H.garage) hoop(bag, H.x + gx + 2.05, fzz - s * 0.4, s);
  }
  // ---------------------------------------------------------------- street level
  for (const p of PARKED) cars.push({p: [p.x, 0, PARK_Z], ry: 0, col: p.col});
  const rs = X.R(31337);
  for (const x of streetTreeXs(CROSS_X)) { X.tree(bag, x, 17.55, 0.85 + rs() * 0.25, rs() > 0.85 ? 'leafAutumn' : (rs() > 0.5 ? 'leaf' : 'leafDark'), rs);
    bag.add('stone', wbox(0.9, 0.08, 0.9), x, 0.16, 17.55); }
  for (const bx of [-44, 27, 61, -89, 101]) { if (CROSS_X.some((q) => Math.abs(bx - q) < 9)) continue; bench(bag, bx, 19.75, 1); wheelie(bag, bx + 1.5, 19.9, '#3b4048'); }
  for (const x of [-27, 41, -96, 77]) kidsSign(bag, x, 17.15);
  for (const [x, z] of [[-18, 11.4], [22, 13.4], [-62, 14.0], [44, 10.9], [-100, 13.2], [96, 12.6]]) { bag.add('metal', cyl(0.46, 0.46, 0.03, 16), x, 0.015, z); bag.add('dark', cyl(0.36, 0.36, 0.034, 10), x, 0.016, z); }
  for (const [x, z] of [[-30, 8.55], [24, 8.55], [55, 8.55], [-50, 16.45], [10, 16.45], [-84, 8.55]]) { bag.add('metal', wbox(0.9, 0.025, 0.34), x, 0.012, z); for (let k = 0; k < 5; k++) bag.add('dark', wbox(0.04, 0.03, 0.3), x - 0.34 + k * 0.17, 0.013, z); }
  const rc = X.R(555);
  for (let i = 0; i < 70; i++) { const side = rc() > 0.5, x = -150 + rc() * 300; if (CROSS_X.some((q) => Math.abs(x - q) < 7)) continue;
    const z = side ? 4.6 + rc() * 3.4 : 17.0 + rc() * 3.5, a = rc() * 6.28, L = 0.5 + rc() * 0.8;      // sidewalk cracks: short zig-zag of dark thin boxes
    let px = x, pz = z; for (let k = 0; k < 4; k++) { const na = a + (rc() - 0.5) * 1.2, sx = Math.cos(na) * L / 3, sz = Math.sin(na) * L / 3; bag.add('dark', wbox(L / 3 + 0.02, 0.006, 0.018), px + sx / 2, 0.123, pz + sz / 2, -na); px += sx; pz += sz; } }
  for (let i = 0; i < 9; i++) { const x = -120 + rc() * 240; if (CROSS_X.some((q) => Math.abs(x - q) < 8)) continue; bag.add(P('#393c41'), wbox(1.2 + rc() * 1.4, 0.006, 0.5 + rc() * 0.6), x, 0.004, rc() > 0.5 ? 14.2 + rc() * 1.5 : 8.9 + rc() * 0.4); }
  const lv = ['leafAutumn', P('#d9a030'), P('#a8432a'), P('#c8662a')];
  for (let i = 0; i < 90; i++) { const x = -140 + rc() * 280, side = rc(), cz = side < 0.35 ? 4.5 + rc() * 3.6 : side < 0.7 ? 17.0 + rc() * 3.6 : (rc() > 0.5 ? 8.4 + rc() * 0.5 : 16.0 + rc() * 0.5);
    const onWalk = side < 0.7;
    for (let k = 0; k < 5; k++) bag.add(lv[Math.floor(rc() * lv.length)], wbox(0.13, 0.008, 0.09), x + (rc() - 0.5) * 1.2, onWalk ? 0.126 : 0.006, cz + (rc() - 0.5) * 0.6, rc() * 6.28); }
}
/** solids for the camera gates: parked cars + street-tree trunks (same layout as streetProps) */
export function streetSolids(CROSS_X: number[]): [number, number, number, number, number, number, string][] {
  const o: [number, number, number, number, number, number, string][] = [];
  for (const p of PARKED) o.push([p.x - 2.1, p.x + 2.1, 0, 1.9, PARK_Z - 0.95, PARK_Z + 0.95, 'parked car']);
  for (const x of streetTreeXs(CROSS_X)) o.push([x - 0.25, x + 0.25, 0, 2.4, 17.3, 17.8, 'street tree']);
  return o;
}
