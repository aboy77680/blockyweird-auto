// Props: hand-held items, animals and scene objects. makeProp(type, opts) -> { obj, update?(t) }
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, mesh, box, cyl, sph, textPlane, fitText, emissive } from './util.js';

const rb = (w, h, d, r, mat) => mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat);

export const PROPS = {
  bulb() { const g = new THREE.Group(); const gl = sph(.55, new THREE.MeshStandardMaterial({ color: '#fff3a0', emissive: '#ffd21f', emissiveIntensity: 2.4, roughness: .2 }), 0, .55, 0, g, 24); gl.scale.y = 1.08; gl.castShadow = false; cyl(.26, .32, .3, new THREE.MeshStandardMaterial({ color: '#fff3a0', emissive: '#ffd21f', emissiveIntensity: 1.5 }), 0, .02, 0, g, 16); for (let i = 0; i < 3; i++) cyl(.27, .27, .1, M('#9a9a9a', { metalness: .8, roughness: .3 }), 0, -.18 - i * .12, 0, g, 16); sph(.12, M('#555'), 0, -.52, 0, g, 10); return { obj: g }; },
  phone(o = {}) { const g = new THREE.Group(); box(.5, .9, .08, M('#111', { roughness: .3 }), 0, 0, 0, g); const s = new THREE.Mesh(new THREE.PlaneGeometry(.42, .8), emissive(o.color || '#4a8cff', 1.2)); s.position.z = .045; g.add(s); return { obj: g, hold: { pos: [0, -.1, .55], rot: [-1.3, 0, 0] } }; },
  book(o = {}) { const g = new THREE.Group(); box(.9, 1.2, .25, M(o.color || '#c0392b'), 0, 0, 0, g); box(.8, 1.12, .27, M('#f4f1e8'), .06, 0, 0, g); return { obj: g, hold: { pos: [0, 0, .6], rot: [-1.2, 0, 0] } }; },
  paper(o = {}) { const p = textPlane(.9, 1.2, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = o.color || '#e02525'; fitText(c, [o.text || 'TEST'], w, h * .4, { color: o.color || '#e02525', maxSize: 60 }); c.fillStyle = '#999'; for (let i = 0; i < 6; i++) c.fillRect(16, h * .42 + i * 22, w - 32, 6); }); const g = new THREE.Group(); g.add(p); p.material.side = THREE.DoubleSide; return { obj: g, hold: { pos: [0, 0, .55], rot: [-1.0, 0, 0] } }; },
  cup(o = {}) { const g = new THREE.Group(); cyl(.25, .2, .5, M(o.color || '#ffffff'), 0, 0, 0, g, 16); const h = mesh(new THREE.TorusGeometry(.14, .04, 8, 16), M(o.color || '#ffffff')); h.position.x = .28; g.add(h); return { obj: g, hold: { pos: [0, 0, .35], rot: [0, 0, 0] } }; },
  pizza() { const g = new THREE.Group(); const s = mesh(new THREE.CylinderGeometry(.9, .9, .08, 3, 1, false, 0, Math.PI / 3 * 1.0), M('#f2b53c')); g.add(s); for (let i = 0; i < 3; i++) sph(.09, M('#c0392b'), .25 + i * .15, .06, .15 + (i % 2) * .15, g, 8); return { obj: g, hold: { pos: [0, 0, .5], rot: [-1.4, 0, 0] } }; },
  trophy() { const g = new THREE.Group(); const gold = M('#f2c230', { metalness: .8, roughness: .25 }); cyl(.5, .25, .7, gold, 0, .9, 0, g, 20); cyl(.08, .08, .5, gold, 0, .35, 0, g, 8); box(.7, .2, .7, M('#3a2a1a'), 0, .05, 0, g); for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(.2, .05, 8, 16), gold); h.position.set(s * .55, .95, 0); h.rotation.y = Math.PI / 2; g.add(h); } return { obj: g, hold: { pos: [0, 0, .5], rot: [-1.57, 0, 0] } }; },
  money() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) box(1.0, .12, .5, M('#5cb85c'), 0, i * .13, 0, g); box(.2, .53, .52, M('#f4f1e8'), 0, .2, 0, g); return { obj: g, hold: { pos: [0, 0, .45], rot: [-1.4, 0, 0] } }; },
  gavel() { const g = new THREE.Group(); const h = cyl(.06, .06, 1.1, M('#5a3216'), 0, 0, .45, g, 8); h.rotation.x = Math.PI / 2; const hd = cyl(.2, .2, .7, M('#6e3d1a'), 0, 0, 1.0, g, 14); hd.rotation.z = Math.PI / 2; return { obj: g, hold: { pos: [0, .15, 0], rot: [0, 0, 0] } }; },
  mic() { const g = new THREE.Group(); cyl(.07, .05, .7, M('#222'), 0, 0, 0, g, 10); sph(.16, M('#999', { metalness: .8, roughness: .3 }), 0, .4, 0, g, 12); return { obj: g, hold: { pos: [0, 0, .3], rot: [-1.0, 0, 0] } }; },
  balloon(o = {}) { const g = new THREE.Group(); sph(.7, M(o.color || '#e8352e', { roughness: .2 }), 0, 3.2, 0, g, 18).scale.y = 1.2; cyl(.01, .01, 2.6, M('#eee'), 0, 1.4, 0, g, 4); return { obj: g, hold: { pos: [0, 0, 0], rot: [0, 0, 0] }, update(t) { g.rotation.z = .08 * Math.sin(t * 2); } }; },
  cake() { const g = new THREE.Group(); cyl(1.2, 1.2, .9, M('#f7c4d4'), 0, .45, 0, g, 28); cyl(1.22, 1.22, .18, M('#ffffff'), 0, .85, 0, g, 28); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; cyl(.05, .05, .4, M('#4a8cff'), Math.cos(a) * .7, 1.1, Math.sin(a) * .7, g, 6); sph(.07, emissive('#ffb020', 3), Math.cos(a) * .7, 1.36, Math.sin(a) * .7, g, 6); } return { obj: g }; },
  alarm() { const g = new THREE.Group(); box(.8, .55, .4, M('#e8352e', { roughness: .3 }), 0, .28, 0, g); const d = textPlane(.6, .3, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); fitText(c, ['7:00'], w, h, { color: '#ff4d4d', maxSize: 90 }); }, { emissiveI: 1.2 }); d.position.set(0, .28, .21); g.add(d); return { obj: g, update(t) { g.rotation.z = .06 * Math.sin(t * 60); } }; },
  laptop() { const g = new THREE.Group(); box(1.6, .08, 1.1, M('#bfc5cc', { metalness: .5 }), 0, 0, 0, g); const lid = new THREE.Group(); lid.position.set(0, .04, -.55); lid.rotation.x = -1.8; g.add(lid); box(1.6, 1.1, .06, M('#bfc5cc', { metalness: .5 }), 0, .55, 0, lid); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.45, .95), emissive('#4a8cff', 1)); s.position.set(0, .55, .04); lid.add(s); return { obj: g }; },
  sign(o = {}) { const g = new THREE.Group(); cyl(.1, .1, 3, M('#6b4425'), 0, 1.5, 0, g, 8); const p = textPlane(3.2, 1.6, (c, w, h) => { c.fillStyle = o.bg || '#fbf6ea'; c.fillRect(0, 0, w, h); c.strokeStyle = o.border || '#e1262c'; c.lineWidth = 18; c.strokeRect(9, 9, w - 18, h - 18); fitText(c, String(o.text || 'SIGN').split('\n'), w, h, { color: o.color || '#e1262c', maxSize: 120 }); }); p.position.y = 3.4; g.add(p); const b = p.clone(); b.rotation.y = Math.PI; b.position.z = -.02; g.add(b); return { obj: g }; },
  box(o = {}) { const g = new THREE.Group(); const b = rb(1.4, 1.2, 1.2, .08, M(o.color || '#c8a06a')); b.position.y = .6; g.add(b); box(1.42, .12, .3, M('#a07a40'), 0, 1.2, 0, g); return { obj: g }; },
  ball(o = {}) { const g = new THREE.Group(); sph(.5, M(o.color || '#f28c1c', { roughness: .5 }), 0, .5, 0, g, 18); return { obj: g }; },
  car(o = {}) { const c = new THREE.Group(); const bm = M(o.color || '#e8352e', { roughness: .3, metalness: .2 }); const body = rb(5, 1.3, 2.4, .3, bm); body.position.y = 1.15; c.add(body); const top = rb(2.8, 1.0, 2.2, .3, M('#9fd0ff', { roughness: .1, metalness: .3 })); top.position.set(-.3, 2.2, 0); c.add(top); const wheels = []; for (const sx of [-1.6, 1.6]) for (const sz of [-1.15, 1.15]) { const w = cyl(.55, .55, .4, M('#1c1c1c'), sx, .55, sz, c, 16); w.rotation.x = Math.PI / 2; wheels.push(w); } for (const sz of [-.8, .8]) sph(.18, emissive('#fff6c8', 1.5), 2.5, 1.3, sz, c, 8); return { obj: c, update(t) { wheels.forEach(w => (w.rotation.y = t * 8)); }, faceAxis: 'x' }; },
  chicken(o = {}) { const g = new THREE.Group(); const wm = M(o.color || '#ffffff'); const body = rb(1.0, .9, 1.3, .3, wm); body.position.y = 1.0; g.add(body); const head = new THREE.Group(); head.position.set(0, 1.65, .5); g.add(head); head.add(rb(.6, .7, .6, .2, wm)); const beak = box(.25, .18, .3, M('#f2a01c'), 0, 0, .4, head); void beak; box(.12, .3, .45, M('#e8352e'), 0, .45, 0, head); box(.15, .25, .1, M('#e8352e'), 0, -.25, .32, head); for (const s of [-1, 1]) { box(.08, .12, .05, M('#111'), s * .22, .1, .3, head); box(.08, .7, .08, M('#f2a01c'), s * .25, .35, 0, g); } const tail = box(.7, .6, .2, wm, 0, 1.3, -.65, g); tail.rotation.x = -.5; return { obj: g, update(t) { const k = Math.max(0, Math.sin(t * 4)) ** 8; head.rotation.x = .9 * k; head.position.z = .5 + .2 * k; } }; },
  rooster(o = {}) { const p = PROPS.chicken({ color: o.color || '#8a3a1e' }); return p; },
  dog(o = {}) { const g = new THREE.Group(); const c = M(o.color || '#c8894a'); const body = rb(1.0, .9, 2.0, .3, c); body.position.y = 1.1; g.add(body); const head = new THREE.Group(); head.position.set(0, 1.8, 1.1); g.add(head); head.add(rb(.9, .8, .8, .25, c)); box(.5, .35, .4, M('#e8c49a'), 0, -.15, .5, head); sph(.1, M('#111'), 0, 0, .72, head, 8); for (const s of [-1, 1]) { const e = rb(.22, .55, .3, .08, M('#8a5a2b')); e.position.set(s * .48, .1, -.05); e.rotation.z = s * .3; head.add(e); box(.1, .12, .05, M('#111'), s * .2, .15, .41, head); } const legs = []; for (const sx of [-.32, .32]) for (const sz of [-.7, .7]) { const l = box(.28, .8, .28, c, sx, .4, sz, g); legs.push(l); } const tail = box(.15, .15, .7, c, 0, 1.45, -1.2, g); tail.rotation.x = .6; return { obj: g, update(t) { tail.rotation.y = .6 * Math.sin(t * 14); head.rotation.z = .05 * Math.sin(t * 3); } }; },
  cat(o = {}) { const g = new THREE.Group(); const c = M(o.color || '#f28c1c'); const body = rb(.8, .7, 1.6, .25, c); body.position.y = .8; g.add(body); const head = new THREE.Group(); head.position.set(0, 1.3, .85); g.add(head); head.add(rb(.75, .65, .6, .2, c)); for (const s of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(.16, .32, 4), c); e.position.set(s * .25, .42, 0); head.add(e); box(.1, .14, .05, M('#2a8a2a'), s * .16, .05, .31, head); } for (const sx of [-.25, .25]) for (const sz of [-.55, .55]) box(.2, .5, .2, c, sx, .25, sz, g); const tail = box(.12, .12, .9, c, 0, 1.2, -1.0, g); tail.rotation.x = -.8; return { obj: g, update(t) { tail.rotation.z = .4 * Math.sin(t * 3); } }; },
  tv(o = {}) { const g = new THREE.Group(); box(3, 1.9, .2, M('#111'), 0, 0, 0, g); const s = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.7), emissive(o.color || '#3a6fd8', 1)); s.position.z = .11; g.add(s); return { obj: g }; },
  table(o = {}) { const g = new THREE.Group(); box(3.2, .2, 2, M(o.color || '#a0623a'), 0, 2.6, 0, g); for (const sx of [-1.4, 1.4]) for (const sz of [-.8, .8]) box(.16, 2.6, .16, M('#5a3a24'), sx, 1.3, sz, g); return { obj: g }; },
  chair(o = {}) { const g = new THREE.Group(); const wm = M(o.color || '#a0623a'); box(1.8, .16, 1.5, wm, 0, 1.3, 0, g); box(1.8, 1.6, .14, wm, 0, 2.3, -.75, g); for (const sx of [-.8, .8]) for (const sz of [-.65, .65]) box(.1, 1.3, .1, M('#3a3d44'), sx, .65, sz, g); return { obj: g }; },
  podium() { const l = new THREE.Group(); const wm = M('#a0623a'); box(2.6, 2.8, 1.1, wm, 0, 1.4, 0, l); const tp = box(2.9, .18, 1.5, wm, 0, 2.9, -.1, l); tp.rotation.x = -.18; return { obj: l }; },
  bed(o = {}) { const g = new THREE.Group(); box(3.6, 1.2, 6.6, M('#a0623a'), 0, .6, 0, g); box(3.4, .5, 6.2, M('#ffffff'), 0, 1.45, 0, g); const bl = rb(3.6, .3, 4.0, .12, M(o.color || '#3a5fd8')); bl.position.set(0, 1.78, 1.0); g.add(bl); return { obj: g }; },
  tree(o = {}) { const g = new THREE.Group(); cyl(.3, .4, 2.4, M('#6b4425'), 0, 1.2, 0, g, 8); for (let i = 0; i < 4; i++) sph(1.4, M(o.color || '#3f9e3a', { flatShading: true }), (i % 2 - .5) * 1.2, 3.6 + (i >> 1) * .9, (i % 3 - 1) * .6, g, 8); return { obj: g }; },
  rock() { const g = new THREE.Group(); const s = sph(1, M('#8d9097', { flatShading: true }), 0, .5, 0, g, 6); s.scale.set(1.2, .7, 1); return { obj: g }; },
  sword() { const g = new THREE.Group(); box(.12, 2.0, .04, M('#d9dde2', { metalness: .9, roughness: .2 }), 0, 1.2, 0, g); box(.6, .1, .12, M('#f2c230', { metalness: .7 }), 0, .2, 0, g); cyl(.06, .06, .4, M('#5a3216'), 0, 0, 0, g, 8); return { obj: g, hold: { pos: [0, -.1, .2], rot: [-1.57, 0, 0] } }; },
};
export const GLB_ASSETS = {};
PROPS.glb = (o = {}) => {
  const src = GLB_ASSETS[o.asset];
  if (!src) {
    if (o.fallback && PROPS[o.fallback]) return PROPS[o.fallback](o);
    return null;
  }
  const root = new THREE.Group();
  const clone = src.clone(true);
  const bb = new THREE.Box3().setFromObject(clone);
  if (!bb.isEmpty()) {
    const cx = (bb.min.x + bb.max.x) * 0.5;
    const cz = (bb.min.z + bb.max.z) * 0.5;
    clone.position.set(-cx, -bb.min.y, -cz);
  }
  root.add(clone);
  return { obj: root, hold: { pos: [0, 0, .35], rot: [0, 0, 0] } };
};
export const PROP_NAMES = Object.keys(PROPS);
export function makeProp(type, o = {}) {
  const f = PROPS[type]; if (!f) return null;
  const p = f(o); p.obj.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  if (o.scale) p.obj.scale.setScalar(o.scale);
  return p;
}
