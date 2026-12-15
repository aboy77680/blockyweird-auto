// ENGINE kit suburb (2026-11-29): a Roblox-story-shorts neighbourhood street — chunky brick / siding houses with white trim,
// hip + gable roofs, picket fences, lawns, round trees, bushes, street lamps, mailboxes, a Roblox-style car, sky dome with clouds.
// Same street layout as the downtown kit so stories can swap kits: road z 8.3..16.7, sidewalks z 4.25..8.3 and 16.7..20.75,
// near yards z < 4.25 (houses face +z), far yards z > 20.75 (houses face -z). All static geometry merged per material, built once.
import {Shops} from './shops';
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three-stdlib';
import {pbr, clonePBR, breakup, envTex, type PBR, type Layers} from './matlib';
import * as S from './surfaces';
import {streetProps, streetSolids, spacesMat} from './streetprops';   // spaces agent: lived-in street props

const R = (s: number) => () => ((s = (s * 16807 + 11) % 2147483647) / 2147483647);
const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tex = (c: HTMLCanvasElement, rx = 1, ry = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t; };
const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };

// ---------------------------------------------------------------- textures (1 texture unit = 1 m unless noted)
function skyTex() {
  const [c, g] = cv(1024, 512), r = R(21);
  const grd = g.createLinearGradient(0, 0, 0, 512); grd.addColorStop(0, '#5f9ee3'); grd.addColorStop(0.5, '#93c0ec'); grd.addColorStop(1, '#e6f0f8');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
  for (let k = 0; k < 9; k++) { const x = r() * 1024, y = 110 + r() * 150, w = 70 + r() * 120;
    for (let j = 0; j < 7; j++) { g.fillStyle = `rgba(255,255,255,${0.55 + r() * 0.35})`; g.beginPath(); g.ellipse(x + (r() - 0.5) * w * 1.4, y + (r() - 0.5) * w * 0.25, w * (0.3 + r() * 0.3), w * (0.18 + r() * 0.12), 0, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
}

function nightSkyTex() {   // 2026-11-29 night: deep blue gradient, stars, a big soft moon
  const [c, g] = cv(1024, 512), r = R(77);
  const grd = g.createLinearGradient(0, 0, 0, 512); grd.addColorStop(0, '#050a1c'); grd.addColorStop(0.45, '#0f1d42'); grd.addColorStop(0.8, '#24365f'); grd.addColorStop(1, '#3a4a70');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 520; i++) { const y = r() * 300; g.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.7 * (1 - y / 320)})`; const s = r() < 0.08 ? 2.2 : 1.1; g.fillRect(r() * 1024, y, s, s); }
  const mx = 610, my = 150, glow = g.createRadialGradient(mx, my, 10, mx, my, 120); glow.addColorStop(0, 'rgba(220,232,255,0.55)'); glow.addColorStop(1, 'rgba(220,232,255,0)');
  g.fillStyle = glow; g.fillRect(mx - 130, my - 130, 260, 260); g.fillStyle = '#f2f4ff'; g.beginPath(); g.arc(mx, my, 26, 0, 7); g.fill();
  g.fillStyle = 'rgba(190,200,225,0.5)'; for (const [dx, dy, rr] of [[-8, -6, 6], [9, 7, 5], [4, -11, 3]]) { g.beginPath(); g.arc(mx + dx, my + dy, rr, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

/** day sky v2: vertex-colour gradient dome (the old textured dome showed a pale vertical band) */
function daySky() {
  const g = new THREE.SphereGeometry(420, 48, 24), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const top = new THREE.Color('#4f93e0'), mid = new THREE.Color('#8fbdec'), hor = new THREE.Color('#e3eef8'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = (p.getY(i) + 40) / 420;   // ~ sin(elevation) seen from the street
    if (y > 0.25) c.copy(mid).lerp(top, Math.min(1, (y - 0.25) / 0.6)); else c.copy(hor).lerp(mid, Math.max(0, y / 0.25));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: true}));
}
/** soft cartoon clouds: billboards on a ring far away */
function clouds() {
  const [cvs, g] = cv(512, 256), r = R(33);
  for (let j = 0; j < 9; j++) { const x = 90 + r() * 330, y = 120 + (r() - 0.5) * 50, w = 60 + r() * 70;
    const grd = g.createRadialGradient(x, y, 0, x, y, w); grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.ellipse(x, y, w, w * 0.55, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cvs); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({map: t, transparent: true, depthWrite: false, fog: false, toneMapped: true});
  const out: THREE.Mesh[] = [];
  for (let k = 0; k < 14; k++) { const a = r() * Math.PI * 2, d = 330 + r() * 50, s = 70 + r() * 60;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.5), m); q.position.set(Math.cos(a) * d, 70 + r() * 60, 12.5 + Math.sin(a) * d); q.lookAt(0, q.position.y * 0.6, 12.5); q.renderOrder = -1; out.push(q); }
  return out;
}

// ---------------------------------------------------------------- builder: collect geometries per material, merge
class Bag {
  parts = new Map<string, THREE.BufferGeometry[]>();
  add(key: string, g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    const gg = (g.index ? g.toNonIndexed() : g.clone()); gg.applyMatrix4(m);
    for (const a of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(a)) gg.deleteAttribute(a);
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2));
    (this.parts.get(key) ?? this.parts.set(key, []).get(key)!).push(gg);
  }
}
/** box with world-scaled UVs (1 uv unit = 1 m) so tiling textures keep their size */
function wbox(w: number, h: number, d: number, bevel = 0) {
  const g = bevel > 0 ? new RoundedBoxGeometry(w, h, d, 2, bevel) : new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const [u, v] = ax > 0.5 ? [p.getZ(i), p.getY(i)] : ay > 0.5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u + w / 2; uv[i * 2 + 1] = v + h / 2; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
/** gable roof prism along x: width w (x), depth d (z), height h, overhang o; UVs scaled in metres along the slope */
function gableRoof(w: number, d: number, h: number, o: number) {
  const hw = w / 2 + o, hd = d / 2 + o, s = Math.hypot(hd, h);
  const v = (x: number, y: number, z: number) => [x, y, z];
  const quads = [[v(-hw, 0, hd), v(hw, 0, hd), v(hw, h, 0), v(-hw, h, 0)], [v(hw, 0, -hd), v(-hw, 0, -hd), v(-hw, h, 0), v(hw, h, 0)]];
  const pos: number[] = [], uvs: number[] = [];
  for (const q of quads) { for (const idx of [0, 1, 2, 0, 2, 3]) { pos.push(...q[idx]); } uvs.push(0, 0, 2 * hw, 0, 2 * hw, s, 0, 0, 2 * hw, s, 0, s); }
  for (const sx of [-1, 1]) { const x = sx * (w / 2); const tri = sx < 0 ? [v(x, 0, hd - o), v(x, h * (1 - o / hd), 0), v(x, 0, -hd + o)] : [v(x, 0, -hd + o), v(x, h * (1 - o / hd), 0), v(x, 0, hd - o)];
    for (const t of tri) pos.push(...t); uvs.push(0, 0, 0.5, 1, 1, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals(); return g;
}
/** hip roof (4 slopes) */
function hipRoof(w: number, d: number, h: number, o: number) {
  const hw = w / 2 + o, hd = d / 2 + o, ridge = Math.max(0.01, hw - hd);
  const A = [-hw, 0, hd], B = [hw, 0, hd], C = [hw, 0, -hd], D = [-hw, 0, -hd], E = [-ridge, h, 0], F = [ridge, h, 0];
  const faces = [[A, B, F, E], [C, D, E, F]], tris = [[B, C, F], [D, A, E]];
  const pos: number[] = [], uvs: number[] = []; const s = Math.hypot(hd, h);
  for (const q of faces) { for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...q[i]); uvs.push(0, 0, 2 * hw, 0, hw + ridge, s, 0, 0, hw + ridge, s, hw - ridge, s); }
  for (const t of tris) { for (const p of t) pos.push(...p); uvs.push(0, 0, 2 * hd, 0, hd, s); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------- layout
type House = {x: number; side: 1 | -1; w: number; d: number; floors: 1 | 2; wall: string; roofKind: 'hip' | 'gable'; roof: string; door: string; garage: boolean; chimney: boolean;
  idx: number; rail: boolean; flowers: boolean; bay: boolean; dormer: boolean; wing: number; ac: boolean; car: string | null; num: number};
const WALLS = ['brick:#b8553f', 'siding:#f0e6cf', 'brick:#a9483a', 'siding:#9cc6e0', 'siding:#f2d27a', 'brick:#c0704f', 'siding:#bfe0b8', 'siding:#f3b7a6'];
const ROOFS = ['#2f8c86', '#4a4f5c', '#8e3a2e', '#3c6d9e', '#5a4a40'];
const DOORS = ['#b8382a', '#2f63a8', '#2e7d52', '#e0a42e', '#3c4a5c'];
const CARS = ['#c0392b', '#2e86de', '#f1c40f', '#ecf0f1', '#27ae60', '#34495e', '#e67e22'];
/** cross streets (2026-11-29 v2): the main street crosses two side streets so it never just ends */
export const CROSS_X = [-68, 68];
let _houses: House[] | null = null;
function houses(): House[] {
  if (_houses) return _houses;
  const r = R(42), out: House[] = [];
  const mk = (x: number, side: 1 | -1, rr: () => number) => ({x, side, w: 8 + rr() * 2.5, d: 7 + rr() * 1.5, floors: (rr() > 0.45 ? 2 : 1) as 1 | 2,
      wall: WALLS[Math.floor(rr() * WALLS.length)], roofKind: (rr() > 0.5 ? 'hip' : 'gable') as 'hip' | 'gable', roof: ROOFS[Math.floor(rr() * ROOFS.length)],
      door: DOORS[Math.floor(rr() * DOORS.length)], garage: rr() > 0.6, chimney: rr() > 0.5});
  for (const side of [1, -1] as const) for (let i = -4; i <= 4; i++) {        // the original 18 (unchanged positions / looks)
    const w = 8 + r() * 2.5;
    out.push({x: i * 12.5 + (side < 0 ? 6 : 0) + (r() - 0.5) * 1.5, side, w, d: 7 + r() * 1.5, floors: r() > 0.45 ? 2 : 1,
      wall: WALLS[Math.floor(r() * WALLS.length)], roofKind: r() > 0.5 ? 'hip' : 'gable', roof: ROOFS[Math.floor(r() * ROOFS.length)],
      door: DOORS[Math.floor(r() * DOORS.length)], garage: r() > 0.6, chimney: r() > 0.5} as House);
  }
  const r2 = R(4242);
  for (const side of [1, -1] as const) for (const sg of [-1, 1]) for (let k = 0; k < 9; k++) {   // the street beyond the cross streets
    const x = sg * (81 + (side < 0 ? 6 : 0) + k * 12.5 + (r2() - 0.5) * 1.5);
    out.push(mk(x, side, r2) as House);
  }
  out.forEach((H, i) => { const d = R(1000 + i * 17); d(); H.idx = i; H.rail = d() > 0.45; H.flowers = d() > 0.4; H.bay = !H.garage && d() > 0.6; H.dormer = H.floors === 1 && d() > 0.35;
    H.wing = d() > 0.65 ? (d() > 0.5 ? 1 : -1) : 0; H.ac = d() > 0.5; H.car = H.garage && d() > 0.3 ? CARS[Math.floor(d() * CARS.length)] : null; H.num = 100 + i * 4 + Math.floor(d() * 3); });
  return (_houses = out);
}
const FRONT_N = -1.2, FRONT_F = 26.2;
/** lot of a house (for shops): x, width, depth, side, front z */
export const houseLot = (idx: number) => { const H = houses()[idx]; return {x: H.x, w: H.w, d: H.d, side: H.side, front: H.side > 0 ? FRONT_N : FRONT_F}; };
type SBox = [number, number, number, number, number, number, string];
/** solids for the gates (camera-inside / occlusion): houses (+roof), street lamps. Same layout as build(). */
export function suburbSolids(): SBox[] {
  const o: SBox[] = [];
  for (const H of houses()) { const s = H.side, fz = s > 0 ? FRONT_N : FRONT_F, z0 = s > 0 ? fz - H.d : fz, z1 = s > 0 ? fz : fz + H.d, h = (H.floors === 2 ? 5.6 : 3.3) + 2.2;
    o.push([H.x - H.w / 2, H.x + H.w / 2, 0, h, z0, z1, 'house ' + H.x.toFixed(0) + (s > 0 ? 'N' : 'F')]); }
  for (const x of SUBURB.lampsAll) for (const z of [8.0, 17.0]) o.push([x - 0.14, x + 0.14, 0, 4.0, z - 0.14, z + 0.14, 'lamp']);
  o.push(...streetSolids(CROSS_X));   // spaces agent: parked cars + street trees
  return o;
}   // house front planes (near side faces +z, far side faces -z)
const FENCE_N = 3.95, FENCE_F = 21.05;
export const SUBURB = {road: [8.3, 16.7] as [number, number], walkN: [4.25, 8.3] as [number, number], lampsX: [-34, -20, -9, 9, 20, 34],
  lampsAll: [-176, -158, -140, -122, -104, -86, -56, -34, -20, -9, 9, 20, 34, 56, 86, 104, 122, 140, 158, 176]};

type ParkedCar = {p: [number, number, number]; ry: number; col: string};
/** shops (2026-11-30, opt-in): far-side house lots replaced by shop fronts (engine/kits/suburb/shops.tsx). idx = houses() index */
export const SHOP_LOTS = [12, 13];
function build(skip: number[] = []) {
  const live = () => houses().filter((H) => !skip.includes(H.idx));
  const bag = new Bag(), r = R(7), cars: ParkedCar[] = [];
  // ground (v2: the street runs 400 m, two cross streets, grass to the horizon)
  bag.add('asphalt', wbox(400, 0.04, 8.4), 0, -0.02, 12.5);
  bag.add('grass', wbox(400, 0.1, 120), 0, 0.03, FENCE_N - 60); bag.add('grass', wbox(400, 0.1, 120), 0, 0.03, FENCE_F + 60);
  const segs: [number, number][] = [[-200, CROSS_X[0] - 6.2], [CROSS_X[0] + 6.2, CROSS_X[1] - 6.2], [CROSS_X[1] + 6.2, 200]];
  for (const [a, b] of segs) { const L = b - a, cx = (a + b) / 2;
    for (const z of [8.25, 16.75]) bag.add('curb', wbox(L, 0.16, 0.3, 0.03), cx, 0.06, z);
    bag.add('concrete', wbox(L, 0.12, 3.95), cx, 0.06, 6.25); bag.add('concrete', wbox(L, 0.12, 3.95), cx, 0.06, 18.75);
    for (const z of [8.75, 16.25]) bag.add('paintW', wbox(L, 0.012, 0.12), cx, 0.006, z);
    for (let x = a + 3; x < b - 2; x += 6) bag.add('paintY', wbox(3, 0.012, 0.16), x, 0.006, 12.5); }
  for (const X of CROSS_X) {
    bag.add('asphalt', wbox(8.4, 0.04, 160), X, -0.021, 12.5);
    for (const [z0, z1] of [[-68, 8.1], [16.9, 93]] as [number, number][]) { const L = z1 - z0, cz = (z0 + z1) / 2;
      for (const sx of [-1, 1]) { bag.add('curb', wbox(0.3, 0.16, L, 0.03), X + sx * 4.25, 0.06, cz); bag.add('concrete', wbox(3.95, 0.12, L), X + sx * 6.25, 0.06, cz); }
      for (let z = z0 + 3; z < z1 - 2; z += 6) bag.add('paintY', wbox(0.16, 0.012, 3), X, 0.006, z); }
    for (const sx of [-1, 1]) for (let k = 0; k < 7; k++) bag.add('paintW', wbox(2.6, 0.012, 0.5), X + sx * 7.6, 0.007, 9.0 + k * 1.15);       // zebra across the main road
    for (const zc of [6.25, 18.75]) for (let k = -3; k <= 3; k++) bag.add('paintW', wbox(0.5, 0.012, 2.8), X + k * 1.15, 0.007, zc);          // zebra across the side street
    for (const [sx, z] of [[-1, 7.6], [1, 17.4]] as [number, number][]) {   // stop signs + street-name sign
      const px = X + sx * 4.7;
      bag.add('metal', new THREE.CylinderGeometry(0.045, 0.05, 2.6, 8), px, 1.3, z);
      bag.add('stop', new THREE.CylinderGeometry(0.42, 0.42, 0.05, 8), px, 2.55, z + (sx < 0 ? 0.04 : -0.04), Math.PI / 8, Math.PI / 2);
      bag.add('signG', wbox(1.4, 0.24, 0.04), px, 2.95, z, Math.PI / 2); bag.add('signG', wbox(1.4, 0.24, 0.04), px, 3.22, z);
    }
  }
  // back rows: the next streets' roofs peeking over the yards + a thick tree line, so nothing behind the houses is empty
  const rb = R(77);
  for (const zr of [-30, 56]) for (let x = -196; x < 200; x += 13 + rb() * 3) {
    if (CROSS_X.some((X) => Math.abs(x - X) < 9)) continue;
    const w = 8 + rb() * 2.5, h = rb() > 0.5 ? 5.6 : 3.3, d = 8;
    bag.add('back:' + WALLS[Math.floor(rb() * WALLS.length)].split(':')[1], wbox(w, h, d), x, h / 2, zr);
    bag.add('roof:' + ROOFS[Math.floor(rb() * ROOFS.length)], hipRoof(w, d, 2.2, 0.5), x, h + 0.05, zr);
  }
  for (const zr of [-17, -21, 43, 47]) for (let x = -198; x < 200; x += 7 + rb() * 5) {
    if (CROSS_X.some((X) => Math.abs(x - X) < 7)) continue;
    tree(bag, x, zr + (rb() - 0.5) * 2, 1.0 + rb() * 0.6, rb() > 0.85 ? 'leafAutumn' : (rb() > 0.5 ? 'leaf' : 'leafDark'), rb);
  }
  // skyline at the far ends: soft hills, a water tower, a church steeple
  for (const ex of [-1, 1]) for (let k = 0; k < 70; k++) {   // woods closing both ends of the street (fade into the haze)
    const x = ex * (204 + rb() * 40), z = -70 + rb() * 170; tree(bag, x, z, 1.6 + rb() * 1.2, rb() > 0.5 ? 'leafDark' : 'leaf', rb); }
  { const X = 150, Z = -62;   // water tower "SUNNY HILLS"
    for (const [lx, lz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) bag.add('tower', wbox(0.35, 18, 0.35), X + lx, 9, Z + lz);
    bag.add('tower', wbox(5.2, 0.3, 5.2), X, 12, Z);
    bag.add('tank', new THREE.CylinderGeometry(4.2, 4.2, 5.5, 32), X, 21, Z); bag.add('tank', new THREE.ConeGeometry(4.5, 2.2, 32), X, 24.85, Z);
    bag.add('tower', new THREE.CylinderGeometry(4.3, 4.3, 0.4, 32), X, 18.4, Z); }
  { const X = -152, Z = 72;   // white church with a steeple
    bag.add('siding:#f4f1ea', wbox(10, 7, 16), X, 3.5, Z); bag.add('roof:#4a4f5c', gableRoof(16, 10, 4.5, 0.4), X, 7.05, Z, Math.PI / 2);
    bag.add('siding:#f4f1ea', wbox(3.4, 13, 3.4), X, 6.5, Z - 9); bag.add('roof:#4a4f5c', new THREE.ConeGeometry(2.6, 7, 4), X, 16.5, Z - 9, Math.PI / 4); }
  // power poles + sagging wires along the far side
  const poles: number[] = []; for (let x = -190; x <= 190; x += 25) if (!CROSS_X.some((X) => Math.abs(x - X) < 8)) poles.push(x);
  for (const x of poles) { bag.add('pole', new THREE.CylinderGeometry(0.13, 0.17, 9, 8), x, 4.5, 20.4); bag.add('pole', wbox(2.2, 0.14, 0.14), x, 8.3, 20.4);
    for (const dx of [-0.9, 0, 0.9]) bag.add('metal', new THREE.CylinderGeometry(0.05, 0.05, 0.18, 6), x + dx, 8.45, 20.4); }
  for (let i = 0; i + 1 < poles.length; i++) { const a = poles[i], b = poles[i + 1]; if (b - a > 30) continue;
    for (const dx of [-0.9, 0.9]) { const n = 8; for (let k = 0; k < n; k++) { const x0 = a + (b - a) * k / n, x1 = a + (b - a) * (k + 1) / n, sag = (u: number) => 8.5 - 0.9 * 4 * u * (1 - u);
      const y0 = sag(k / n), y1 = sag((k + 1) / n), L = Math.hypot(x1 - x0, y1 - y0);
      bag.add('wire', new THREE.CylinderGeometry(0.018, 0.018, L, 4), (x0 + x1) / 2 + dx, (y0 + y1) / 2, 20.4, 0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2); } } }
  for (const H of live()) {
    const s = H.side, fz = s > 0 ? FRONT_N : FRONT_F, cz = fz - s * H.d / 2, h = H.floors === 2 ? 5.6 : 3.3, ry = s > 0 ? 0 : Math.PI;
    const [kind, col] = H.wall.split(':'), wallKey = `${kind}:${col}`;
    bag.add(wallKey, wbox(H.w, h, H.d), H.x, h / 2 + 0.05, cz, ry);
    bag.add('stone', wbox(H.w + 0.12, 0.45, H.d + 0.12), H.x, 0.25, cz, ry);   // foundation
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bag.add('trim', wbox(0.22, h, 0.22), H.x + sx * H.w / 2, h / 2 + 0.05, cz + sz * H.d / 2);   // corner boards
    bag.add('trim', wbox(H.w + 0.3, 0.22, H.d + 0.3), H.x, h + 0.05, cz);   // eave band
    const roofG = H.roofKind === 'hip' ? hipRoof(H.w, H.d, 2.2, 0.55) : gableRoof(H.w, H.d, 2.6, 0.55);
    bag.add('roof:' + H.roof, roofG, H.x, h + 0.16, cz, H.roofKind === 'gable' && r() > 0.5 ? Math.PI / 2 * 0 : 0);
    if (H.chimney) bag.add('brick:#8e3f32', wbox(0.8, 2.4, 0.8), H.x + H.w * 0.28, h + 1.6, cz - s * 0.8);
    // windows + door on the front
    const front = fz + s * 0.06, door = H.garage ? -H.w * 0.12 : 0, gx = H.w * 0.25;
    const win = (wx: number, wy: number, ww = 1.3, wh = 1.5) => {
      bag.add('trim', wbox(ww + 0.26, wh + 0.26, 0.1), H.x + wx, wy, front, ry);
      bag.add('glass', wbox(ww, wh, 0.06), H.x + wx, wy, front + s * 0.03, ry);
      bag.add('trim', wbox(0.08, wh, 0.1), H.x + wx, wy, front + s * 0.05, ry); bag.add('trim', wbox(ww, 0.08, 0.1), H.x + wx, wy, front + s * 0.05, ry);
      bag.add('trim', wbox(ww + 0.5, 0.12, 0.28), H.x + wx, wy - wh / 2 - 0.16, front + s * 0.12, ry);   // sill
      bag.add('shutter:' + H.door, wbox(0.42, wh + 0.1, 0.08), H.x + wx - (ww / 2 + 0.36), wy, front + s * 0.04, ry);
      bag.add('shutter:' + H.door, wbox(0.42, wh + 0.1, 0.08), H.x + wx + (ww / 2 + 0.36), wy, front + s * 0.04, ry);
    };
    const wxs = H.garage ? [-H.w * 0.36] : [-H.w * 0.3, H.w * 0.3];
    for (const wx of wxs) win(wx, 1.75);
    if (H.floors === 2) for (const wx of [-H.w * 0.3, 0, H.w * 0.3]) win(wx, 4.25, 1.2, 1.3);
    bag.add('trim', wbox(1.4, 2.45, 0.12), H.x + door, 1.3, front, ry);
    bag.add('door:' + H.door, wbox(1.1, 2.25, 0.1), H.x + door, 1.25, front + s * 0.04, ry);
    bag.add('brass', new THREE.SphereGeometry(0.06, 10, 8), H.x + door + 0.38, 1.2, front + s * 0.12);
    bag.add('trim', wbox(2.2, 0.16, 1.4), H.x + door, 2.75, front + s * 0.7, ry);   // porch roof
    for (const px of [-0.95, 0.95]) bag.add('trim', wbox(0.14, 2.6, 0.14), H.x + door + px, 1.4, front + s * 1.3);
    bag.add('stone', wbox(2.4, 0.3, 1.6), H.x + door, 0.15, front + s * 0.8, ry);   // porch step
    if (H.garage) { bag.add('trim', wbox(3.4, 2.6, 0.1), H.x + gx, 1.35, front, ry); bag.add('garage', wbox(3.1, 2.4, 0.08), H.x + gx, 1.3, front + s * 0.04, ry);
      const dl = Math.abs((s > 0 ? FENCE_N : FENCE_F) - front); bag.add('concrete', wbox(3.2, 0.1, dl), H.x + gx, 0.07, front + s * dl / 2); }
    // front path to the gate
    const gate = H.x + door, pathLen = Math.abs((s > 0 ? FENCE_N : FENCE_F) - (front + s * 1.6));
    bag.add('concrete', wbox(1.2, 0.1, pathLen), gate, 0.07, front + s * (1.6 + pathLen / 2));
    // picket fence with a gate gap
    const fzz = s > 0 ? FENCE_N : FENCE_F, x0 = H.x - 6.25, x1 = H.x + 6.25;
    for (let x = x0 + 0.1; x < x1; x += 0.32) { if (Math.abs(x - gate) < 0.75 || (H.garage && Math.abs(x - H.x - gx) < 1.8)) continue; bag.add('fence', wbox(0.11, 0.95, 0.06), x, 0.55, fzz); bag.add('fence', new THREE.ConeGeometry(0.078, 0.14, 4), x, 1.09, fzz, Math.PI / 4); }
    for (const y of [0.32, 0.78]) { bag.add('fence', wbox(Math.max(0.1, gate - 0.75 - x0), 0.08, 0.05), (x0 + gate - 0.75) / 2, y, fzz - s * 0.05); bag.add('fence', wbox(Math.max(0.1, x1 - gate - 0.75), 0.08, 0.05), (x1 + gate + 0.75) / 2, y, fzz - s * 0.05); }
    // mailbox next to the gate (sidewalk side of the fence)
    bag.add('post', wbox(0.1, 1.05, 0.1), gate + 1.05, 0.55, fzz + s * 0.3);
    bag.add('mail', wbox(0.3, 0.3, 0.52, 0.12), gate + 1.05, 1.15, fzz + s * 0.3);
    // bushes along the front + a tree in the yard
    for (let k = 0; k < 4; k++) { const bx = H.x + (k < 2 ? -1 : 1) * (H.w * 0.2 + (k % 2) * 1.3) + (r() - 0.5) * 0.4; if (Math.abs(bx - gate) < 1 || (H.garage && Math.abs(bx - H.x - gx) < 2)) continue;
      const rr = 0.5 + r() * 0.25; bag.add('leaf', new THREE.IcosahedronGeometry(rr, 1), bx, rr * 0.75, front + s * (0.75 + r() * 0.3)); }
    const tx = H.x + (r() > 0.5 ? 1 : -1) * (H.w * 0.5 + 0.6), tz = (s > 0 ? FENCE_N : FENCE_F) - s * (2.2 + r() * 1.4);
    tree(bag, tx, tz, 0.9 + r() * 0.5, r() > 0.82 ? 'leafAutumn' : 'leaf', r);
    // ---- v2 details (2026-11-29): gutters, downspouts, ridge + chimney caps, porch light, number, mat, rails, flower boxes, bay window, dormer, AC, driveway car
    const dd = R(5000 + H.idx * 31);
    bag.add('gutter', wbox(H.w + 1.0, 0.13, 0.15), H.x, h + 0.12, fz + s * 0.62, ry);
    for (const sx of [-1, 1]) bag.add('gutter', wbox(0.09, h + 0.1, 0.09), H.x + sx * (H.w / 2 + 0.42), (h + 0.1) / 2, fz + s * 0.6);
    if (H.roofKind === 'gable') bag.add('ridge', wbox(H.w + 1.12, 0.12, 0.26), H.x, h + 0.16 + 2.6, cz);
    else if (H.w - H.d > 0.2) bag.add('ridge', wbox(H.w - H.d, 0.12, 0.24), H.x, h + 0.16 + 2.2, cz);
    if (H.chimney) bag.add('stone', wbox(1.0, 0.15, 1.0), H.x + H.w * 0.28, h + 2.85, cz - s * 0.8);
    bag.add('lamp', wbox(0.16, 0.26, 0.14, 0.03), H.x + door + 0.88, 2.05, front + s * 0.12, ry);
    bag.add('metal', wbox(0.2, 0.06, 0.1), H.x + door + 0.88, 2.22, front + s * 0.1, ry);
    bag.add('num', wbox(0.46, 0.2, 0.04), H.x + door - 0.9, 2.05, front + s * 0.08, ry);
    bag.add('mat', wbox(1.0, 0.02, 0.55), H.x + door, 0.31, front + s * 0.55, ry);
    for (const px of [-1.2, 1.25]) { bag.add('pot', new THREE.CylinderGeometry(0.17, 0.12, 0.3, 10), H.x + door + px, 0.45, front + s * 1.35);
      bag.add(dd() > 0.5 ? 'leaf' : 'leafDark', new THREE.IcosahedronGeometry(0.24, 1), H.x + door + px, 0.75, front + s * 1.35); }
    if (H.rail) for (const px of [-0.95, 0.95]) { bag.add('trim', wbox(0.07, 0.07, 1.2), H.x + door + px, 0.95, front + s * 0.68);
      for (let k = 0; k < 6; k++) bag.add('trim', wbox(0.05, 0.62, 0.05), H.x + door + px, 0.62, front + s * (0.15 + k * 0.21)); }
    if (H.flowers) for (const wx of wxs) { bag.add('planter', wbox(1.6, 0.24, 0.3), H.x + wx, 0.7, front + s * 0.2, ry);
      for (let k = 0; k < 6; k++) bag.add(['flowerR', 'flowerY', 'flowerP'][Math.floor(dd() * 3)], new THREE.IcosahedronGeometry(0.1, 0), H.x + wx - 0.65 + k * 0.26, 0.88, front + s * 0.2); }
    if (H.bay) { const bx = H.x + H.w * 0.3;
      bag.add(wallKey, wbox(2.2, 1.9, 0.7), bx, 1.7, front + s * 0.35, ry);
      bag.add('trim', wbox(1.8, 1.4, 0.06), bx, 1.75, front + s * 0.72, ry); bag.add('glass', wbox(1.6, 1.25, 0.06), bx, 1.75, front + s * 0.75, ry);
      bag.add('trim', wbox(0.07, 1.25, 0.08), bx, 1.75, front + s * 0.79, ry);
      bag.add('roof:' + H.roof, hipRoof(2.2, 0.7, 0.4, 0.12), bx, 2.66, front + s * 0.35, ry); }
    if (H.dormer) { const dz = cz + s * H.d * 0.2;
      bag.add(wallKey, wbox(1.7, 1.2, 1.3), H.x - H.w * 0.18, h + 0.75, dz, ry);
      bag.add('roof:' + H.roof, gableRoof(1.3, 1.7, 0.6, 0.15), H.x - H.w * 0.18, h + 1.35, dz, Math.PI / 2);
      bag.add('trim', wbox(0.95, 0.8, 0.06), H.x - H.w * 0.18, h + 0.8, dz + s * 0.66, ry); bag.add('glass', wbox(0.8, 0.65, 0.06), H.x - H.w * 0.18, h + 0.8, dz + s * 0.69, ry); }
    if (H.ac) { bag.add('ac', wbox(0.75, 0.7, 0.6, 0.04), H.x + (H.w / 2 + 0.45), 0.42, cz + s * H.d * 0.25); bag.add('metal', new THREE.CylinderGeometry(0.22, 0.22, 0.04, 16), H.x + (H.w / 2 + 0.45), 0.78, cz + s * H.d * 0.25); }
    if (H.car) cars.push({p: [H.x + gx, 0.07, fz + s * 2.7], ry: s > 0 ? -Math.PI / 2 : Math.PI / 2, col: H.car});
  }
  // street lamps on the near + far curbs
  for (const x of SUBURB.lampsAll) for (const z of [8.0, 17.0]) {
    bag.add('metal', new THREE.CylinderGeometry(0.07, 0.1, 4.2, 10), x, 2.1, z);
    bag.add('metal', wbox(0.08, 0.08, 0.9), x, 4.2, z + (z < 12 ? -0.4 : 0.4));
    bag.add('lamp', new THREE.CylinderGeometry(0.16, 0.26, 0.28, 12), x, 4.05, z + (z < 12 ? -0.8 : 0.8));
  }
  // hydrants
  for (const [x, z] of [[-14.5, 7.9], [15.5, 17.1]]) { bag.add('red', new THREE.CylinderGeometry(0.14, 0.16, 0.6, 12), x, 0.42, z); bag.add('red', new THREE.SphereGeometry(0.15, 12, 8), x, 0.74, z); }
  streetProps(bag, cars, {wbox, hipRoof, houses: live, tree, R, FRONT_N, FRONT_F, FENCE_N, FENCE_F, CROSS_X, lampsAll: SUBURB.lampsAll});   // spaces agent
  return {bag, cars};
}
function tree(bag: Bag, x: number, z: number, s: number, leaf: string, r: () => number) {
  bag.add('bark', new THREE.CylinderGeometry(0.16 * s, 0.24 * s, 2.6 * s, 8), x, 1.3 * s, z);
  const blobs = [[0, 3.3, 0, 1.25], [0.75, 2.85, 0.2, 0.9], [-0.7, 2.95, -0.1, 0.95], [0.1, 2.7, 0.75, 0.85], [-0.1, 2.75, -0.75, 0.85], [0.2, 3.95, 0.1, 0.8]];
  for (const [bx, by, bz, br] of blobs) bag.add(leaf, new THREE.IcosahedronGeometry(br * s * (0.9 + r() * 0.2), 2), x + bx * s, by * s, z + bz * s);
}

// ---------------------------------------------------------------- materials
function materials(night = false) {
  const M: Record<string, THREE.Material> = {}, shared: Record<string, PBR> = {}, kindOf: Record<string, Layers> = {};
  const std = (o: THREE.MeshStandardMaterialParameters & {normalScale?: number}) => { const {normalScale, ...rest} = o; const m = new THREE.MeshStandardMaterial({roughness: 0.82, metalness: 0, ...rest}); if (normalScale && m.normalMap) m.normalScale.set(normalScale, normalScale); return m; };
  const env = envTex(night), envI = night ? 0.5 : 0.7;
  /** PBR material set: shared normal/roughness maps per kind, own albedo per colour. rx/ry = texture repeat */
  const pm = (kind: string, L: () => Layers, albedo: Layers | null, nStr: number, rx = 1, ry = 1) => {
    if (!shared[kind]) shared[kind] = pbr(kindOf[kind] = L(), nStr, rx, ry);
    const base = shared[kind];
    if (!albedo) return base;
    return clonePBR(base, albedo.c, rx, ry);
  };
  const get = (key: string): THREE.Material => {
    if (M[key]) return M[key];
    const [k, col] = key.split(':');
    let m: THREE.Material;
    if (k === 'brick') { const A = S.brickLayers(col, '#d9cfc0'), p = pm('brick', () => A, A, 2.4); m = breakup(std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 1.0}), {amp: 0.12, scale: 0.4, grime: 0.55, seed: 3, hue: 0.03}); }
    else if (k === 'siding') { const A = S.sidingLayers(col), p = pm('siding', () => A, A, 3.2); m = breakup(std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 1.0}), {amp: 0.1, scale: 0.3, grime: 0.5, seed: 5, rain: 0.1}); }
    else if (k === 'roof') { const A = S.shingleLayers(col), p = pm('roof', () => A, A, 3.0); m = breakup(std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 1.1}), {amp: 0.2, scale: 0.55, seed: 7, hue: 0.02}); }
    else if (k === 'door') { const A = S.doorLayers(col), p = pm('door', () => A, A, 3.2, 1, 0.5); m = std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 0.9, envMap: env, envMapIntensity: envI * 0.6}); }
    else if (k === 'shutter') { const A = S.shutterLayers(col), p = pm('shutter', () => A, A, 3.5); m = std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 1.0}); }
    else if (k === 'back') m = std({color: col, roughness: 0.85});
    else if (spacesMat(key)) m = spacesMat(key)!;   // ---- spaces agent: new materials (streetprops.tsx)
    else m = ({
      asphalt: () => { const p = pm('asphalt', S.asphaltLayers, null, 0.9, 1 / 3, 1 / 3); return breakup(std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 0.6}), {amp: 0.14, scale: 0.12, road: true, seed: 11}); },
      concrete: () => { const p = pm('concrete', () => S.concreteLayers(true), null, 2.2, 1 / 1.35, 1 / 1.35); return breakup(std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 1.0}), {amp: 0.12, scale: 0.25, seed: 13}); },
      curb: () => { const p = pm('curb', () => S.concreteLayers(false, 19), null, 2.2, 1 / 1.35, 1 / 1.35); return breakup(std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, color: '#d6d6d0', normalScale: 1.0}), {amp: 0.12, scale: 0.4, seed: 17, grime: 0.3}); },
      grass: () => { const p = pm('grass', S.grassLayers, null, 2.0, 1 / 2, 1 / 2); return breakup(std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 0.9}), {amp: 0.2, scale: 0.09, seed: 19, hue: 0.05}); },
      paintY: () => breakup(std({color: '#f2c230', roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}), {amp: 0.05, scale: 1.6, seed: 2}),
      paintW: () => breakup(std({color: '#f4f4f0', roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}), {amp: 0.05, scale: 1.6, seed: 2}),
      stone: () => { const p = pm('stone', S.stoneLayers, null, 3.0); return std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 1.0}); },
      trim: () => breakup(std({color: '#fbfaf5', roughness: 0.42, envMap: env, envMapIntensity: envI * 0.35}), {amp: 0.05, scale: 0.8, grime: 0.35, seed: 23}),
      glass: () => { const L = S.windowLayers(night), p = pbr(L, 1.0); return std({color: night ? '#2a3550' : '#ffffff', map: p.map, emissiveMap: night ? p.map : null, roughness: 0.06, metalness: 0.15, emissive: night ? '#ffb766' : '#1d3550', emissiveIntensity: night ? 0.8 : 0.1, envMap: env, envMapIntensity: night ? 0.9 : 1.1}); },
      brass: () => std({color: '#d9b04a', roughness: 0.28, metalness: 0.85, envMap: env, envMapIntensity: envI * 1.4}),
      garage: () => { const A = S.sidingLayers('#eeeeea'), p = pm('siding', () => A, A, 3.2, 1, 1.6); return breakup(std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 1.0}), {amp: 0.06, scale: 0.4, grime: 0.4, seed: 29}); },
      fence: () => breakup(std({color: '#fbfaf5', roughness: 0.55}), {amp: 0.08, scale: 1.4, grime: 0.5, seed: 31}),
      post: () => std({color: '#6b4a32', roughness: 0.9}),
      mail: () => std({color: '#2f5fa8', roughness: 0.3, metalness: 0.25, envMap: env, envMapIntensity: envI}),
      leaf: () => leafMat('#4f7f40', 'leaf'),
      leafAutumn: () => leafMat('#c8662a', 'leafA'),
      bark: () => { const p = pm('bark', S.barkLayers, null, 3.0, 3, 2); return std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, normalScale: 1.0}); },
      metal: () => std({color: '#4a515b', roughness: 0.32, metalness: 0.7, envMap: env, envMapIntensity: envI * 1.5}),
      lamp: () => std({color: '#fff4d6', emissive: '#ffe9b0', emissiveIntensity: 0.4, roughness: 0.3}),
      red: () => std({color: '#d0342c', roughness: 0.3, metalness: 0.2, envMap: env, envMapIntensity: envI}),
      leafDark: () => leafMat('#3d6b35', 'leafD'),
      gutter: () => std({color: '#eceae4', roughness: 0.35, metalness: 0.2, envMap: env, envMapIntensity: envI * 0.8}),
      ridge: () => std({color: '#3a3d44', roughness: 0.7}),
      num: () => std({color: '#2a2c30', roughness: 0.4}),
      mat: () => std({color: '#7a3b2e', roughness: 0.95}),
      pot: () => std({color: '#c0643a', roughness: 0.8}),
      planter: () => std({color: '#7a5236', roughness: 0.8}),
      flowerR: () => std({color: '#e0453a', roughness: 0.6}),
      flowerY: () => std({color: '#f2c230', roughness: 0.6}),
      flowerP: () => std({color: '#d86ab8', roughness: 0.6}),
      ac: () => std({color: '#cfd2d6', roughness: 0.45, metalness: 0.4, envMap: env, envMapIntensity: envI}),
      stop: () => std({color: '#c8282c', roughness: 0.35, metalness: 0.2, envMap: env, envMapIntensity: envI}),
      signG: () => std({color: '#2e7d4f', roughness: 0.35, metalness: 0.2, envMap: env, envMapIntensity: envI}),
      pole: () => { const b = pm('bark', S.barkLayers, null, 3.0, 3, 2), p = clonePBR(b, b.map.image as HTMLCanvasElement, 1, 3); return std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, color: '#d8c8b8', normalScale: 0.7}); },
      wire: () => std({color: '#1d1f22', roughness: 0.6}),
      tower: () => std({color: '#9aa3ad', roughness: 0.5, metalness: 0.4, envMap: env, envMapIntensity: envI}),
      tank: () => std({color: '#d8dde2', roughness: 0.4, metalness: 0.3, envMap: env, envMapIntensity: envI}),
      hill: () => breakup(std({color: '#6f9a5a', roughness: 1.0}), {amp: 0.22, scale: 0.05, seed: 37}),
    } as Record<string, () => THREE.Material>)[k]?.() ?? std({color: '#ff00ff'});
    return (M[key] = m);
  };
  /** foliage: coloured cluster texture + normal, flat shaded like before */
  function leafMat(c: string, kind: string) { const A = S.leafLayers(c), p = pm('leaf', () => A, A, 3.0, 3, 3); return std({map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, flatShading: true, normalScale: 0.8}); }
  return get;
}

/** the whole static neighbourhood */
/** lampsOff (2026-11-30, 10_midnight_day, opt-in): daytime with the street + porch lamps switched off (frosted unlit glass, no emissive glow) */
export const Suburb: React.FC<{night?: boolean; lampsOff?: boolean; shops?: boolean}> = ({night = false, lampsOff = false, shops = false}) => {
  const objs = useMemo(() => {
    const {bag, cars} = build(shops ? SHOP_LOTS : []), get = materials(night), out: THREE.Mesh[] = [];
    for (const [key, list] of bag.parts) { const g = mergeGeometries(list, false); if (!g) continue; g.computeBoundingSphere();
      let mat = get(key);
      if (night && (key === 'lamp' || key === 'glass')) { mat = (mat as THREE.MeshStandardMaterial).clone(); const sm = mat as THREE.MeshStandardMaterial;
        if (key === 'lamp') { sm.emissive.set('#ffd79a'); sm.emissiveIntensity = 3.2; } else { /* night glass is built in materials(night) */ } }
      if (!night && lampsOff && key === 'lamp') { mat = (mat as THREE.MeshStandardMaterial).clone(); const sm = mat as THREE.MeshStandardMaterial;
        sm.emissiveIntensity = 0; sm.color.set('#c9ced4'); sm.roughness = 0.35; }
      const m = new THREE.Mesh(g, mat); m.castShadow = !['asphalt', 'concrete', 'grass', 'paintY', 'paintW'].includes(key); m.receiveShadow = true; out.push(m); }
    const sky = night ? new THREE.Mesh(new THREE.SphereGeometry(420, 48, 24), new THREE.MeshBasicMaterial({map: nightSkyTex(), side: THREE.BackSide, fog: false, toneMapped: true, color: '#ffffff'})) : daySky();
    sky.position.set(0, -40, 12.5); out.push(sky);
    if (!night) for (const c of clouds()) out.push(c);
    return {out, cars};
  }, [night, lampsOff, shops]);
  return <>{shops && <Shops night={night} />}{objs.out.map((o, i) => <primitive key={i} object={o} />)}{objs.cars.map((c, i) => <RCar key={'c' + i} p={c.p} ry={c.ry} col={c.col} />)}</>;
};

/** simple Roblox-style car (blocky body, rounded, big wheels) */
export const RCar: React.FC<{p: [number, number, number]; ry: number; col: string}> = ({p, ry, col}) => {
  const g = useMemo(() => {
    const grp = new THREE.Group(), body = new THREE.MeshStandardMaterial({color: col, roughness: 0.35, metalness: 0.15});
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; grp.add(o); };
    add(new RoundedBoxGeometry(4.2, 0.9, 1.9, 3, 0.25), body, 0, 0.75, 0);
    add(new RoundedBoxGeometry(2.3, 0.8, 1.75, 3, 0.22), body, -0.2, 1.5, 0);
    const glass = new THREE.MeshStandardMaterial({color: '#203040', roughness: 0.1, metalness: 0.3});
    add(new THREE.BoxGeometry(2.0, 0.6, 1.8), glass, -0.2, 1.52, 0);
    add(new THREE.BoxGeometry(2.36, 0.6, 1.5), glass, -0.2, 1.52, 0);
    const tyre = new THREE.MeshStandardMaterial({color: '#1d1d20', roughness: 0.8}), hub = new THREE.MeshStandardMaterial({color: '#c9ccd2', roughness: 0.3, metalness: 0.6});
    for (const x of [-1.35, 1.35]) for (const z of [-0.88, 0.88]) { add(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 20), tyre, x, 0.42, z, Math.PI / 2); add(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 14), hub, x, 0.42, z, Math.PI / 2); }
    const light = new THREE.MeshStandardMaterial({color: '#fff6d8', emissive: '#fff0c0', emissiveIntensity: 0.3});
    for (const z of [-0.6, 0.6]) add(new THREE.BoxGeometry(0.06, 0.18, 0.4), light, 2.1, 0.85, z);
    const tail = new THREE.MeshStandardMaterial({color: '#c82020', emissive: '#801010', emissiveIntensity: 0.3});
    for (const z of [-0.6, 0.6]) add(new THREE.BoxGeometry(0.06, 0.18, 0.4), tail, -2.1, 0.85, z);
    return grp;
  }, [col]);
  return <primitive object={g} position={p} rotation={[0, ry, 0]} />;
};

/** sky dome alone (for sets that are not the street, e.g. what you see through a bedroom window) */
export const SkyDome: React.FC<{night?: boolean; p?: [number, number, number]}> = ({night = false, p = [0, -20, 12.5]}) => {
  const m = useMemo(() => new THREE.Mesh(new THREE.SphereGeometry(170, 48, 24), new THREE.MeshBasicMaterial({map: night ? nightSkyTex() : skyTex(), side: THREE.BackSide, fog: false, toneMapped: true, color: night ? '#ffffff' : '#e8eef4'})), [night]);
  return <primitive object={m} position={p} />;
};
