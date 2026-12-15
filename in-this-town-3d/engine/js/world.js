// World-building kit: reusable scenery pieces for sets (nature, buildings, street furniture, vehicles, life).
// Every function adds to `parent` and returns the created group/mesh. Units: 1 = one character stud (a character is ~5 tall).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, MT, mesh, box, cyl, sph, tex, rng, canvasTex, textPlane, fitText, shade, blob } from './util.js';

export const rbox = (w, h, d, r, mat, seg = 2) => mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)), mat);
const G = (parent, x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; if (parent) parent.add(g); return g; };

// ------------------------------------------------------------------ nature
const LEAF_COLORS = ['#4fae3a', '#5cb83f', '#3f9a35', '#6cc04a', '#47a83c'];
export function tree(parent, x, z, s = 1, seed = 1, o = {}) {
  const r = rng(seed * 7 + 3); const g = G(parent, x, 0, z, r() * 6); g.scale.setScalar(s);
  const trunkH = 3.2 + r() * 1.6;
  const tr = cyl(.34, .5, trunkH, MT('#7a5534', 'bark', 1), 0, trunkH / 2, 0, g, 9); tr.rotation.z = (r() - .5) * .08;
  // a couple of branches
  for (let i = 0; i < 2; i++) { const b = cyl(.12, .2, 1.6, MT('#7a5534', 'bark'), (i ? -.5 : .5), trunkH - .6, 0, g, 6); b.rotation.z = i ? .7 : -.7; }
  const geos = []; const n = 7 + (r() * 4 | 0);
  for (let i = 0; i < n; i++) { const rad = 1.3 + r() * .9; const ge = new THREE.IcosahedronGeometry(rad, 1); const a = r() * Math.PI * 2, d = i === 0 ? 0 : .9 + r() * 1.3; ge.translate(Math.cos(a) * d, trunkH + .9 + r() * 1.9 - (d > 1.6 ? .5 : 0), Math.sin(a) * d); geos.push(ge); }
  const crown = mesh(mergeGeometries(geos), M(o.color || LEAF_COLORS[(r() * LEAF_COLORS.length) | 0], { map: tex('leaves', 2), roughness: .9 })); g.add(crown);
  if (o.blob !== false) blob(5 * s, 5 * s, parent, x, z, .025, .7);
  return g;
}
export function pine(parent, x, z, s = 1, seed = 1) {
  const r = rng(seed * 11); const g = G(parent, x, 0, z, r() * 6); g.scale.setScalar(s);
  cyl(.25, .38, 2, MT('#6b4425', 'bark'), 0, 1, 0, g, 8);
  const col = ['#2f7a3d', '#367f41', '#2a6e3a'][(r() * 3) | 0]; const geos = [];
  for (let i = 0; i < 4; i++) { const c = new THREE.ConeGeometry(2.3 - i * .48, 2.4, 9); c.translate(0, 2.4 + i * 1.25, 0); geos.push(c); }
  g.add(mesh(mergeGeometries(geos), M(col, { map: tex('leaves', 2), roughness: .9 })));
  return g;
}
export function palm(parent, x, z, s = 1, seed = 1) {
  const r = rng(seed * 13); const g = G(parent, x, 0, z, r() * 6); g.scale.setScalar(s);
  let y = 0, xo = 0; const bend = .05 + r() * .05; const tm = M('#9a7a55', { map: tex('bark', 1), flatShading: true });
  for (let i = 0; i < 7; i++) { const seg = cyl(.22, .3, 1.05, tm, xo, y + .5, 0, g, 8); seg.rotation.z = -bend * i; y += 1; xo += bend * 1.3 * i; }
  const lm = M('#4caa3e', { flatShading: true, side: THREE.DoubleSide });
  for (let i = 0; i < 8; i++) { const lf = G(g, xo, y, 0, i / 8 * Math.PI * 2); const a = box(.8, .05, 2.6, lm, 0, 0, 1.2, lf); a.rotation.x = .35; const b = box(.6, .05, 1.5, lm, 0, -.6, 2.9, lf); b.rotation.x = .9; }
  for (let i = 0; i < 3; i++) sph(.22, M('#6b4a24'), xo + Math.cos(i * 2) * .3, y - .3, Math.sin(i * 2) * .3, g, 8);
  return g;
}
export function bush(parent, x, z, s = 1, seed = 1, color) {
  const r = rng(seed * 17); const g = G(parent, x, 0, z); g.scale.setScalar(s); const geos = [];
  for (let i = 0; i < 5; i++) { const ge = new THREE.IcosahedronGeometry(.7 + r() * .4, 1); ge.translate((r() - .5) * 1.6, .55 + r() * .3, (r() - .5) * 1.0); geos.push(ge); }
  g.add(mesh(mergeGeometries(geos), M(color || shade('#4aa53a', (r() - .5) * .08), { map: tex('leaves', 1), roughness: .9 })));
  return g;
}
export function hedge(parent, x, z, len, ry = 0, h = 1.6) { const g = G(parent, x, 0, z, ry); const m = rbox(len, h, 1.3, .4, M('#3f9a35', { map: tex('leaves', 3), roughness: .95 })); m.position.y = h / 2; g.add(m); return g; }
export function rock(parent, x, z, s = 1, seed = 1) { const r = rng(seed); const m = mesh(new THREE.DodecahedronGeometry(1, 0), M(shade('#8f9298', (r() - .5) * .1), { flatShading: true, roughness: .95 })); m.scale.set(s * (1 + r() * .5), s * (.6 + r() * .3), s * (1 + r() * .4)); m.position.set(x, s * .3, z); m.rotation.set(r(), r() * 6, r()); parent.add(m); return m; }
// instanced grass tufts + flowers scattered inside rectangles [x0,x1,z0,z1] (skip zones optional)
export function grassField(parent, rects, { n = 2500, seed = 3, flowers = .08, skip = [], color = '#5fb23d' } = {}) {
  const blade = new THREE.ConeGeometry(.07, .7, 3, 1, true); blade.translate(0, .35, 0);
  const tuftParts = []; for (let i = 0; i < 5; i++) { const b = blade.clone(); b.rotateZ((i - 2) * .22); b.rotateY(i * 1.3); b.translate((i - 2) * .06, 0, (i % 2) * .05); tuftParts.push(b); }
  const tuft = mergeGeometries(tuftParts);
  const gm = M(color, { roughness: .9, side: THREE.DoubleSide });
  const inst = new THREE.InstancedMesh(tuft, gm, n); inst.receiveShadow = true; inst.castShadow = false;
  const r = rng(seed); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  const areas = rects.map(a => (a[1] - a[0]) * (a[3] - a[2])); const tot = areas.reduce((a, b) => a + b, 0);
  const inSkip = (x, z) => skip.some(s => x > s[0] && x < s[1] && z > s[2] && z < s[3]);
  const place = () => { let k = r() * tot, i = 0; while (k > areas[i] && i < areas.length - 1) k -= areas[i++]; const a = rects[i]; for (let t = 0; t < 8; t++) { const x = a[0] + r() * (a[1] - a[0]), z = a[2] + r() * (a[3] - a[2]); if (!inSkip(x, z)) return [x, z]; } return null; };
  let c = 0; for (let i = 0; i < n; i++) { const pt = place(); if (!pt) continue; p.set(pt[0], 0, pt[1]); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6); const s = .7 + r() * .9; sc.set(s, s * (.8 + r() * .6), s); m4.compose(p, q, sc); inst.setMatrixAt(c, m4); col.set(color).offsetHSL((r() - .5) * .05, 0, (r() - .5) * .12); inst.setColorAt(c, col); c++; }
  inst.count = c; parent.add(inst);
  if (flowers) {
    const fn = Math.round(n * flowers); const head = new THREE.IcosahedronGeometry(.16, 0); head.translate(0, .62, 0); const stem = new THREE.CylinderGeometry(.025, .025, .6, 4); stem.translate(0, .3, 0);
    const fi = new THREE.InstancedMesh(head, M('#ffffff', { roughness: .6 }), fn); const si = new THREE.InstancedMesh(stem, M('#3f8f2f'), fn);
    const FC = ['#ffffff', '#ffd23f', '#ff6b9a', '#b27cff', '#ff5a3c', '#7fd0ff']; let k = 0;
    for (let i = 0; i < fn; i++) { const pt = place(); if (!pt) continue; p.set(pt[0], 0, pt[1]); q.identity(); const s = .8 + r() * .5; sc.set(s, s, s); m4.compose(p, q, sc); fi.setMatrixAt(k, m4); si.setMatrixAt(k, m4); fi.setColorAt(k, col.set(FC[(r() * FC.length) | 0])); k++; }
    fi.count = si.count = k; parent.add(fi, si);
  }
  return inst;
}
export function ground(parent, w, d, mat, x = 0, z = 0, y = 0) { const p = mesh(new THREE.PlaneGeometry(w, d), mat, false, true); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); parent.add(p); return p; }
// distant scenery ring: rolling hills, tree clumps, far mountains (fog does the aerial perspective)
export function backdrop(parent, { seed = 13, hills = '#5fa24a', mountains = true, trees = true, radius = 150, skipArc = null } = {}) {
  const r = rng(seed); const hm = M(hills, { roughness: 1, map: tex('grass', 6) });
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + r() * .3; if (skipArc && a > skipArc[0] && a < skipArc[1]) continue; const d = radius + r() * 70; const h = mesh(new THREE.SphereGeometry(1, 20, 12), hm, false, false); h.scale.set(45 + r() * 40, 14 + r() * 18, 40 + r() * 30); h.position.set(Math.cos(a) * d, -3, Math.sin(a) * d); parent.add(h);
    if (trees) for (let k = 0; k < 5; k++) { const ta = a + (r() - .5) * .25, td = d - 30 - r() * 20; const t = pine(parent, Math.cos(ta) * td, Math.sin(ta) * td, 2.2 + r() * 1.5, i * 9 + k); t.position.y = -1; }
  }
  if (mountains) { const mm = M('#8aa6c8', { roughness: 1, flatShading: true }); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + r(); if (skipArc && a > skipArc[0] && a < skipArc[1]) continue; const m = mesh(new THREE.ConeGeometry(60 + r() * 50, 70 + r() * 60, 6), mm, false, false); m.position.set(Math.cos(a) * 420, 20, Math.sin(a) * 420); m.rotation.y = r() * 3; parent.add(m); const cap = mesh(new THREE.ConeGeometry(22, 26, 6), M('#f4f7fb', { flatShading: true }), false, false); cap.position.copy(m.position).add(new THREE.Vector3(0, 45 + r() * 10, 0)); cap.scale.setScalar(.6 + r() * .4); parent.add(cap); } }
}

