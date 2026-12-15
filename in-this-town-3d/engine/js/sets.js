// Set library. Every set is built around the origin with "front" = +z (where the camera usually is).
// build(opts) returns { group, spots, interior, walkZones, crowd, setMood(mood), update(t), autoWalkers, ambience(mood), defaultMood }.
// spots: { name: { pos:[x,y,z], yaw:deg, seat?:h, bed?:h } } — yaw 0 means facing +z (toward camera).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, MT, mesh, box, cyl, sph, tex, rng, canvasTex, textPlane, fitText, emissive, shade, blob } from './util.js';
import * as WK from './world.js';
const { tree, pine, palm, bush, hedge, rock, grassField, ground, backdrop, house, shopFront, road, sidewalk, streetLamp, lampsMood, bench, fence, mailbox, hydrant, trashCan, car, trafficLight, umbrella, towel, signPost, birds, butterflies, motes, water, rbox, windowUnit } = WK;

const skyTex = {
  day: canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3f8cf2'); gr.addColorStop(1, '#cfe9ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.95)'; for (const [x, y, r] of [[60, 80, 26], [90, 74, 32], [120, 84, 24], [180, 150, 20], [205, 146, 26]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.fillStyle = '#7cc46a'; g.fillRect(0, h * .78, w, h * .22); g.fillStyle = '#4f9a40'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 32, h * .78, 22, 0, 7); g.fill(); } }),
  sunset: canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6a4bb0'); gr.addColorStop(.6, '#ff8a5c'); gr.addColorStop(1, '#ffd27a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }),
  night: canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#050a1e'); gr.addColorStop(1, '#1b2a5c'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const r = rng(3); g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) g.fillRect(r() * w, r() * h * .8, 2, 2); g.fillStyle = '#f4f1d0'; g.beginPath(); g.arc(190, 60, 22, 0, 7); g.fill(); }),
};
skyTex.golden = skyTex.sunset; skyTex.dusk = skyTex.sunset; skyTex.dark = skyTex.night; skyTex.overcast = skyTex.day; skyTex.storm = skyTex.night;
const OUT = (mood) => (mood === 'night' || mood === 'dark' ? 'crickets' : mood === 'storm' ? 'rain' : 'birds');
// soft light shafts (forest, interiors with windows)
function lightShafts(parent, list, color = '#fff2c8', op = .12) { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); for (const [x, z, rx, rz, h] of list) { const s = mesh(new THREE.CylinderGeometry(.6, 2.6, h || 30, 12, 1, true), m, false, false); s.position.set(x, (h || 30) / 2, z); s.rotation.set(rx || 0, 0, rz || 0); parent.add(s); } return m; }
function windowPane(w, h, parent, x, y, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const mat = new THREE.MeshStandardMaterial({ map: skyTex.day, emissive: '#ffffff', emissiveMap: skyTex.day, emissiveIntensity: .9 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); g.add(p);
  const fm = M('#f4f4f4');
  box(w + .3, .18, .2, fm, 0, h / 2, .05, g); box(w + .3, .18, .2, fm, 0, -h / 2, .05, g); box(.18, h, .2, fm, -w / 2, 0, .05, g); box(.18, h, .2, fm, w / 2, 0, .05, g); box(.1, h, .12, fm, 0, 0, .05, g); box(w, .1, .12, fm, 0, 0, .05, g);
  box(w + .6, .14, .5, fm, 0, -h / 2 - .1, .2, g);
  g.traverse(m => { if (m.isMesh) m.castShadow = false; });
  return (mood) => { mat.map = mat.emissiveMap = skyTex[mood] || skyTex.day; mat.emissiveIntensity = mood === 'night' ? .7 : 1.0; mat.needsUpdate = true; };
}
function room(g, { w = 18, d = 14, h = 7, wall = '#ece0b0', low = '#2f6ed8', floor = 'planks', floorRep = 4, ceiling = true, front = true, ext = 9 }) {
  // the room continues `ext` units toward the camera side (+z) so cameras have space for full shots without a fisheye lens
  const D = d + ext, cz = ext / 2;
  g.userData.bounds = { x: [-w / 2 + .5, w / 2 - .5], y: [.6, h - .5], z: [-d / 2 + .5, d / 2 + ext - .5] };
  const fl = mesh(new THREE.PlaneGeometry(w, D), M('#ffffff', { map: tex(floor, floorRep, floorRep * D / d), roughness: .7 }), false, true); fl.rotation.x = -Math.PI / 2; fl.position.z = cz; g.add(fl);
  const up = MT(wall, 'plaster', 2, { roughness: .9 }), lo = M(low, { roughness: .7 });
  const wallAt = (W, x, z, ry) => { const u = mesh(new THREE.PlaneGeometry(W, h - 2), up, false, true); u.position.set(x, 2 + (h - 2) / 2, z); u.rotation.y = ry; g.add(u); const l = mesh(new THREE.PlaneGeometry(W, 2), lo, false, true); l.position.set(x, 1, z); l.rotation.y = ry; g.add(l); };
  wallAt(w, 0, -d / 2, 0); wallAt(D, -w / 2, cz, Math.PI / 2); wallAt(D, w / 2, cz, -Math.PI / 2); if (front) wallAt(w, 0, d / 2 + ext, Math.PI);
  if (ceiling) { const c = mesh(new THREE.PlaneGeometry(w, D), M('#f4f2ec', { emissive: '#d8d4c8', emissiveIntensity: .45 }), false, false); c.rotation.x = Math.PI / 2; c.position.set(0, h, cz); g.add(c); }
  return { up, lo };
}
function ceilingPanels(g, positions, y = 6.95) { const pm = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.4 }); for (const [x, z] of positions) { const p = new THREE.Mesh(new THREE.BoxGeometry(2.6, .08, .6), pm); p.position.set(x, y, z); g.add(p); } return pm; }
function interiorLights(g, spots) { const ls = spots.map(([x, y, z]) => { const L = new THREE.PointLight('#fff4e0', 40, 40, 1.4); L.position.set(x, y, z); g.add(L); return L; }); return ls; }
function poster(g, x, y, z, ry, w, h, draw) { const p = textPlane(w, h, draw); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); return p; }
function plant(g, x, z, s = 1) { const p = new THREE.Group(); p.position.set(x, 0, z); p.scale.setScalar(s); g.add(p); cyl(.5, .4, .9, M('#c0603a'), 0, .45, 0, p, 14); for (let i = 0; i < 6; i++) { const l = box(.3, 1.6, .08, M('#3f9e3a'), 0, 1.4, 0, p); l.rotation.set(Math.cos(i) * .5, i, Math.sin(i) * .5); } }
function desk(g, x, z, yaw = 0, { chair = true } = {}) { const d = new THREE.Group(); d.position.set(x, 0, z); d.rotation.y = yaw; g.add(d); const wm = M('#ffffff', { map: tex('wood') }), mm = M('#3a3d44', { metalness: .6, roughness: .35 }); box(2.4, .16, 1.4, wm, 0, 2.62, 1.45, d); for (const sx of [-1, 1]) box(.12, 2.6, .12, mm, sx * 1.05, 1.3, 1.45, d); if (chair) { box(1.8, .16, 1.5, wm, 0, 1.3, 0, d); box(1.8, 1.6, .14, wm, 0, 2.3, -.75, d); for (const sx of [-.8, .8]) for (const sz of [-.65, .65]) box(.1, 1.3, .1, mm, sx, .65, sz, d); } return d; }