// ------------------------------------------------------------------ buildings
const WALLS = ['#f6e7c8', '#cfe3f2', '#f4d0d6', '#d8ecd0', '#fff4c9', '#e8dcf4', '#f2c9a0', '#ffffff'];
const ROOFS = ['#7a3b2e', '#3a4a5c', '#5a5f66', '#8a4a2a', '#2f5f8a', '#6b2f3a'];
export function windowUnit(parent, w, h, x, y, z, ry = 0, o = {}) {
  const g = G(parent, x, y, z, ry); const fm = M(o.frame || '#ffffff');
  const glass = new THREE.MeshStandardMaterial({ color: o.glass || '#8fb8de', roughness: .06, metalness: .55, emissive: '#000000' });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); p.position.z = .02; g.add(p);
  box(w + .3, .2, .25, fm, 0, h / 2, .08, g); box(w + .4, .22, .45, fm, 0, -h / 2 - .02, .16, g); box(.2, h, .25, fm, -w / 2, 0, .08, g); box(.2, h, .25, fm, w / 2, 0, .08, g); box(.1, h, .12, fm, 0, 0, .06, g); box(w, .1, .12, fm, 0, 0, .06, g);
  if (o.shutters) for (const s of [-1, 1]) box(w * .42, h + .1, .12, M(o.shutters), s * (w / 2 + w * .26), 0, .06, g);
  g.userData.glass = glass; return g;
}
export function house(parent, x, z, ry = 0, seed = 1, o = {}) {
  const r = rng(seed * 31 + 7); const g = G(parent, x, 0, z, ry);
  const W = o.w || 11 + r() * 3, D = o.d || 9, H = o.h || 6.2 + (r() < .4 ? 4.8 : 0);
  const wall = o.color || WALLS[(r() * WALLS.length) | 0], roof = o.roof || ROOFS[(r() * ROOFS.length) | 0], trim = '#ffffff';
  const body = box(W, H, D, M(wall, { map: tex('siding', 1, H / 1.2) }), 0, H / 2, 0, g); void body;
  box(W + .3, .5, D + .3, M('#9a8f84', { map: tex('stone', 2) }), 0, .25, 0, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.3, H, .3, M(trim), sx * W / 2, H / 2, sz * D / 2, g);
  // gable roof
  const rh = 3.4 + r() * .8; const shape = new THREE.Shape(); shape.moveTo(-W / 2 - .7, 0); shape.lineTo(0, rh); shape.lineTo(W / 2 + .7, 0); shape.lineTo(-W / 2 - .7, 0);
  const rg = new THREE.ExtrudeGeometry(shape, { depth: D + 1.2, bevelEnabled: false }); rg.translate(0, H, -(D + 1.2) / 2);
  const rm = M(roof, { map: tex('shingles', 3), roughness: .85 }); const rf = mesh(rg, rm); g.add(rf);
  if (r() < .7) box(1.1, 2.8, 1.1, M('#a35a43', { map: tex('brick', 1) }), W * .28, H + rh * .55 + .8, -D * .15, g);
  // front: door + windows (+z face)
  const fz = D / 2 + .01; const doorX = o.doorX ?? (r() < .5 ? -W * .18 : W * .18);
  box(2.0, 3.8, .3, M(o.door || ['#b8322a', '#2f5f8a', '#3a7d44', '#6b3a1e', '#f2c230'][(r() * 5) | 0], { roughness: .4 }), doorX, 1.9 + .5, fz, g);
  box(2.5, .3, .5, M(trim), doorX, 4.45, fz + .1, g); for (const s of [-1, 1]) box(.25, 3.9, .4, M(trim), doorX + s * 1.12, 2.4, fz + .05, g);
  sph(.12, M('#d4a017', { metalness: .8, roughness: .3 }), doorX + .65, 2.4, fz + .2, g, 10);
  box(3, .4, 1.6, M('#b9b4ac', { map: tex('concrete') }), doorX, .2, fz + .8, g); box(3, .25, 1.0, M('#b9b4ac', { map: tex('concrete') }), doorX, .12 - .1, fz + 1.9, g);
  const glassMats = [];
  const winXs = [-W * .36, W * .36].filter(wx => Math.abs(wx - doorX) > 2.4).concat(Math.abs(doorX) > 1 ? [-doorX * .15] : []);
  for (const wx of winXs) glassMats.push(windowUnit(g, 2.2, 2.2, wx, 3.0, fz, 0, { shutters: r() < .5 ? shade(roof, .1) : null }).userData.glass);
  if (H > 8) for (const wx of [-W * .3, 0, W * .3]) glassMats.push(windowUnit(g, 2.0, 2.0, wx, 8.2, fz, 0).userData.glass);
  for (const s of [-1, 1]) glassMats.push(windowUnit(g, 2.0, 2.0, s * W / 2 + s * .01, 3.0, 0, s * Math.PI / 2).userData.glass);
  if (o.garage) { box(5, 3.6, .2, M('#f2f2f2', { map: tex('siding', 1, 3) }), W / 2 + 3, 1.8, D / 2 - .5, g); box(6, 4.2, D - 1, M(wall), W / 2 + 3, 2.1, 0, g); }
  g.userData.setMood = (mood) => { for (const gm of glassMats) { const night = mood === 'night'; gm.emissive.set(night ? '#ffc977' : '#000000'); gm.emissiveIntensity = night ? 1.3 : 0; gm.color.set(night ? '#ffe0a0' : '#8fb8de'); gm.metalness = night ? 0 : .55; } };
  return g;
}
export function shopFront(parent, x, z, ry, seed, o = {}) {
  const r = rng(seed * 41); const g = G(parent, x, 0, z, ry); const W = o.w || 10, H = o.h || 9 + r() * 10, D = 8;
  const col = o.color || ['#c9563c', '#e0b25a', '#5a8fc9', '#8ac0a0', '#d8d0c4', '#b47ac9'][(r() * 6) | 0];
  box(W, H, D, M(col, { map: tex(r() < .5 ? 'brick' : 'plaster', 2, H / 4) }), 0, H / 2, 0, g);
  const glass = new THREE.MeshStandardMaterial({ color: '#6f9cc8', roughness: .05, metalness: .6 });
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W - 2, 3.4), glass); sh.position.set(0, 2.2, D / 2 + .02); g.add(sh);
  box(W - .6, 1.0, 1.4, M(o.awning || ['#e8352e', '#2b7bf0', '#1fbf6a', '#f2c230'][(r() * 4) | 0]), 0, 4.6, D / 2 + .6, g).rotation.x = .25;
  if (o.sign) { const p = textPlane(W - 3, 1.2, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); fitText(c, [o.sign], w, h, { color: '#222', maxSize: 90 }); }); p.position.set(0, 5.9, D / 2 + .03); g.add(p); }
  const wins = []; for (let y = 8; y < H - 1.5; y += 3.4) for (let k = 0; k < 3; k++) { const w = windowUnit(g, 1.8, 2.2, (k - 1) * 3, y, D / 2 + .01, 0); wins.push(w.userData.glass); }
  g.userData.setMood = (mood) => { const rr = rng(seed); for (const gm of wins) { const on = mood === 'night' && rr() < .6; gm.emissive.set(on ? '#ffd28a' : '#000'); gm.emissiveIntensity = on ? 1.2 : 0; } glass.emissive.set(mood === 'night' ? '#ffe7b0' : '#000'); glass.emissiveIntensity = mood === 'night' ? .8 : 0; };
  return g;
}