export const SETS = {
  // ------------------------------------------------------------------ residential street (the default "town")
  suburb(opts = {}) {
    const g = new THREE.Group(); const lights = []; const moodFns = []; const anim = [];
    ground(g, 900, 900, MT('#ffffff', 'grass', 120), 0, 0, -.02);
    ground(g, 140, 17, MT('#ffffff', 'lawn', 14, {}, 2), 0, -4.5, .005);
    road(g, 220, 12, 0, 11, 0, { crosswalk: opts.crosswalk ?? 22 });
    sidewalk(g, 220, 3.4, 0, 3.4); sidewalk(g, 220, 3.4, 0, 18.6, Math.PI);
    const cols = ['#f6e7c8', '#cfe3f2', '#f4d0d6', '#d8ecd0', '#fff4c9', '#e8dcf4'];
    [-44, -29, -14.5, 0, 14.5, 29, 44].forEach((x, i) => { const hs = house(g, x, -11, 0, 11 + i, { doorX: x === 0 ? 0 : undefined, color: x === 0 ? (opts.color || '#cfe3f2') : cols[(i + 2) % cols.length], garage: i % 3 === 1 }); moodFns.push(hs.userData.setMood); });
    [-36, -18, 0, 18, 36].forEach((x, i) => { const hs = house(g, x, 33, Math.PI, 40 + i, { color: cols[i % cols.length] }); moodFns.push(hs.userData.setMood); });
    for (const x of [-37, -22, -7.2, 7.2, 22, 37]) tree(g, x, -1.5, 1.05, Math.round(x * 3 + 99));
    for (const x of [-27, -9, 9, 27]) tree(g, x, 23, 1.1, Math.round(x + 400));
    for (const x of [-50, -40, -30, 30, 40, 50]) tree(g, x, -26, 1.4, Math.round(x + 700));
    fence(g, 10, -14.5, 1.3); fence(g, 10, 14.5, 1.3); hedge(g, -29, 1.2, 9); hedge(g, 29, 1.2, 9);
    mailbox(g, 2.6, 1.8, 0, '#2f5fbf'); mailbox(g, -11.8, 1.8, 0, '#c0392b'); mailbox(g, 17.2, 1.8, 0, '#3a7d44');
    for (const x of [-4.5, 4.5]) { bush(g, x, -4, 1, x > 0 ? 3 : 4); bush(g, x * 1.6, -4.6, .8, 9); }
    for (const x of [-33, -11, 11, 33]) streetLamp(g, x, 5, Math.PI / 2 * 0 + (x > 0 ? 0 : 0), lights);
    hydrant(g, -6.5, 4.3); trashCan(g, 8.6, 1.9, '#3a7d44');
    car(g, -16, 7.6, 0, opts.car1 || '#e8352e'); car(g, 21, 14.4, Math.PI, opts.car2 || '#2b7bf0'); car(g, 30, 7.6, 0, '#f2f2f2');
    grassField(g, [[-60, 60, -9, 1.5], [-60, 60, 20.5, 28]], { n: 4200, seed: 3, skip: [[-6, 6, -6, -3.5]] });
    backdrop(g, { seed: 21 });
    const bd = birds(g, 8, 3, { center: [0, 30, -30], radius: 70 }); const bf = butterflies(g, 5, 2, [-10, 10, -4, 2]); anim.push(bd, bf);
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, .3, 3.6] }, sidewalk: { pos: [0, .3, 3.6] }, sidewalk2: { pos: [5, .3, 3.6] }, lawn: { pos: [0, 0, -1] }, door: { pos: [0, .5, -4.2] }, porch: { pos: [0, .5, -3.2] }, mailbox: { pos: [2.6, .3, 3.2], yaw: -20 }, road: { pos: [0, 0, 9] }, crosswalk: { pos: [22, 0, 11], yaw: 180 }, far: { pos: [0, .3, 18.6], yaw: 180 }, left: { pos: [-6, .3, 3.6], yaw: 90 }, right: { pos: [6, .3, 3.6], yaw: -90 }, car: { pos: [-16, 0, 9.4] } },
      walkZones: [{ x: [-40, 40], z: [2.6, 4.4], y: .3 }, { x: [-40, 40], z: [17.8, 19.4], y: .3 }], autoWalkers: 5, crowd: { center: [0, .3, 9], yaw: 180 },
      setMood(m) { lampsMood(lights, m); moodFns.forEach(f => f(m)); }, update(t) { anim.forEach(a => a.update(t)); }, ambience: OUT,
    };
  },

  // ------------------------------------------------------------------ park: lawn, path, pond, playground, flowers
  park(opts = {}) {
    const g = new THREE.Group(); const lights = []; const anim = [];
    ground(g, 900, 900, MT('#ffffff', 'grass', 110));
    const path = mesh(new THREE.RingGeometry(9, 12.5, 64), MT('#ffffff', 'cobble', 1), false, true); path.rotation.x = -Math.PI / 2; path.position.y = .02; g.add(path);
    const pathT = mesh(new THREE.PlaneGeometry(3.5, 40), MT('#ffffff', 'cobble', 1, {}, 10), false, true); pathT.rotation.x = -Math.PI / 2; pathT.position.set(0, .025, 30); g.add(pathT);
    const pond = water(g, 18, 12, -17, -14, .15, { color: '#3fa0c8', amp: .05 }); anim.push(pond); const rim = mesh(new THREE.TorusGeometry(1, .12, 6, 40), M('#9a9da3')); rim.rotation.x = Math.PI / 2; rim.scale.set(9.3, 6.3, 1); rim.position.set(-17, .1, -14); g.add(rim);
    const bowl = mesh(new THREE.CircleGeometry(1, 40), M('#2f6a5a')); bowl.rotation.x = -Math.PI / 2; bowl.scale.set(9.2, 6.2, 1); bowl.position.set(-17, .05, -14); g.add(bowl);
    // fountain statue in the middle
    cyl(3.2, 3.4, .9, MT('#ffffff', 'stone', 2), 0, .45, 0, g, 32); const fw = water(g, 5.6, 5.6, 0, 0, .85, { amp: .03 }); fw.mesh.scale.set(1, 1, 1); anim.push(fw); cyl(.5, .7, 2.6, MT('#ffffff', 'stone'), 0, 1.6, 0, g, 16); sph(.8, M('#f2c230', { metalness: .6, roughness: .3 }), 0, 3.4, 0, g, 18);
    // playground
    const pg = new THREE.Group(); pg.position.set(17, 0, -10); g.add(pg); const sand = mesh(new THREE.CircleGeometry(8, 32), MT('#ffffff', 'sand', 2), false, true); sand.rotation.x = -Math.PI / 2; sand.position.y = .03; pg.add(sand);
    const pr = M('#e8352e', { roughness: .4 }), py = M('#f2c230', { roughness: .4 }), pb = M('#2b7bf0', { roughness: .4 });
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) cyl(.15, .15, 5, pb, x, 2.5, z, pg, 8); box(4.6, .3, 4.6, py, 0, 3, 0, pg); const roof = mesh(new THREE.ConeGeometry(3.4, 2, 4), pr); roof.position.y = 6; roof.rotation.y = Math.PI / 4; pg.add(roof);
    const slide = box(1.6, .2, 6, py, 0, 1.6, 4.7, pg); slide.rotation.x = .55;
    const sw = new THREE.Group(); sw.position.set(-6, 0, 1); pg.add(sw); for (const s of [-1, 1]) { const l = cyl(.12, .12, 5.4, pr, s * 2.5, 2.5, 0, sw, 8); l.rotation.z = s * .12; } box(5.4, .2, .2, pr, 0, 5.1, 0, sw); for (const s of [-1, 1]) { box(.04, 3, .04, M('#444'), s * .9, 3.5, 0, sw); box(1.0, .12, .5, M('#222'), s * .9, 2, 0, sw); }
    for (const [x, z, r] of [[-8, -3, .5], [8, -3, -.5], [-11, 6, 1.2], [11, 6, -1.2]]) bench(g, x, z, r);
    for (const [x, z] of [[-12, -4], [12, -4], [-9, 9], [9, 9]]) streetLamp(g, x * 1.08, z * 1.08, Math.atan2(-x, -z), lights);
    const tr = rng(4); for (let i = 0; i < 22; i++) { const a = tr() * Math.PI * 2, d = 20 + tr() * 30; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 8 && Math.abs(x) < 14) continue; if (Math.hypot(x - 17, z + 10) < 10 || Math.hypot(x + 17, z + 14) < 11) continue; tree(g, x, z, .95 + tr() * .5, i + 50); }
    for (const [x, z] of [[-5, -7], [5, -7], [-7, 5], [7, 5]]) for (let k = 0; k < 3; k++) bush(g, x + k * .9 - .9, z, .7, k + x * 3, ['#4aa53a', '#5cb83f', '#3f9a35'][k]);
    grassField(g, [[-45, 45, -40, 45]], { n: 5200, seed: 5, flowers: .14, skip: [[-13, 13, -13, 13], [-27, -7, -21, -7], [9, 25, -18, -2], [-2, 2, 12, 50]] });
    backdrop(g, { seed: 41 });
    anim.push(birds(g, 9, 5, { center: [0, 32, -40] }), butterflies(g, 7, 6, [-10, 10, -8, 8]), motes(g, 80, [-14, 14, .5, 6, -8, 12]));
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, 0, 10.8] }, path: { pos: [0, 0, 10.8] }, fountain: { pos: [0, 0, 4.4] }, bench: { pos: [-11, 0, 6], yaw: 90 - 69, seat: 1.15 }, bench2: { pos: [8, 0, -3], yaw: 180 + 29, seat: 1.15 }, pond: { pos: [-11, 0, -6], yaw: -150 }, playground: { pos: [14, 0, -3], yaw: -30 }, slide: { pos: [17, 0, -3.5] }, tree: { pos: [9, 0, 16] }, lawn: { pos: [-5, 0, 18] }, far: { pos: [0, 0, 30], yaw: 180 } },
      walkZones: [{ x: [-30, 30], z: [11.5, 12.5] }, { x: [-25, 25], z: [-12, -11] }], autoWalkers: 6, crowd: { center: [0, 0, 16], yaw: 180 },
      setMood(m) { lampsMood(lights, m); }, update(t) { anim.forEach(a => a.update(t)); }, ambience: OUT,
    };
  },

  // ------------------------------------------------------------------ downtown: shops, crosswalk, traffic lights, cars
  downtown(opts = {}) {
    const g = new THREE.Group(); const lights = []; const moodFns = []; const anim = [];
    ground(g, 900, 900, MT('#ffffff', 'concrete', 120));
    road(g, 260, 14, 0, 12, 0, { crosswalk: 14 }); sidewalk(g, 260, 5, 0, 2.5); sidewalk(g, 260, 5, 0, 21.5, Math.PI);
    const names = opts.shops || ['BAKERY', 'TOYS', 'PIZZA', 'BANK', 'CAFE', 'GAMES', 'BOOKS', 'ICE CREAM'];
    for (let i = 0; i < 9; i++) { const s = shopFront(g, -48 + i * 12, -4, 0, 70 + i, { w: 11.6, sign: names[i % names.length] }); moodFns.push(s.userData.setMood); }
    for (let i = 0; i < 9; i++) { const s = shopFront(g, -48 + i * 12, 28, Math.PI, 90 + i, { w: 11.6, h: 18 + (i % 3) * 8 }); moodFns.push(s.userData.setMood); }
    for (const x of [-30, -10, 10, 30]) streetLamp(g, x, 4.4, 0, lights);
    for (const x of [-20, 0, 20]) tree(g, x + 5, 1.8, .8, x + 300);
    trafficLight(g, 7.5, 4.6, 0); trafficLight(g, 20.5, 19.4, Math.PI); hydrant(g, -3, 4.2); trashCan(g, 3.5, 4.0, '#2f5f8a'); bench(g, -14, 1.4, 0);
    car(g, -22, 8.3, 0, '#e8352e'); car(g, -6, 8.3, 0, '#f2c230'); car(g, 30, 15.7, Math.PI, '#2b7bf0'); car(g, 42, 8.3, 0, '#3a7d44');
    const busy = []; for (let i = 0; i < 3; i++) busy.push({ c: car(g, 0, 0, 0, ['#ffffff', '#8e44d6', '#16a3a3'][i]), sp: 9 + i * 3, ph: i * 60, z: i % 2 ? 15.7 : 8.3, dir: i % 2 ? -1 : 1 });
    anim.push({ update(t) { for (const b of busy) { const x = ((b.ph + t * b.sp) % 240) - 120; b.c.position.set(b.dir * x, 0, b.z); b.c.rotation.y = b.dir > 0 ? 0 : Math.PI; } } });
    anim.push(birds(g, 6, 7, { center: [0, 45, -30], radius: 70 }));
    backdrop(g, { seed: 61, trees: false });
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, .3, 2.2] }, sidewalk: { pos: [0, .3, 2.2] }, door: { pos: [0, .3, 0.4] }, shop: { pos: [-12, .3, 0.6] }, crosswalk: { pos: [14, 0, 10], yaw: 180 }, road: { pos: [0, 0, 12] }, corner: { pos: [8, .3, 3.2], yaw: -30 }, far: { pos: [0, .3, 21.5], yaw: 180 }, bench: { pos: [-14, .3, 1.3], seat: 1.15 } },
      walkZones: [{ x: [-45, 45], z: [1.2, 4.2], y: .3 }, { x: [-45, 45], z: [20, 23], y: .3 }], autoWalkers: 8, crowd: { center: [0, .3, 3], yaw: 0 },
      setMood(m) { lampsMood(lights, m); moodFns.forEach(f => f(m)); }, update(t) { anim.forEach(a => a.update(t)); }, ambience: (m) => (m === 'night' ? 'city_night' : 'city'),
    };
  },

  // ------------------------------------------------------------------ town square with fountain (stage option for speeches)
  plaza(opts = {}) {
    const g = new THREE.Group(); const lights = []; const moodFns = []; const anim = [];
    ground(g, 900, 900, MT('#ffffff', 'grass', 110));
    const sq = mesh(new THREE.CircleGeometry(30, 64), MT('#ffffff', 'cobble', 9), false, true); sq.rotation.x = -Math.PI / 2; sq.position.y = .02; g.add(sq);
    const st = MT('#ffffff', 'stone', 3);
    cyl(4.6, 4.8, 1.1, st, 0, .55, 0, g, 48); const fw = water(g, 8.4, 8.4, 0, 0, 1.0, { amp: .03 }); anim.push(fw);
    cyl(1.3, 1.7, 1.8, st, 0, 1.9, 0, g, 32); cyl(2.3, 1.3, .5, st, 0, 3.0, 0, g, 32); cyl(.35, .5, 1.3, st, 0, 3.9, 0, g, 16); cyl(1.0, .45, .35, st, 0, 4.6, 0, g, 24);
    const drops = []; const dg = new THREE.BufferGeometry(); const N = 600; const dp = new Float32Array(N * 3); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const pts = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#e6f4ff', size: .16, transparent: true, opacity: .9 })); g.add(pts); const dr = rng(9); for (let i = 0; i < N; i++) drops.push([dr() * Math.PI * 2, dr()]);
    anim.push({ update(t) { for (let i = 0; i < N; i++) { const [a, ph] = drops[i]; const s = (ph + t * .6) % 1; const d = .3 + 3.2 * s; dp[i * 3] = Math.cos(a) * d; dp[i * 3 + 1] = 4.9 + 4 * 2.2 * s * (1 - s) - 3.8 * s; dp[i * 3 + 2] = Math.sin(a) * d; } dg.attributes.position.needsUpdate = true; } });
    const names = ['TOWN HALL', 'CAFE', 'BAKERY', 'SHOP', 'BANK', 'FLOWERS'];
    for (let i = 0; i < 10; i++) { const a = Math.PI + .25 + i / 9 * (Math.PI - .5); const s = shopFront(g, Math.cos(a) * 34, Math.sin(a) * 34, -a - Math.PI / 2, 120 + i, { w: 11, sign: names[i % names.length] }); moodFns.push(s.userData.setMood); }
    for (const a of [-2.4, -1.6, -.8, 0, .8, 1.6, 2.4, 3.14]) streetLamp(g, Math.cos(a) * 11, Math.sin(a) * 11, -a, lights);
    for (const a of [-2, -1.2, 0, 1.2, 2, 2.8]) bench(g, Math.cos(a) * 8, Math.sin(a) * 8, -a + Math.PI / 2);
    for (const a of [-2.7, -1.9, -.4, .4, 1.9, 2.7]) { tree(g, Math.cos(a) * 22, Math.sin(a) * 22, 1, Math.round(a * 50 + 900)); for (let k = 0; k < 2; k++) bush(g, Math.cos(a + .15 * (k ? 1 : -1)) * 19, Math.sin(a + .15 * (k ? 1 : -1)) * 19, .8, k + a * 9); }
    grassField(g, [[-70, 70, -70, 70]], { n: 3500, seed: 8, skip: [[-31, 31, -31, 31]] });
    if (opts.stage) { box(10, .7, 4.4, st, 0, .35, 7.4, g); const l = new THREE.Group(); l.position.set(0, .7, 8.8); g.add(l); const wm = MT('#ffffff', 'wood'); box(2.6, 2.8, 1.1, wm, 0, 1.4, 0, l); const tp = box(2.9, .18, 1.5, wm, 0, 2.9, -.1, l); tp.rotation.x = -.18; const mic = cyl(.04, .04, .9, M('#222'), .5, 3.3, -.3, l, 8); mic.rotation.x = -.5; sph(.13, M('#999', { metalness: .8, roughness: .3 }), .5, 3.72, -.52, l, 12); const seal = textPlane(1.1, 1.1, (c, w, h) => { c.fillStyle = '#f2c230'; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 2, 0, 7); c.fill(); c.fillStyle = '#b8860b'; c.beginPath(); c.arc(w / 2, h / 2, w * .38, 0, 7); c.fill(); fitText(c, ['★'], w, h, { color: '#fff3c0', maxSize: 150 }); }); seal.position.set(0, 1.8, .56); l.add(seal); for (const s of [-1, 1]) { cyl(.08, .08, 5, M('#ddd'), s * 4.6, 2.5 + .7, 9.4, g, 6); const fl = mesh(new THREE.PlaneGeometry(1.6, 1), M(s > 0 ? '#e8352e' : '#2b7bf0', { side: THREE.DoubleSide })); fl.position.set(s * 4.6 + .8, 5.2, 9.4); g.add(fl); } }
    backdrop(g, { seed: 13 });
    anim.push(birds(g, 9, 9, { center: [0, 30, -20] }), motes(g, 60, [-12, 12, .5, 6, -4, 14]));
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, 0, 8] }, front: { pos: [0, 0, 9.5] }, left: { pos: [-5, 0, 8], yaw: 30 }, right: { pos: [5, 0, 8], yaw: -30 }, fountain: { pos: [0, 0, 5.4] }, bench: { pos: [0, 0, 8.2], yaw: 0, seat: 1.15 }, podium: { pos: [0, .7, 7.6] }, far: { pos: [0, 0, -14], yaw: 0 } },
      walkZones: [{ x: [-24, 24], z: [-16, -12] }, { x: [-24, 24], z: [12, 16] }], autoWalkers: 7, crowd: { center: [0, 0, 16], yaw: 180 },
      setMood(m) { lampsMood(lights, m); moodFns.forEach(f => f(m)); }, update(t) { anim.forEach(a => a.update(t)); }, ambience: (m) => (m === 'night' ? 'crickets' : 'plaza'),
    };
  },

  // ------------------------------------------------------------------ beach: sand, animated sea, palms, umbrellas
  beach(opts = {}) {
    const g = new THREE.Group(); const anim = [];
    const sandG = new THREE.PlaneGeometry(600, 260, 60, 30); sandG.rotateX(-Math.PI / 2); { const p = sandG.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, z < -10 ? (z + 10) * .06 : Math.sin(p.getX(i) * .05) * .15); } sandG.computeVertexNormals(); }
    const sand = mesh(sandG, MT('#ffffff', 'sand', 50, {}, 22), false, true); sand.position.z = 100; g.add(sand);
    const wet = mesh(new THREE.PlaneGeometry(600, 10), M('#c9a56a', { roughness: .25, metalness: .1 }), false, true); wet.rotation.x = -Math.PI / 2; wet.position.set(0, -.18, -14); g.add(wet);
    const sea = water(g, 900, 700, 0, -366, -.6, { color: '#2fb4d0', amp: .22, opacity: .94 }); anim.push(sea);
    const foam = mesh(new THREE.PlaneGeometry(600, 1.6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75 }), false, false); foam.rotation.x = -Math.PI / 2; foam.position.set(0, -.3, -16); g.add(foam);
    anim.push({ update(t) { const k = Math.sin(t * .8); foam.position.z = -16.5 + k * 1.2; foam.material.opacity = .45 + .3 * (k * .5 + .5); } });
    for (const [x, z, s] of [[-14, -2, 1.1], [-9, 6, .9], [12, 1, 1.2], [18, 9, 1], [-22, 10, 1.3], [26, -3, 1.1], [-30, -6, 1]]) palm(g, x, z, s, x * 7);
    const uc = ['#ff5a5a', '#3fa9f5', '#ffd23f', '#1fbf6a', '#ff7eb6']; [[-6, 1], [6, 3], [-18, 4], [16, -4], [24, 6]].forEach(([x, z], i) => { umbrella(g, x, z, uc[i % uc.length], i); towel(g, x + 1.4, z + 1.4, .3 * i, uc[(i + 2) % uc.length]); });
    const sc = new THREE.Group(); sc.position.set(3, 0, -4); g.add(sc); const sm = MT('#ffffff', 'sand', 1, { roughness: 1 }); cyl(1.4, 1.6, 1.2, sm, 0, .6, 0, sc, 12); for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) { cyl(.45, .5, 1.6, sm, x, .8, z, sc, 10); mesh(new THREE.ConeGeometry(.5, .6, 10), sm).position.set(x, 1.9, z); }
    for (let i = 0; i < 6; i++) rock(g, -40 + i * 15, -11 - (i % 2) * 2, 1.4 + (i % 3) * .5, i + 3);
    // boardwalk + beach houses behind the camera side
    box(200, .4, 4, MT('#ffffff', 'planks', 20, {}, 1), 0, .4, 30, g); const bc = ['#f4d0d6', '#cfe3f2', '#fff4c9', '#d8ecd0', '#f2c9a0']; for (let i = 0; i < 8; i++) house(g, -56 + i * 16, 42, Math.PI, 200 + i, { color: bc[i % bc.length], roof: '#d9734e' });
    anim.push(birds(g, 7, 11, { center: [0, 22, -40], radius: 50, color: '#f4f4f4' }));
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, 0, 5] }, sand: { pos: [0, 0, 5] }, shore: { pos: [0, -.12, -11] }, water: { pos: [0, -1.6, -24] }, towel: { pos: [-4.6, 0, 2.4], yaw: 30 }, umbrella: { pos: [-6, 0, 2.2] }, sandcastle: { pos: [3, 0, -1.6], yaw: 180 }, far: { pos: [0, .6, 30], yaw: 180 }, rocks: { pos: [-10, 0, -9] } },
      walkZones: [{ x: [-30, 30], z: [8, 14] }, { x: [-30, 30], z: [-9, -6] }], autoWalkers: 6, crowd: { center: [0, 0, 10], yaw: 180 }, fog: ['#cfe8ff', 120, 900],
      setMood() { }, update(t) { anim.forEach(a => a.update(t)); }, ambience: () => 'waves',
    };
  },

  // ------------------------------------------------------------------ forest: dense trees, path, rocks, light shafts
  forest(opts = {}) {
    const g = new THREE.Group(); const anim = [];
    ground(g, 900, 900, MT('#ffffff', 'grass', 120, { color: '#d8ffd0' }));
    const path = mesh(new THREE.PlaneGeometry(4.5, 200), MT('#ffffff', 'dirt', 1, {}, 40), false, true); path.rotation.x = -Math.PI / 2; path.position.set(0, .02, 0); g.add(path);
    const r = rng(17); for (let i = 0; i < 130; i++) { const x = (r() - .5) * 160, z = -90 + r() * 150; if (Math.abs(x) < 4.5) continue; if (z > 6 && Math.abs(x) < 12) continue; (r() < .45 ? pine : tree)(g, x, z, 1 + r() * .8, i + 7); }
    for (let i = 0; i < 26; i++) { const x = (r() - .5) * 50, z = -40 + r() * 50; if (Math.abs(x) < 3) continue; r() < .5 ? rock(g, x, z, .5 + r() * .8, i) : bush(g, x, z, .8 + r() * .5, i); }
    const log = cyl(.6, .6, 5, MT('#7a5534', 'bark'), -5, .6, -2, g, 12); log.rotation.z = Math.PI / 2; log.rotation.y = .3;
    for (let i = 0; i < 8; i++) { const m = new THREE.Group(); m.position.set(-8 + r() * 16, 0, -6 + r() * 10); if (Math.abs(m.position.x) < 2.5) continue; g.add(m); cyl(.08, .1, .4, M('#f4ead2'), 0, .2, 0, m, 8); const cap = sph(.28, M('#e8352e'), 0, .42, 0, m, 12); cap.scale.y = .6; }
    grassField(g, [[-40, 40, -60, 20]], { n: 6000, seed: 21, flowers: .05, color: '#4fa83a', skip: [[-2.5, 2.5, -100, 100]] });
    lightShafts(g, [[-6, -10, .2, .3], [5, -16, .2, .3], [10, -4, .2, .3], [-12, 2, .2, .3]], '#fff2c8', .07);
    anim.push(motes(g, 140, [-14, 14, .4, 7, -14, 10], 5, '#fff3c0'), butterflies(g, 4, 13, [-6, 6, -6, 6]));
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, 0, 4] }, path: { pos: [0, 0, 4] }, deep: { pos: [0, 0, -14] }, clearing: { pos: [0, 0, -4] }, log: { pos: [-5, 0, -.7], yaw: 10, seat: 1.25 }, tree: { pos: [6, 0, -2], yaw: -30 } },
      walkZones: [{ x: [-2, 2], z: [-30, -20] }], autoWalkers: 0, crowd: { center: [0, 0, 8], yaw: 180 }, fog: ['#a8c8a0', 25, 150],
      setMood() { }, update(t) { anim.forEach(a => a.update(t)); }, ambience: (m) => (m === 'night' ? 'crickets' : 'forest'),
    };
  },

  // ------------------------------------------------------------------ school building exterior + yard + flagpole + bus
  school(opts = {}) {
    const g = new THREE.Group(); const lights = []; const anim = [];
    ground(g, 900, 900, MT('#ffffff', 'grass', 110));
    const yard = mesh(new THREE.PlaneGeometry(60, 26), MT('#ffffff', 'concrete', 12, {}, 5), false, true); yard.rotation.x = -Math.PI / 2; yard.position.set(0, .02, 2); g.add(yard);
    const b = new THREE.Group(); b.position.set(0, 0, -16); g.add(b); const brick = MT('#ffffff', 'brick', 6, {}, 3);
    box(46, 13, 12, brick, 0, 6.5, 0, b); box(14, 17, 13, brick, 0, 8.5, .6, b); box(47, .8, 13, M('#f4f4f4'), 0, 13.3, 0, b); box(15, .8, 14, M('#f4f4f4'), 0, 17.3, .6, b);
    const glass = []; for (let x = -20; x <= 20; x += 4.2) { if (Math.abs(x) < 7) continue; for (const y of [3.5, 9]) glass.push(windowUnit(b, 3, 3, x, y, 6.01, 0).userData.glass); }
    box(5, 5.5, .3, M('#2f5f8a', { roughness: .3 }), 0, 2.75, 7.2, b); box(.2, 5.5, .35, M('#f4f4f4'), 0, 2.75, 7.3, b);
    const sign = textPlane(12, 2, (c, w, h) => { c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, w, h); fitText(c, [opts.sign || 'TOWN SCHOOL'], w, h, { color: '#1f2b5a', maxSize: 150 }); }); sign.position.set(0, 12.5, 7.15); b.add(sign);
    const clock = textPlane(3, 3, (c, w, h) => { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 6, 0, 7); c.fill(); c.lineWidth = 12; c.strokeStyle = '#1f2b5a'; c.stroke(); c.lineCap = 'round'; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2, h * .2); c.moveTo(w / 2, h / 2); c.lineTo(w * .7, h / 2); c.stroke(); }); clock.position.set(0, 15.3, 7.15); b.add(clock);
    for (let i = 0; i < 4; i++) box(9 - i * .5, .4, 1.2, M('#c9c9c4'), 0, .2 + i * .4, 9.1 - i * 1.1 + 4.4 - 4.4, b).position.z = 10.6 - i * 1.0;
    cyl(.15, .2, 14, M('#dddddd', { metalness: .6 }), 12, 7, -2, g, 8); const flag = mesh(new THREE.PlaneGeometry(3.2, 2, 8, 1), M('#e8352e', { side: THREE.DoubleSide })); flag.position.set(13.6, 12.8, -2); g.add(flag); const fp = flag.geometry.attributes.position; const fb = Float32Array.from(fp.array);
    anim.push({ update(t) { for (let i = 0; i < fp.count; i++) { const x = fb[i * 3]; fp.array[i * 3 + 2] = Math.sin(x * 2 + t * 6) * .18 * (x + 1.6) / 3.2; } fp.needsUpdate = true; } });
    const bus = new THREE.Group(); bus.position.set(-20, 0, 9); g.add(bus); const bm = M('#f2b705', { roughness: .35 }); const bb = rbox(14, 4.4, 4, .5, bm); bb.position.y = 2.9; bus.add(bb); for (let i = 0; i < 6; i++) box(1.6, 1.3, .05, M('#1d2a3a', { roughness: .05, metalness: .8 }), -5 + i * 2.1, 3.6, 2.02, bus); box(14.1, .3, 4.1, M('#111'), 0, 2.3, 0, bus); for (const x of [-4.5, 4.5]) for (const z of [-1.9, 1.9]) { const w = cyl(.9, .9, .5, M('#1a1a1a'), x, .9, z, bus, 16); w.rotation.x = Math.PI / 2; } blob(15, 5, bus, 0, 0, .03);
    for (const x of [-26, -14, 14, 26]) tree(g, x, -6, 1.1, x + 1000); for (const x of [-8, 8]) for (let k = 0; k < 3; k++) bush(g, x + k * 1.1 - 1.1, -8.4, .8, k + x);
    for (const x of [-10, 10]) streetLamp(g, x, 8, 0, lights); bench(g, 9, 4, -.3); bench(g, -9, 4, .3);
    grassField(g, [[-60, 60, -40, -10.5], [-60, 60, 15, 40], [-60, -30, -12, 16], [30, 60, -12, 16]], { n: 4000, seed: 31 });
    backdrop(g, { seed: 77 }); anim.push(birds(g, 8, 13, { center: [0, 36, -40] }));
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, 0, 6] }, yard: { pos: [0, 0, 6] }, steps: { pos: [0, 1.4, -6] }, door: { pos: [0, 1.8, -8.2] }, flag: { pos: [11, 0, 0], yaw: -20 }, bus: { pos: [-14, 0, 6], yaw: 60 }, bench: { pos: [9, 0, 4.2], yaw: -17, seat: 1.15 }, far: { pos: [0, 0, 16], yaw: 180 } },
      walkZones: [{ x: [-25, 25], z: [0, 4] }], autoWalkers: 7, crowd: { center: [0, 0, 6], yaw: 180 },
      setMood(m) { lampsMood(lights, m); for (const gm of glass) { gm.emissive.set(m === 'night' ? '#ffd28a' : '#000'); gm.emissiveIntensity = m === 'night' ? 1 : 0; } }, update(t) { anim.forEach(a => a.update(t)); }, ambience: (m) => (m === 'night' ? 'crickets' : 'schoolyard'),
    };
  },

  // ------------------------------------------------------------------ floating sky island above the clouds
  skyisland(opts = {}) {
    const g = new THREE.Group(); const anim = [];
    const island = (parent, x, y, z, R, seed, deco = true) => {
      const ig = new THREE.Group(); ig.position.set(x, y, z); parent.add(ig); const r = rng(seed);
      const top = mesh(new THREE.CylinderGeometry(R, R * .96, 1.2, 28), MT('#ffffff', 'grass', R / 3)); top.position.y = -.6; ig.add(top);
      const dirt = mesh(new THREE.CylinderGeometry(R * .97, R * .7, 3, 28), MT('#a87a4a', 'dirt', 2)); dirt.position.y = -2.7; ig.add(dirt);
      const rk = mesh(new THREE.ConeGeometry(R * .7, R * 1.2, 9), M('#8a8f98', { flatShading: true, map: tex('stone', 2) })); rk.position.y = -4.2 - R * .6; rk.rotation.x = Math.PI; ig.add(rk);
      if (deco) for (let i = 0; i < Math.round(R / 3); i++) { const a = r() * Math.PI * 2, d = R * (.4 + r() * .45); tree(ig, Math.cos(a) * d, Math.sin(a) * d, .6 + r() * .4, seed * 10 + i, { blob: false }); }
      return ig;
    };
    const main = island(g, 0, 0, 0, 18, 3, false);
    for (const [x, z, s] of [[-12, -8, 1.1], [11, -10, 1.2], [-14, 6, .9], [14, 7, .8]]) tree(main, x, z, s, x + 300);
    const chest = new THREE.Group(); chest.position.set(-6, 0, -3); main.add(chest); { const cb = rbox(2.4, 1.6, 1.6, .1, MT('#a0623a', 'wood')); cb.position.y = .8; chest.add(cb); } box(2.5, .3, 1.7, M('#f2c230', { metalness: .6 }), 0, 1.3, 0, chest);
    grassField(main, [[-16, 16, -12, 14]], { n: 2200, seed: 9, flowers: .12, skip: [[-3, 3, -100, 100]] });
    const others = []; [[-60, -14, -70, 9], [55, -6, -80, 11], [-90, 6, -30, 7], [95, -20, -20, 8], [10, 18, -140, 12], [-30, -30, -120, 10], [70, 14, -150, 9]].forEach(([x, y, z, R], i) => others.push({ o: island(g, x, y, z, R, 30 + i), y, ph: i }));
    // cloud sea below
    const ct = canvasTex(512, 512, (c, w, h) => { const r = rng(5); for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, rad = 30 + r() * 70; const gr = c.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill(); } }, { repeat: 6 });
    for (let k = 0; k < 3; k++) { const cs = mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshBasicMaterial({ map: ct, color: ['#e6eefa', '#d4e2f4', '#c4d6ee'][k], transparent: true, opacity: .8 - k * .2, depthWrite: false, fog: false }), false, false); cs.rotation.x = -Math.PI / 2; cs.position.y = -40 - k * 14; g.add(cs); anim.push({ update(t) { ct.offset.set(t * .002, t * .001); } }); }
    anim.push({ update(t) { for (const o of others) o.o.position.y = o.y + Math.sin(t * .5 + o.ph) * .8; } }, birds(g, 6, 21, { center: [0, 20, -60], radius: 50, color: '#ffffff' }), butterflies(main, 5, 22, [-10, 10, -8, 8]));
    return {
      group: g, interior: false,
      spots: { center: { pos: [0, 0, 6] }, edge: { pos: [0, 0, 15.5], yaw: 0 }, chest: { pos: [-6, 0, -.6] }, tree: { pos: [11, 0, -6] }, far: { pos: [0, 0, -12] } },
      walkZones: [{ x: [-10, 10], z: [-8, -4] }], autoWalkers: 0, crowd: { center: [0, 0, 8], yaw: 180 }, fog: ['#cfe6ff', 200, 1200],
      setMood() { }, update(t) { anim.forEach(a => a.update(t)); }, ambience: () => 'wind',
    };
  },

  // ------------------------------------------------------------------ secret lab: dark, cyan light strips, glass tubes, red switch
  lab(opts = {}) {
    const g = new THREE.Group(); const anim = [];
    const fl = mesh(new THREE.PlaneGeometry(40, 50), MT('#6a737e', 'tiles', 10, { roughness: .45, metalness: .2 }), false, true); fl.rotation.x = -Math.PI / 2; g.add(fl);
    const wm = MT('#3a424c', 'metal', 4, { roughness: .5, metalness: .5 });
    for (const [w, x, z, ry] of [[40, 0, -20, 0], [50, -20, 5, Math.PI / 2], [50, 20, 5, -Math.PI / 2]]) { const p = mesh(new THREE.PlaneGeometry(w, 12), wm, false, true); p.position.set(x, 6, z); p.rotation.y = ry; g.add(p); }
    const ceil = mesh(new THREE.PlaneGeometry(40, 50), M('#20262e'), false, false); ceil.rotation.x = Math.PI / 2; ceil.position.y = 12; g.add(ceil);
    { const fw = mesh(new THREE.PlaneGeometry(40, 12), wm, false, true); fw.position.set(0, 6, 30); fw.rotation.y = Math.PI; g.add(fw); } g.userData.bounds = { x: [-19.4, 19.4], y: [.6, 11.4], z: [-19.4, 29.4] };
    const strip = emissive(opts.color || '#3fe0ff', 1.5); for (const x of [-19.9, 19.9]) for (const y of [2, 9]) box(.1, .18, 50, strip, x, y, 5, g); for (const y of [2, 9]) box(40, .18, .1, strip, 0, y, -19.9, g); for (let z = -15; z < 25; z += 8) box(.3, .1, 6, strip, 0, 11.9, z, g);
    const tubes = []; const tm = new THREE.MeshStandardMaterial({ color: '#9ff4ff', roughness: .05, metalness: .1, transparent: true, opacity: .25, emissive: '#3fe0ff', emissiveIntensity: .3 });
    const tubePos = [[-12, -12], [-12, -4], [-12, 4], [12, -12], [12, -4], [12, 4]];
    for (const [x, z] of tubePos) { const t = new THREE.Group(); t.position.set(x, 0, z); g.add(t); cyl(1.7, 1.9, .8, M('#2a3038', { metalness: .6 }), 0, .4, 0, t, 24); const gl = cyl(1.5, 1.5, 6.2, tm, 0, 3.9, 0, t, 24); gl.castShadow = false; cyl(1.7, 1.7, .8, M('#2a3038', { metalness: .6 }), 0, 7.4, 0, t, 24); const liq = cyl(1.4, 1.4, 5.6, new THREE.MeshStandardMaterial({ color: '#2fd0e0', transparent: true, opacity: .25, emissive: '#2fd0e0', emissiveIntensity: .6 }), 0, 3.6, 0, t, 20); liq.castShadow = false; tubes.push(t); }
    const mach = new THREE.Group(); mach.position.set(0, 0, -17); g.add(mach); box(14, 9, 4, M('#2a3038', { metalness: .6, roughness: .4 }), 0, 4.5, 0, mach); const scr = textPlane(8, 3.2, (c, w, h) => { c.fillStyle = '#061a22'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3fe0ff'; c.lineWidth = 6; for (let i = 0; i < 6; i++) { c.beginPath(); for (let x = 0; x < w; x += 8) c.lineTo(x, h / 2 + Math.sin(x * .05 + i) * (20 + i * 8)); c.stroke(); } fitText(c, [opts.screen || 'SYSTEM ONLINE'], w, h * .4, { color: '#7ff6ff', maxSize: 60 }); }, { emissiveI: 1.4 }); scr.position.set(0, 6, 2.02); mach.add(scr);
    const lever = new THREE.Group(); lever.position.set(4.8, 2.6, 2.1); mach.add(lever); box(1.6, 2.2, .4, M('#222'), 0, 0, 0, lever); const arm = cyl(.12, .12, 1.6, M('#ccc', { metalness: .8 }), 0, .6, .4, lever, 8); arm.rotation.x = -.5; sph(.32, emissive('#ff2a2a', 1.4), 0, 1.3, .8, lever, 14);
    for (const [x, z, ry] of [[-6, -9, .3], [6, -9, -.3]]) { const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = ry; g.add(c); box(4, 2.6, 1.6, M('#2a3038', { metalness: .5 }), 0, 1.3, 0, c); const s = box(3.6, .1, 1.2, emissive('#3fe0ff', 1.0), 0, 2.65, .1, c); s.rotation.x = -.4; for (let i = 0; i < 6; i++) sph(.12, emissive(['#ff3b30', '#34c759', '#ffd21f'][i % 3], 1.5), -1.4 + i * .55, 2.4, .82, c, 8); }
    for (const x of [-8, 0, 8]) { const p = cyl(.4, .4, 50, M('#4a525c', { metalness: .7 }), x, 11, 5, g, 10); p.rotation.x = Math.PI / 2; }
    const Ls = [[-12, 6, -4], [12, 6, -4], [0, 8, -12]].map(([x, y, z]) => { const L = new THREE.PointLight(opts.color || '#3fe0ff', 40, 26, 1.6); L.position.set(x, y, z); g.add(L); return L; });
    for (const [x, z] of [[0, 8], [0, -4]]) { const warm = new THREE.PointLight('#fff2e0', 30, 30, 1.5); warm.position.set(x, 9, z); g.add(warm); }
    anim.push({ update(t) { Ls.forEach((L, i) => L.intensity = 36 + 6 * Math.sin(t * 3 + i)); } }, motes(g, 60, [-10, 10, 1, 9, -14, 10], 9, '#9ff4ff'));
    return {
      group: g, interior: true, noSky: true, bg: '#05080c', defaultMood: 'dark', exposure: 1.0, bloom: .9, envIn: .4, ambient: 1.4,
      spots: { center: { pos: [0, 0, 4] }, tube1: { pos: [-12, .8, -12], yaw: 90 }, tube2: { pos: [-12, .8, -4], yaw: 90 }, tube3: { pos: [-12, .8, 4], yaw: 90 }, tube4: { pos: [12, .8, -12], yaw: -90 }, tube5: { pos: [12, .8, -4], yaw: -90 }, tube6: { pos: [12, .8, 4], yaw: -90 }, console: { pos: [-6, 0, -6.6], yaw: 160 }, switch: { pos: [4.8, 0, -13.2], yaw: 180 }, machine: { pos: [0, 0, -12], yaw: 0 }, door: { pos: [0, 0, 18] } },
      crowd: { center: [0, 0, 6], yaw: 0 },
      setMood() { }, update(t) { anim.forEach(a => a.update(t)); }, ambience: () => 'lab',
    };
  },

  // ------------------------------------------------------------------ school hallway with lockers
  hallway(opts = {}) {
    const g = new THREE.Group(); const W = 10, L = 60;
    const fl = mesh(new THREE.PlaneGeometry(W, L), MT('#ffffff', 'linoleum', 3, { roughness: .25, metalness: .05 }, 18), false, true); fl.rotation.x = -Math.PI / 2; fl.position.z = -L / 2 + 10; g.add(fl);
    const wallM = MT(opts.wall || '#e9e2cf', 'plaster', 6); for (const s of [-1, 1]) { const p = mesh(new THREE.PlaneGeometry(L, 8), wallM, false, true); p.position.set(s * W / 2, 4, -L / 2 + 10); p.rotation.y = -s * Math.PI / 2; g.add(p); }
    const c = mesh(new THREE.PlaneGeometry(W, L), M('#f4f2ec', { emissive: '#d8d4c8', emissiveIntensity: .45 }), false, false); c.rotation.x = Math.PI / 2; c.position.set(0, 8, -L / 2 + 10); g.add(c);
    { const fw = mesh(new THREE.PlaneGeometry(W, 8), wallM, false, true); fw.position.set(0, 4, 10); fw.rotation.y = Math.PI; g.add(fw); } g.userData.bounds = { x: [-W / 2 + 1.2, W / 2 - 1.2], y: [.6, 7.5], z: [-L + 11, 9.5] };
    const lk = ['#2f6ed8', '#e8352e', '#1fbf6a', '#f2b705'][(opts.lockers ?? 0) % 4]; const lm = M(lk, { roughness: .35, metalness: .3 });
    for (const s of [-1, 1]) for (let z = 8; z > -L + 12; z -= 1.3) { if (Math.abs(z + 14) < 2.6 || Math.abs(z + 32) < 2.6) continue; const b = box(.9, 5.2, 1.2, lm, s * (W / 2 - .45), 2.6, z, g); void b; for (let k = 0; k < 3; k++) box(.02, .06, .7, M('#1a1a1a'), s * (W / 2 - .9), 4.6 - k * .14, z, g); box(.04, .3, .1, M('#d0d0d0', { metalness: .8 }), s * (W / 2 - .92), 3, z + .4, g); }
    for (const z of [-14, -32]) for (const s of [-1, 1]) { box(.2, 6, 3.6, M('#8a5a3a'), s * (W / 2 - .1), 3, z, g); const p = textPlane(1.2, .9, (cx, w, h) => { cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, h); fitText(cx, [s > 0 ? 'CLASS ' + (z === -14 ? '3A' : '5B') : (z === -14 ? 'LIBRARY' : 'GYM')], w, h, { color: '#1f2b5a', maxSize: 60 }); }); p.position.set(s * (W / 2 - .25), 6.3, z); p.rotation.y = -s * Math.PI / 2; g.add(p); }
    const posters = ['READ!', 'BE KIND', 'SCIENCE FAIR', 'NO RUNNING']; posters.forEach((t, i) => { const p = textPlane(2, 1.4, (cx, w, h) => { cx.fillStyle = ['#ffd84d', '#7ad0ff', '#ff7a7a', '#9be37a'][i]; cx.fillRect(0, 0, w, h); fitText(cx, [t], w, h, { color: '#222', maxSize: 70 }); }); const s = i % 2 ? 1 : -1; p.position.set(s * (W / 2 - .05), 6.4, 4 - i * 9); p.rotation.y = -s * Math.PI / 2; g.add(p); });
    const pm = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.6 }); for (let z = 8; z > -L + 10; z -= 6) box(2.6, .08, 1, pm, 0, 7.95, z, g);
    const end = windowUnit(g, 6, 4.5, 0, 4, -L + 10.01, 0); end.userData.glass.emissive.set('#cfe9ff'); end.userData.glass.emissiveIntensity = 1.2;
    const Ls = []; for (let z = 6; z > -L + 10; z -= 12) { const Lp = new THREE.PointLight('#fff4e0', 45, 22, 1.4); Lp.position.set(0, 7.2, z); g.add(Lp); Ls.push(Lp); }
    return {
      group: g, interior: true, sunIn: .2, envIn: .6, ambient: 1.1,
      spots: { center: { pos: [0, 0, 4] }, locker: { pos: [-3.6, 0, 1], yaw: -90 }, locker2: { pos: [3.6, 0, -3], yaw: 90 }, far: { pos: [0, 0, -16], yaw: 0 }, door: { pos: [3.4, 0, -14], yaw: 90 }, end: { pos: [0, 0, -40] } },
      walkZones: null, crowd: { center: [0, 0, -6], yaw: 0, spacing: 2.2 },
      setMood(m) { pm.emissiveIntensity = m === 'night' || m === 'dark' ? .2 : 1.6; for (const Lp of Ls) Lp.intensity = m === 'night' || m === 'dark' ? 6 : 45; }, ambience: () => 'room',
      nightLight: { pos: [0, 6, 0], color: '#6b8cff', intensity: 14 },
    };
  },

  // ------------------------------------------------------------------ kitchen
  kitchen(opts = {}) {
    const g = new THREE.Group(); room(g, { w: 18, d: 14, wall: opts.wall || '#fff1d6', low: '#ffffff', floor: 'checker', floorRep: 5 });
    const sw = windowPane(3.6, 2.6, g, -3, 4.6, -6.95);
    const cm = M(opts.cabinet || '#5ab3a8', { roughness: .5 }); const top = MT('#ffffff', 'stone', 2, { roughness: .3 });
    box(16, 2.6, 1.6, cm, 0, 1.3, -6.1, g); box(16.2, .22, 1.8, top, 0, 2.7, -6.05, g); box(16, 2.4, 1, cm, 0, 6, -6.4, g);
    for (let x = -7; x <= 7; x += 2) box(.05, 2.2, .02, M('#3a8a80'), x, 1.3, -5.29, g);
    const fr = new THREE.Group(); fr.position.set(7.4, 0, -4); g.add(fr); { const fb = rbox(2.6, 6.4, 2.2, .12, M('#e8ecf0', { metalness: .4, roughness: .3 })); fb.position.y = 3.2; fr.add(fb); } box(.1, 1.4, .1, M('#999'), -1.0, 4.2, 1.12, fr);
    const stove = new THREE.Group(); stove.position.set(3, 0, -6.1); g.add(stove); for (const x of [-.5, .5]) for (const z of [-.3, .3]) cyl(.32, .32, .04, M('#222'), x, 2.83, z, stove, 16);
    const tbl = new THREE.Group(); tbl.position.set(-1, 0, 1); g.add(tbl); cyl(2.4, 2.4, .2, MT('#ffffff', 'wood'), 0, 2.6, 0, tbl, 32); cyl(.25, .4, 2.5, M('#5a3a24'), 0, 1.25, 0, tbl, 12);
    for (let i = 0; i < 3; i++) sph(.35, M(['#e8352e', '#f2c230', '#3cba54'][i]), -.4 + i * .4, 2.9, 0, tbl, 12);
    plant(g, -7.6, -5.6, 1); poster(g, 7.95, 4.6, 2, -Math.PI / 2, 2, 1.6, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); fitText(c, ['HOME', 'SWEET HOME'], w, h, { color: '#c0392b', maxSize: 60 }); });
    const lights = interiorLights(g, [[0, 6.2, 0], [0, 6.2, 8]]);
    return { group: g, interior: true, spots: { center: { pos: [1.5, 0, 3] }, counter: { pos: [-2, 0, -4.1], yaw: 180 }, fridge: { pos: [5.8, 0, -2], yaw: 120 }, table: { pos: [-1, 0, 4.2], yaw: 180 }, stove: { pos: [3, 0, -4.1], yaw: 180 }, door: { pos: [6, 0, 4.5] } }, setMood(m) { sw(m); for (const L of lights) L.intensity = m === 'night' ? 8 : 40; }, nightLight: { pos: [3, 4, 0], color: '#6b8cff', intensity: 18 }, ambience: () => 'room' };
  },
  living_room(opts = {}) {
    const g = new THREE.Group(); room(g, { w: 18, d: 14, wall: opts.wall || '#e9d8b4', low: opts.trim || '#8a5a3a' });
    const sw = windowPane(4, 2.8, g, -2, 4.4, -6.95);
    const rug = mesh(new THREE.CylinderGeometry(3.6, 3.6, .04, 40), M('#c0392b', { roughness: 1 }), false, true); rug.position.set(0, .03, 0); rug.scale.z = .7; g.add(rug);
    // sofa on the left, facing +x
    const so = new THREE.Group(); so.position.set(-5.4, 0, -.5); so.rotation.y = Math.PI / 2; g.add(so); const sm = M(opts.sofa || '#4a6fa5', { roughness: .9 });
    so.add(mesh(new RoundedBoxGeometry(6, 1.1, 2.4, 3, .3), sm)); so.children[0].position.y = .9; const bk = mesh(new RoundedBoxGeometry(6, 1.8, .8, 3, .3), sm); bk.position.set(0, 1.9, -1.0); so.add(bk); for (const s of [-1, 1]) { const a = mesh(new RoundedBoxGeometry(.8, 1.6, 2.4, 3, .3), sm); a.position.set(s * 3.1, 1.2, 0); so.add(a); }
    for (const s of [-1.2, 1.2]) { const c = mesh(new RoundedBoxGeometry(1.2, 1.0, .4, 2, .15), M('#f2c230', { roughness: 1 })); c.position.set(s, 1.9, -.5); c.rotation.x = -.2; so.add(c); }
    // TV on the right wall, facing -x
    const tv = new THREE.Group(); tv.position.set(7.6, 0, -.5); tv.rotation.y = -Math.PI / 2; g.add(tv); box(4.5, 1.4, 1.4, M('#5a3a24'), 0, .7, 0, tv); box(4.6, 2.7, .2, M('#111'), 0, 3.0, 0, tv);
    const scr = new THREE.MeshStandardMaterial({ color: '#203a7a', emissive: '#3a6fd8', emissiveIntensity: .6 }); const sp = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.4), scr); sp.position.set(0, 3.0, .11); tv.add(sp);
    box(3.2, .2, 1.8, M('#ffffff', { map: tex('wood') }), -1, 1.3, -.5, g); for (const [x, z] of [[-2.4, -1.2], [.4, -1.2], [-2.4, .2], [.4, .2]]) box(.15, 1.3, .15, M('#5a3a24'), x, .65, z, g);
    const fl = new THREE.Group(); fl.position.set(-7, 0, -5.4); g.add(fl); cyl(.08, .08, 4.6, M('#333'), 0, 2.3, 0, fl, 8); const lampM = emissive('#ffe2a8', .4); const sh = cyl(.5, .8, .9, lampM, 0, 4.7, 0, fl, 20); sh.castShadow = false;
    plant(g, 6.8, -5.5, 1.2); plant(g, -7.3, 5, 1);
    poster(g, 4, 4.6, -6.95, 0, 2.2, 1.6, (c, w, h) => { c.fillStyle = '#f4f1e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#4f9a35'; c.fillRect(20, h * .55, w - 40, h * .35); c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(w * .7, h * .35, 26, 0, 7); c.fill(); c.strokeStyle = '#5a3a24'; c.lineWidth = 16; c.strokeRect(0, 0, w, h); });
    const shelf = new THREE.Group(); shelf.position.set(-7.6, 0, 2.2); g.add(shelf); box(.8, 4.4, 3, M('#7a4a2a'), 0, 2.2, 0, shelf); const r = rng(5); for (let y = 0; y < 3; y++) for (let i = 0; i < 6; i++) box(.6, .9, .25, M(['#e8352e', '#2b7bf0', '#f4c542', '#3cba54'][(i + y) % 4]), .1, .9 + y * 1.3, -1.2 + i * .45 + r() * .1, shelf);
    const lights = interiorLights(g, [[0, 6.2, 0], [0, 6.2, 8]]);
    return {
      group: g, interior: true, spots: { sofa: { pos: [-5.2, 0, -.5], yaw: 90, seat: 1.45 }, sofa2: { pos: [-5.2, 0, 1.3], yaw: 90, seat: 1.45 }, center: { pos: [1.5, 0, 1.5] }, tv: { pos: [5.5, 0, 1.5], yaw: -90 }, window: { pos: [-2, 0, -4.5], yaw: 180 }, door: { pos: [6, 0, 4] } },
      walkZone: null, crowd: null,
      setMood(m) { sw(m); for (const L of lights) L.intensity = m === 'night' ? 0 : 40; lampM.emissiveIntensity = m === 'night' ? 1.6 : .4; scr.emissiveIntensity = m === 'night' ? 1.4 : .6; },
      nightLight: { pos: [5, 4, 0], color: '#6b8cff', intensity: 18 }, ambience: () => 'room',
    };
  },

  bedroom(opts = {}) {
    const g = new THREE.Group(); room(g, { w: 16, d: 14, wall: opts.wall || '#bcd7f2', low: opts.trim || '#f4f4f4', floor: 'planks' });
    const sw = windowPane(3.6, 2.8, g, 4, 4.4, -6.95);
    // bed: head at -z, against back wall
    const bed = new THREE.Group(); bed.position.set(-2.5, 0, -3.2); g.add(bed); const wm = M('#ffffff', { map: tex('wood') });
    box(3.6, 1.2, 6.6, wm, 0, .6, 0, bed); box(3.7, 2.8, .4, wm, 0, 1.4, -3.3, bed); box(3.4, .5, 6.2, M('#ffffff'), 0, 1.45, 0, bed); const blanket = mesh(new RoundedBoxGeometry(3.6, .3, 4.0, 2, .12), M(opts.blanket || '#3a5fd8', { roughness: 1 })); blanket.position.set(0, 1.78, 1.0); bed.add(blanket);
    const pil = mesh(new RoundedBoxGeometry(2.4, .45, 1.1, 2, .2), M('#ffffff', { roughness: 1 })); pil.position.set(0, 1.9, -2.5); bed.add(pil);
    const ns = new THREE.Group(); ns.position.set(.6, 0, -5.6); g.add(ns); box(1.4, 1.6, 1.2, wm, 0, .8, 0, ns); const clk = new THREE.Group(); clk.position.set(0, 1.9, .1); ns.add(clk); box(.8, .55, .4, M('#e8352e', { roughness: .3 }), 0, 0, 0, clk); const disp = textPlane(.6, .3, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); fitText(c, ['7:00'], w, h, { color: '#ff4d4d', maxSize: 90 }); }, { emissiveI: 1.2 }); disp.position.z = .21; clk.add(disp);
    const wardrobe = new THREE.Group(); wardrobe.position.set(6.6, 0, -2); g.add(wardrobe); box(1.6, 5.5, 3.6, M('#8a5a3a'), 0, 2.75, 0, wardrobe);
    const rug = mesh(new THREE.CylinderGeometry(2.4, 2.4, .04, 32), M('#f2c230', { roughness: 1 }), false, true); rug.position.set(2, .03, 1.5); g.add(rug);
    poster(g, -7.95, 4.4, -1, Math.PI / 2, 2, 2.6, (c, w, h) => { c.fillStyle = '#222'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffdc1f'; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 54, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(w / 2 + Math.cos(a) * r, h * .45 + Math.sin(a) * r); } c.fill(); });
    const lights = interiorLights(g, [[0, 6.2, 0], [0, 6.2, 8]]);
    return {
      group: g, interior: true, spots: { bed: { pos: [-2.5, 0, -3.0], yaw: 0, bed: 1.62 }, bedside: { pos: [-.2, 0, -.5], yaw: -60 }, center: { pos: [1.5, 0, 1.5] }, window: { pos: [4, 0, -4.5], yaw: 180 }, door: { pos: [5, 0, 4.5] } },
      setMood(m) { sw(m); for (const L of lights) L.intensity = m === 'night' ? 0 : 40; },
      nightLight: { pos: [4, 4.4, -4], color: '#6b8cff', intensity: 22 }, ambience: (m) => (m === 'night' ? 'night_room' : 'room'),
    };
  },

  classroom(opts = {}) {
    const g = new THREE.Group(); room(g, { w: 18, d: 20, wall: '#ece0b0', low: '#2f6ed8', front: false, ext: 0 });
    const winFns = [-4.5, .5, 5.5].map(z => windowPane(3.2, 2.6, g, -8.95, 4.1, z, Math.PI / 2));
    const board = textPlane(9, 3.4, (c, w, h) => { c.fillStyle = '#1f3a2a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8a5a3a'; c.lineWidth = 24; c.strokeRect(0, 0, w, h); fitText(c, String(opts.board || 'MATH\n7 × 8 = ?').split('\n'), w, h, { color: '#f4f4ea', maxSize: 120, font: "'BS Black'" }); }, { px: 400 });
    board.position.set(0, 4.3, 9.9); board.rotation.y = Math.PI; g.add(board);
    const fw = mesh(new THREE.PlaneGeometry(18, 7), M('#ece0b0', { roughness: .9 }), false, true); fw.position.set(0, 3.5, 10); fw.rotation.y = Math.PI; g.add(fw);
    const bb = textPlane(9, 2.8, (c, w, h) => { c.fillStyle = '#c99556'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6b4a24'; c.lineWidth = 14; c.strokeRect(0, 0, w, h); const r = rng(4); const cs = ['#ffd84d', '#ff7a7a', '#7ad0ff', '#9be37a', '#ffffff', '#ffb35c']; for (let i = 0; i < 22; i++) { c.save(); c.translate(30 + r() * (w - 90), 25 + r() * (h - 90)); c.rotate((r() - .5) * .2); c.fillStyle = cs[i % cs.length]; c.fillRect(0, 0, 60 + r() * 40, 45 + r() * 30); c.restore(); } }, { px: 280 });
    bb.position.set(0, 4.6, -9.95); g.add(bb);
    const desks = [[-4.2, 0], [0, 0], [4.2, 0], [-4.2, -4.6], [0, -4.6], [4.2, -4.6]]; desks.forEach(([x, z]) => desk(g, x, z, 0));
    const tdesk = new THREE.Group(); tdesk.position.set(3.5, 0, 7.4); g.add(tdesk); box(3.4, .2, 1.6, M('#ffffff', { map: tex('wood') }), 0, 2.6, 0, tdesk); box(3.2, 2.5, 1.4, M('#7a4a2a'), 0, 1.25, 0, tdesk);
    const pm = ceilingPanels(g, [[-3, -4], [3, -4], [-3, 1], [3, 1], [-3, 6], [3, 6]]);
    const kids = rng(3);
    const lights = interiorLights(g, [[0, 6.2, 1]]);
    const spots = { teacher: { pos: [0, 0, 7.2], yaw: 180 }, board: { pos: [-2.5, 0, 8.6], yaw: 180 }, center: { pos: [0, 0, 3.2] } };
    desks.forEach(([x, z], i) => spots['desk' + (i + 1)] = { pos: [x, 0, z], yaw: 0, seat: 1.38 });
    return {
      group: g, interior: true, spots, crowd: null,
      setMood(m) { winFns.forEach(f => f(m)); for (const L of lights) L.intensity = m === 'night' ? 0 : 40; pm.emissiveIntensity = m === 'night' ? 0 : 1.4; },
      nightLight: { pos: [-6, 5, 2], color: '#5a7dff', intensity: 30 }, ambience: () => 'classroom',
    };
  },

  office(opts = {}) {
    const g = new THREE.Group(); room(g, { w: 20, d: 16, wall: '#dfe4ea', low: '#9aa5b1', floor: 'carpet', floorRep: 6 });
    // window wall with city
    const city = canvasTex(512, 200, (c, w, h) => { c.fillStyle = '#9fd0ff'; c.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 26; i++) { const bw = 14 + r() * 30, bh = 40 + r() * 140, x = r() * w; c.fillStyle = `hsl(215,${15 + r() * 15}%,${45 + r() * 25}%)`; c.fillRect(x, h - bh, bw, bh); c.fillStyle = 'rgba(255,255,255,.5)'; for (let y = h - bh + 6; y < h - 6; y += 12) for (let xx = x + 4; xx < x + bw - 4; xx += 8) c.fillRect(xx, y, 4, 6); } });
    const cityN = canvasTex(512, 200, (c, w, h) => { c.fillStyle = '#081230'; c.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 26; i++) { const bw = 14 + r() * 30, bh = 40 + r() * 140, x = r() * w; c.fillStyle = '#121a33'; c.fillRect(x, h - bh, bw, bh); c.fillStyle = 'rgba(255,214,120,.9)'; for (let y = h - bh + 6; y < h - 6; y += 12) for (let xx = x + 4; xx < x + bw - 4; xx += 8) if (r() < .5) c.fillRect(xx, y, 4, 6); } });
    const cm = new THREE.MeshStandardMaterial({ map: city, emissive: '#ffffff', emissiveMap: city, emissiveIntensity: .9 }); const cw = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4), cm); cw.position.set(0, 4.1, -7.95); g.add(cw);
    for (let x = -7; x <= 7; x += 3.5) box(.2, 4.6, .2, M('#d0d4da'), x, 4.1, -7.85, g);
    const screens = []; const pos = [[-4.5, -2], [0, -2], [4.5, -2], [-4.5, 2.5], [0, 2.5], [4.5, 2.5]];
    for (const [x, z] of pos) { const d = new THREE.Group(); d.position.set(x, 0, z); g.add(d); box(3.2, .16, 1.8, M('#f2f2f2'), 0, 2.6, -1.0, d); for (const s of [-1, 1]) box(.12, 2.6, 1.6, M('#bfc5cc'), s * 1.5, 1.3, -1.0, d); box(1.8, 1.1, .1, M('#222'), 0, 3.4, -1.6, d); const sm = new THREE.MeshStandardMaterial({ color: '#2b7bf0', emissive: '#4a8cff', emissiveIntensity: .8 }); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.65, .95), sm); s.position.set(0, 3.4, -1.54); d.add(s); screens.push(sm); box(1, .05, .4, M('#333'), 0, 2.7, -.6, d); const ch = new THREE.Group(); d.add(ch); cyl(.9, .9, .25, M('#222'), 0, 1.3, .3, ch, 16); box(1.5, 1.6, .2, M('#222'), 0, 2.3, 1.0, ch); cyl(.08, .08, 1.2, M('#666'), 0, .6, .3, ch, 8); }
    const wc = new THREE.Group(); wc.position.set(8.5, 0, -6); g.add(wc); box(1.2, 2.8, 1.2, M('#e6e9ee'), 0, 1.4, 0, wc); cyl(.5, .5, 1.4, M('#7fc4ff', { transparent: true, opacity: .7, roughness: .1 }), 0, 3.5, 0, wc, 16);
    plant(g, -9, -7, 1.3); plant(g, 9, 6, 1.2);
    const pm = ceilingPanels(g, [[-5, -3], [0, -3], [5, -3], [-5, 3], [0, 3], [5, 3]]);
    const lights = interiorLights(g, [[0, 6.2, 0], [0, 6.2, 8]]);
    const spots = { center: { pos: [0, 0, 5.5] }, cooler: { pos: [7, 0, -5], yaw: 90 }, window: { pos: [0, 0, -6.2], yaw: 180 } };
    pos.forEach(([x, z], i) => spots['desk' + (i + 1)] = { pos: [x, 0, z + .3], yaw: 180, seat: 1.43 });
    return { group: g, interior: true, spots, setMood(m) { cm.map = cm.emissiveMap = m === 'night' ? cityN : city; cm.needsUpdate = true; for (const L of lights) L.intensity = m === 'night' ? 0 : 40; pm.emissiveIntensity = m === 'night' ? 0 : 1.4; for (const s of screens) s.emissiveIntensity = m === 'night' ? 1.6 : .8; }, nightLight: { pos: [0, 4, 3], color: '#5a7dff', intensity: 22 }, ambience: () => 'office' };
  },

  clinic(opts = {}) {
    const g = new THREE.Group(); room(g, { w: 16, d: 14, wall: '#e8f4f2', low: '#5ec2b7', floor: 'tiles', floorRep: 5 });
    const sw = windowPane(3, 2.4, g, 5, 4.4, -6.95);
    // dentist chair facing +x (patient reclines, head toward -x)
    const ch = new THREE.Group(); ch.position.set(-1, 0, -1.5); g.add(ch); const cm = M('#2f8fd8', { roughness: .4 });
    cyl(.7, .9, 1.0, M('#dfe4ea'), 0, .5, 0, ch, 16); const seat = mesh(new RoundedBoxGeometry(2.6, .5, 2.2, 2, .2), cm); seat.position.set(.4, 1.3, 0); ch.add(seat); const back = mesh(new RoundedBoxGeometry(.5, 3.2, 2.2, 2, .2), cm); back.position.set(-1.4, 2.6, 0); back.rotation.z = -.55; ch.add(back); const leg = mesh(new RoundedBoxGeometry(2.4, .4, 2.0, 2, .18), cm); leg.position.set(2.5, 1.05, 0); leg.rotation.z = -.25; ch.add(leg);
    const arm = new THREE.Group(); arm.position.set(-2.5, 0, -3); g.add(arm); cyl(.12, .12, 6, M('#bfc5cc'), 0, 3, 0, arm, 8); const lampHead = new THREE.Group(); lampHead.position.set(1.2, 6, 1.6); arm.add(lampHead); const lh = mesh(new THREE.CylinderGeometry(.7, .4, .4, 20), M('#dfe4ea')); lampHead.add(lh); const lamp = emissive('#fffbe8', 1.8); const lg = mesh(new THREE.CircleGeometry(.6, 20), lamp); lg.rotation.x = Math.PI / 2; lg.position.y = -.21; lampHead.add(lg); box(1.4, .1, .1, M('#bfc5cc'), .6, 6, .8, arm).rotation.y = -.9;
    const cab = new THREE.Group(); cab.position.set(0, 0, -6.2); g.add(cab); box(8, 2.6, 1.4, M('#ffffff'), 0, 1.3, 0, cab); box(8.2, .2, 1.6, M('#bfc5cc'), 0, 2.7, 0, cab); for (let i = 0; i < 4; i++) box(1.6, .1, .05, M('#888'), -3 + i * 2, 2, .72, cab);
    poster(g, -7.95, 4.4, 0, Math.PI / 2, 2.4, 3, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); c.fillStyle = '#5ec2b7'; c.fillRect(0, 0, w, 50); c.fillStyle = '#fff'; c.beginPath(); const x = w / 2, y = h * .55; c.moveTo(x - 50, y - 60); c.quadraticCurveTo(x, y - 90, x + 50, y - 60); c.lineTo(x + 40, y + 60); c.lineTo(x + 15, y + 60); c.lineTo(x, y + 10); c.lineTo(x - 15, y + 60); c.lineTo(x - 40, y + 60); c.closePath(); c.fill(); c.strokeStyle = '#5ec2b7'; c.lineWidth = 8; c.stroke(); });
    plant(g, 7, 5.5, 1.1);
    const lights = interiorLights(g, [[0, 6.2, 0], [0, 6.2, 8]]);
    return { group: g, interior: true, spots: { chair: { pos: [-.6, 0, -1.5], yaw: 90, seat: 1.55, recline: .45 }, doctor: { pos: [-.6, 0, -4.0], yaw: 0 }, center: { pos: [2, 0, 2] }, door: { pos: [6, 0, 4.5] } }, setMood(m) { sw(m); for (const L of lights) L.intensity = m === 'night' ? 0 : 40; lamp.emissiveIntensity = m === 'night' ? .4 : 1.8; }, nightLight: { pos: [5, 4, -3], color: '#6b8cff', intensity: 20 }, ambience: () => 'room' };
  },

  studio(opts = {}) {
    const g = new THREE.Group(); const c1 = opts.color || '#3a7bd5';
    const cyc = mesh(new THREE.CylinderGeometry(30, 30, 30, 48, 1, true, Math.PI * .5, Math.PI), M(c1, { side: THREE.BackSide, roughness: 1 }), false, true); cyc.position.set(0, 15, 0); g.add(cyc);
    ground(g, 80, 80, M(c1, { roughness: 1 }));
    return { group: g, interior: false, spots: { center: { pos: [0, 0, 4] }, left: { pos: [-3, 0, 4], yaw: 20 }, right: { pos: [3, 0, 4], yaw: -20 } }, crowd: { center: [0, 0, 14], yaw: 180 }, setMood() { }, noSky: true, bg: opts.color || '#3a7bd5', ambience: () => null };
  },
  farm(opts = {}) {
    const g = new THREE.Group(); const lights = [];
    ground(g, 900, 900, MT('#ffffff', 'grass', 110)); grassField(g, [[-60, 60, -60, 30]], { n: 4000, seed: 51, flowers: .1, skip: [[-3, 3, -20, 20], [-8, 8, -22, -10]] }); const anim = [birds(g, 6, 31, { center: [0, 30, -40] }), butterflies(g, 5, 32, [-8, 8, 0, 8])];
    const path = mesh(new THREE.PlaneGeometry(5, 40), M('#ffffff', { map: tex('dirt', 6), roughness: 1 }), false, true); path.rotation.x = -Math.PI / 2; path.position.set(0, .02, 0); g.add(path);
    const barn = new THREE.Group(); barn.position.set(0, 0, -16); g.add(barn); const red = M('#c0392b', { roughness: .8 });
    box(14, 8, 10, red, 0, 4, 0, barn); for (const s of [-1, 1]) { const rf = box(14.6, .35, 6.6, M('#5a5f66'), 0, 9.9, s * 2.6, barn); rf.rotation.x = s * .62; } const gable = mesh(new THREE.CylinderGeometry(5.9, 5.9, 13.9, 3, 1), red); gable.rotation.set(-Math.PI / 2, 0, Math.PI / 2); gable.position.y = 8 + 5.9 * .5; gable.scale.set(.62, 1, 1); barn.add(gable);
    const door = box(5, 6, .2, M('#8a2a1e'), 0, 3, 5.05, barn); void door; for (const s of [-1, 1]) { const x1 = box(.3, 6.6, .25, M('#ffffff'), s * 1.25, 3, 5.15, barn); x1.rotation.z = s * .7; } box(5.4, .3, .3, M('#ffffff'), 0, 6.1, 5.15, barn); box(2, 1.6, .2, M('#ffffff'), 0, 9.2, 5.05, barn);
    for (let i = -6; i <= 6; i++) { if (Math.abs(i) < 1) continue; cyl(.15, .15, 2.2, M('#8a6a45'), i * 2.4, 1.1, 2, g, 8); }
    for (const y of [1.0, 1.8]) for (const s of [-1, 1]) box(13, .18, .12, M('#a07a50'), s * 8.6, y, 2, g);
    for (const [x, z] of [[-7, -6], [-9, -4], [8, -7]]) { const h = cyl(1.1, 1.1, 1.8, M('#e3c25a', { roughness: 1 }), x, .9, z, g, 16); h.rotation.z = Math.PI / 2; }
    for (let i = 0; i < 10; i++) tree(g, -40 + i * 9, -34 - (i % 2) * 6, 1.4, i + 60);
    backdrop(g, { seed: 31 });
    const pole = new THREE.Group(); pole.position.set(4.5, 0, 2); g.add(pole); cyl(.18, .2, 2.6, M('#8a6a45'), 0, 1.3, 0, pole, 8);
    return { group: g, interior: false, spots: { barn: { pos: [0, 0, -9] }, field: { pos: [-3, 0, 5] }, center: { pos: [0, 0, 6] }, post: { pos: [4.5, 2.6, 2] }, fence: { pos: [7, 0, 3.4] } }, walkZone: { x: [-14, 14], z: [-8, -2] }, crowd: { center: [0, 0, 9], yaw: 180 }, autoWalkers: 0, setMood(m) { lampsMood(lights, m); }, update(t) { anim.forEach(a => a.update(t)); }, ambience: (m) => (m === 'night' ? 'crickets' : 'farm') };
  },

};
export const SET_NAMES = Object.keys(SETS);