// ------------------------------------------------------------------ street furniture
export function road(parent, len, w = 12, x = 0, z = 0, ry = 0, o = {}) {
  const g = G(parent, x, 0, z, ry);
  const a = mesh(new THREE.PlaneGeometry(len, w), M('#ffffff', { map: tex('asphalt', len / 12, w / 12), roughness: .9 }), false, true); a.rotation.x = -Math.PI / 2; a.position.y = .02; g.add(a);
  const ym = M('#f2c230', { roughness: .6 }); const wm = M('#f4f4f4', { roughness: .6 });
  if (o.center !== false) for (let k = -len / 2 + 2; k < len / 2; k += 6) box(3, .02, .28, ym, k, .04, 0, g);
  for (const s of [-1, 1]) box(len, .02, .22, wm, 0, .04, s * (w / 2 - .6), g);
  if (o.crosswalk) for (let k = -w / 2 + 1.2; k < w / 2 - 1; k += 1.6) box(.9, .02, 4, wm, o.crosswalk, .045, k + .4, g).rotation.y = Math.PI / 2;
  return g;
}
export function sidewalk(parent, len, w, x, z, ry = 0) { const g = G(parent, x, 0, z, ry); const s = box(len, .3, w, M('#ffffff', { map: tex('sidewalk', len / 3, w / 3) }), 0, .15, 0, g); s.castShadow = false; box(len, .34, .3, M('#c9c9c4'), 0, .17, -w / 2, g).castShadow = false; return g; }
export function streetLamp(parent, x, z, ry = 0, lights) {
  const g = G(parent, x, 0, z, ry); const pm = M('#2b2d31', { metalness: .6, roughness: .35 });
  cyl(.12, .18, 7, pm, 0, 3.5, 0, g, 10); const arm = box(2.2, .14, .14, pm, .9, 6.9, 0, g); void arm;
  const bm = new THREE.MeshStandardMaterial({ color: '#fff5d6', emissive: '#ffd27a', emissiveIntensity: .2 }); const head = box(1.1, .25, .6, pm, 1.9, 6.8, 0, g); void head; box(.9, .08, .45, bm, 1.9, 6.65, 0, g);
  const L = new THREE.PointLight('#ffcf80', 0, 22, 1.5); L.position.set(1.9, 6.2, 0); g.add(L); if (lights) lights.push({ L, bm });
  return g;
}
export function lampsMood(lights, mood) { for (const { L, bm } of lights) { L.intensity = mood === 'night' ? 60 : mood === 'sunset' || mood === 'dusk' ? 10 : 0; bm.emissiveIntensity = mood === 'night' ? 3 : mood === 'sunset' ? 1.2 : .2; } }
export function bench(parent, x, z, ry = 0) { const g = G(parent, x, 0, z, ry); const wm = M('#b57a45', { map: tex('wood') }); for (let i = 0; i < 3; i++) box(3, .14, .3, wm, 0, 1.0, -.3 + i * .32, g); for (let i = 0; i < 2; i++) box(3, .3, .1, wm, 0, 1.5 + i * .4, -.5, g); for (const s of [-1.3, 1.3]) { box(.14, 1.0, .9, M('#2b2d31'), s, .5, 0, g); box(.14, 1.0, .1, M('#2b2d31'), s, 1.6, -.5, g); } return g; }
export function fence(parent, len, x, z, ry = 0, o = {}) {
  const g = G(parent, x, 0, z, ry); const m = M(o.color || '#ffffff'); const n = Math.round(len / .7); const pg = []; for (let i = 0; i <= n; i++) { const b = new THREE.BoxGeometry(.32, 1.6, .12); const t = new THREE.ConeGeometry(.23, .32, 4); t.rotateY(Math.PI / 4); t.translate(0, .96, 0); const mg = mergeGeometries([b, t]); mg.translate(-len / 2 + i * len / n, .8, 0); pg.push(mg); }
  g.add(mesh(mergeGeometries(pg), m)); for (const y of [.45, 1.15]) box(len, .16, .08, m, 0, y, -.08, g); return g;
}
export function mailbox(parent, x, z, ry = 0, color = '#2f5fbf') { const g = G(parent, x, 0, z, ry); cyl(.08, .08, 1.6, M('#6b4425'), 0, .8, 0, g, 6); const b = rbox(.6, .6, 1.1, .25, M(color, { roughness: .35 })); b.position.y = 1.85; g.add(b); box(.06, .4, .1, M('#e8352e'), .33, 2.1, .2, g); return g; }
export function hydrant(parent, x, z) { const g = G(parent, x, 0, z); const m = M('#e8352e', { roughness: .35 }); cyl(.3, .35, 1.2, m, 0, .6, 0, g, 12); sph(.32, m, 0, 1.2, 0, g, 12); for (const s of [-1, 1]) { const n = cyl(.12, .12, .3, m, s * .35, .8, 0, g, 8); n.rotation.z = Math.PI / 2; } return g; }
export function trashCan(parent, x, z, color = '#3a7d44') { const g = G(parent, x, 0, z); cyl(.55, .48, 1.6, M(color, { roughness: .5 }), 0, .8, 0, g, 14); cyl(.6, .6, .15, M(shade(color, -.1)), 0, 1.65, 0, g, 14); return g; }
export function car(parent, x, z, ry = 0, color = '#e8352e', o = {}) {
  const c = G(parent, x, 0, z, ry); const bm = M(color, { roughness: .22, metalness: .35 });
  const body = rbox(5.2, 1.25, 2.4, .45, bm, 3); body.position.y = 1.05; c.add(body);
  const cab = rbox(3.0, 1.1, 2.2, .45, bm, 3); cab.position.set(-.3, 2.05, 0); c.add(cab);
  const gl = M('#1d2a3a', { roughness: .05, metalness: .8 }); for (const s of [-1, 1]) { const w = box(2.6, .75, .02, gl, -.3, 2.1, s * 1.11, c); void w; }
  const ws = box(.02, .8, 2.0, gl, 1.21, 2.05, 0, c); ws.rotation.z = -.35; const bw = box(.02, .75, 2.0, gl, -1.81, 2.05, 0, c); bw.rotation.z = .35;
  const tm = M('#1a1a1a', { roughness: .8 }), hm = M('#c9ccd2', { metalness: .9, roughness: .25 });
  for (const sx of [-1.65, 1.65]) for (const sz of [-1.12, 1.12]) { const w = cyl(.58, .58, .45, tm, sx, .58, sz, c, 18); w.rotation.x = Math.PI / 2; const hc = cyl(.3, .3, .47, hm, sx, .58, sz, c, 12); hc.rotation.x = Math.PI / 2; }
  for (const s of [-1, 1]) { box(.08, .3, .5, new THREE.MeshStandardMaterial({ color: '#fffbe0', emissive: '#fff3c0', emissiveIntensity: .4 }), 2.6, 1.15, s * .75, c); box(.08, .25, .45, new THREE.MeshStandardMaterial({ color: '#c0202a', emissive: '#a01010', emissiveIntensity: .3 }), -2.6, 1.2, s * .8, c); }
  box(.15, .3, 2.3, hm, 2.62, .65, 0, c); box(.15, .3, 2.3, hm, -2.62, .65, 0, c);
  if (o.police) { box(.8, .25, .5, emissiveMat('#ff2a2a'), -.3, 2.75, -.3, c); box(.8, .25, .5, emissiveMat('#2a6bff'), -.3, 2.75, .3, c); }
  blob(6.5, 3.4, c, 0, 0, .03, .9);
  return c;
}
const emissiveMat = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.5 });
export function trafficLight(parent, x, z, ry = 0) { const g = G(parent, x, 0, z, ry); cyl(.12, .14, 6, M('#2b2d31', { metalness: .6 }), 0, 3, 0, g, 8); box(.8, 2.2, .7, M('#2b2d31'), 0, 6.4, 0, g); ['#ff3030', '#ffc020', '#30e060'].forEach((c, i) => sph(.25, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i === 2 ? 1.6 : .1 }), 0, 7.1 - i * .7, .36, g, 10)); return g; }
export function umbrella(parent, x, z, color = '#ff5a5a', seed = 1) { const r = rng(seed); const g = G(parent, x, 0, z); cyl(.06, .06, 4, M('#eeeeee'), 0, 2, 0, g, 6); const cone = mesh(new THREE.ConeGeometry(2.4, 1.0, 12, 1, true), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .6, map: canvasTex(256, 64, (c, w, h) => { for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#ffffff' : color; c.fillRect(i * w / 12, 0, w / 12, h); } }) })); cone.position.y = 4.2; g.add(cone); g.rotation.z = (r() - .5) * .2; return g; }
export function towel(parent, x, z, ry, color = '#3fa9f5') { const p = mesh(new THREE.PlaneGeometry(1.8, 3.4), M(color, { map: canvasTex(64, 128, (c, w, h) => { c.fillStyle = color; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.8)'; for (let y = 8; y < h; y += 24) c.fillRect(0, y, w, 8); }) }), false, true); p.rotation.set(-Math.PI / 2, 0, ry); p.position.set(x, .04, z); parent.add(p); return p; }
export function signPost(parent, x, z, ry, text, o = {}) { const g = G(parent, x, 0, z, ry); for (const s of [-1, 1]) cyl(.1, .1, 3.6, M('#6b4425'), s * 1.6, 1.8, 0, g, 8); const p = textPlane(4, 1.8, (c, w, h) => { c.fillStyle = o.bg || '#2f7a3d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20); fitText(c, String(text).split('\n'), w, h, { color: o.color || '#ffffff', maxSize: 120 }); }); p.position.set(0, 3, .08); g.add(p); box(4.2, 2, .12, M('#6b4425'), 0, 3, 0, g); return g; }

// ------------------------------------------------------------------ ambient life (animated by update(t))
export function birds(parent, n = 7, seed = 1, o = {}) {
  const r = rng(seed); const g = G(parent); const wm = M(o.color || '#2a2a30', { side: THREE.DoubleSide, roughness: 1 }); const list = [];
  for (let i = 0; i < n; i++) { const b = G(g); const body = box(.25, .18, .6, wm, 0, 0, 0, b); void body; const wl = G(b, -.1, .05, 0), wr = G(b, .1, .05, 0); box(1.0, .04, .35, wm, -.5, 0, 0, wl); box(1.0, .04, .35, wm, .5, 0, 0, wr); b.scale.setScalar(o.scale || 1.6); list.push({ b, wl, wr, ph: r() * 6, off: new THREE.Vector3((r() - .5) * 14, (r() - .5) * 5, (r() - .5) * 10) }); }
  const c0 = new THREE.Vector3(...(o.center || [0, 34, -40])), R = o.radius || 60, sp = o.speed || .06;
  return { group: g, update(t) { for (const q of list) { const a = t * sp + seed; q.b.position.set(c0.x + Math.cos(a) * R + q.off.x, c0.y + q.off.y + Math.sin(t * 1.3 + q.ph) * .6, c0.z + Math.sin(a) * R * .35 + q.off.z); q.b.rotation.y = -a + Math.PI; const f = Math.sin(t * 14 + q.ph) * .7; q.wl.rotation.z = f; q.wr.rotation.z = -f; } } };
}
export function butterflies(parent, n = 5, seed = 2, area = [-8, 8, 0, 10]) {
  const r = rng(seed); const list = []; const cols = ['#ffd23f', '#ff6b9a', '#7fd0ff', '#ffffff', '#ff9a3c'];
  for (let i = 0; i < n; i++) { const b = G(parent); const m = M(cols[i % cols.length], { side: THREE.DoubleSide, emissive: cols[i % cols.length], emissiveIntensity: .15 }); const wl = G(b), wr = G(b); box(.35, .02, .3, m, -.18, 0, 0, wl); box(.35, .02, .3, m, .18, 0, 0, wr); list.push({ b, wl, wr, x: area[0] + r() * (area[1] - area[0]), z: area[2] + r() * (area[3] - area[2]), ph: r() * 6 }); }
  return { update(t) { for (const q of list) { q.b.position.set(q.x + Math.sin(t * .7 + q.ph) * 2, 1.2 + Math.sin(t * 2.3 + q.ph) * .5, q.z + Math.cos(t * .6 + q.ph) * 2); q.b.rotation.y = t * .7 + q.ph; const f = Math.sin(t * 22 + q.ph) * 1.1; q.wl.rotation.z = f; q.wr.rotation.z = -f; } } };
}
// floating dust / pollen motes that catch the light
export function motes(parent, n = 120, area = [-12, 12, 0, 8, -6, 14], seed = 4, color = '#fff6d8') {
  const r = rng(seed); const pos = new Float32Array(n * 3); const base = []; for (let i = 0; i < n; i++) base.push([area[0] + r() * (area[1] - area[0]), area[2] + r() * (area[3] - area[2]), area[4] + r() * (area[5] - area[4]), r() * 6]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const t0 = canvasTex(32, 32, (g, w, h) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: .12, map: t0, transparent: true, depthWrite: false, opacity: .8, blending: THREE.AdditiveBlending })); parent.add(pts);
  return { obj: pts, update(t) { for (let i = 0; i < n; i++) { const b = base[i]; pos[i * 3] = b[0] + Math.sin(t * .3 + b[3]) * .8; pos[i * 3 + 1] = b[1] + Math.sin(t * .5 + b[3] * 2) * .5; pos[i * 3 + 2] = b[2] + Math.cos(t * .25 + b[3]) * .8; } geo.attributes.position.needsUpdate = true; } };
}
// animated water surface (beach, pond, pool). returns { mesh, update }
export function water(parent, w, d, x = 0, z = 0, y = 0, o = {}) {
  const geo = new THREE.PlaneGeometry(w, d, Math.min(160, w / 2 | 0), Math.min(160, d / 2 | 0)); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: o.color || '#2fa8c8', roughness: .08, metalness: .25, map: tex('water', w / 30, d / 30), transparent: true, opacity: o.opacity ?? .92 });
  const m = mesh(geo, mat, false, true); m.position.set(x, y, z); parent.add(m);
  const p = geo.attributes.position; const base = Float32Array.from(p.array); const amp = o.amp ?? .25;
  return { mesh: m, update(t) { for (let i = 0; i < p.count; i++) { const X = base[i * 3], Z = base[i * 3 + 2]; p.array[i * 3 + 1] = amp * (Math.sin(X * .25 + t * 1.6) + .6 * Math.sin(Z * .31 - t * 1.2) + .3 * Math.sin((X + Z) * .7 + t * 2.4)); } p.needsUpdate = true; geo.computeVertexNormals(); mat.map.offset.set(t * .01, t * .006); } };
}
