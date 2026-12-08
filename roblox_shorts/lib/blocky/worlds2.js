// More outdoor worlds for world({ kind }): forest, hills, beach, sports. Same rules as the other worlds: studs, people
// stand at y 0 around the origin (a flat clear spot of ~14 studs), the camera usually sits on the +z side looking toward
// -z, so each world puts its best view (the sea, the hills, the goal, the deep woods) toward -z. Every seed changes the
// layout (where the path bends, which landmark, how many trees, where the pier is), not only the colours.
import { T } from './core.js'
import { photoTree, pine, backdrop, grassField } from './places.js'
import { tree, house } from './world.js'
import { building } from './building.js'
import { model, hasModel } from './models.js'
import { TOWN_MODELS } from './places.js'

const rng = (seed) => { let s = 1 + ((seed * 7919 + 104729) % 2147483646); const f = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 5; i++) f(); return f }
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length]
const mat = (color, rough = 0.85, o = {}) => new T.MeshStandardMaterial({ color, roughness: rough, ...o })
function box(parent, w, h, d, color, x, y, z, tex) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof color === 'string' ? mat(color) : color); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (tex) m.userData.tex = tex; parent.add(m); return m }
const flat = (parent, w, d, color, x, y, z, tex) => { const m = box(parent, w, 0.1, d, color, x, y, z, tex); m.castShadow = false; return m }
const solid = (o) => { o.userData.solid = true; return o }
const tall = (kind, x, z, h, turn, tint = '#ffffff') => photoTree(kind, x, z, h, tint, turn) ?? (kind.startsWith('fir') ? pine(x, z, h / 15) : tree(x, z, h / 12, '#4fa046'))

function rock(r, s, color = '#8d93a3') { const m = new T.Mesh(new T.DodecahedronGeometry(s, 1), mat(color, 0.95)); m.scale.y = 0.55 + r() * 0.35; m.rotation.set(r() * 3, r() * 3, r() * 3); m.castShadow = m.receiveShadow = true; m.userData.tex = 'rock'; return m }
function bush(r, s, color) { const g = new T.Group(); for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.IcosahedronGeometry(s * (0.7 + r() * 0.4), 1), mat(color, 0.9)); b.position.set((i - 1) * s * 0.7, s * 0.6, (r() - 0.5) * s * 0.6); b.scale.y = 0.75; b.castShadow = true; b.userData.tex = 'leafygrass'; g.add(b) } return g }
function log(r, len, rad = 0.7) { const m = new T.Mesh(new T.CylinderGeometry(rad, rad * 1.05, len, 14), mat('#7a5232', 0.9)); m.rotation.z = Math.PI / 2; m.rotation.y = r() * Math.PI; m.position.y = rad; m.castShadow = m.receiveShadow = true; m.userData.tex = 'wood'; return m }
function mushroom(r) { const g = new T.Group(), s = 0.4 + r() * 0.5; const st = new T.Mesh(new T.CylinderGeometry(0.18 * s, 0.24 * s, 0.9 * s, 8), mat('#f4efe2')); st.position.y = 0.45 * s; g.add(st); const cap = new T.Mesh(new T.SphereGeometry(0.6 * s, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(pick(r, ['#d8322c', '#c8692c', '#e8b04a']))); cap.position.y = 0.85 * s; cap.castShadow = true; g.add(cap); return g }
/** A winding path: points every 6 studs along z, x drifting by the seed (through the origin). Returns x at a given z. */
function windingPath(r, amp = 10) { const a = r() * 6, f = 0.012 + r() * 0.012, b = r() * 6; return (z) => Math.sin(z * f + a) * amp * Math.min(1, Math.abs(z) / 40) + Math.sin(z * f * 2.3 + b) * amp * 0.3 * Math.min(1, Math.abs(z) / 40) }
function pathStrip(root, fx, z0, z1, w, color, tex, y = 0.03) { for (let z = z0; z < z1; z += 3) { const x0 = fx(z), x1 = fx(z + 3), m = flat(root, w, 3.4, color, (x0 + x1) / 2, y, z + 1.5, tex); m.rotation.y = -Math.atan2(x1 - x0, 3); m.userData.pathPiece = true } }
/** A smooth strip following x = fx(z) from z0 to z1, w wide, lying on the ground height h(x, z) (one mesh, no steps). */
function ribbon(fx, z0, z1, w, color, h = () => 0, lift = 0.08) {
  const P = [], U = [], I = []; let n = 0
  for (let z = z0; z <= z1; z += 2) { const x = fx(z), dx = fx(z + 1) - fx(z - 1), len = Math.hypot(dx, 2), nx = 2 / len, nz = -dx / len
    for (const s of [-1, 1]) { const px = x + nx * s * w / 2, pz = z + nz * s * w / 2; P.push(px, h(px, pz) + lift, pz); U.push((s + 1) / 2 * w, z - z0) }
    if (n) I.push(2 * n - 2, 2 * n, 2 * n - 1, 2 * n - 1, 2 * n, 2 * n + 1); n++ }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals()
  const m = new T.Mesh(g, mat(color, 0.95)); m.receiveShadow = true; m.userData.tex = 'ground'; m.userData.uvStuds = true; return m
}
function campfire(r) { const g = new T.Group(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, st = rock(r, 0.5, '#9a9ea8'); st.position.set(Math.sin(a) * 1.6, 0.25, Math.cos(a) * 1.6); g.add(st) } for (let i = 0; i < 4; i++) { const l = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 2.4, 8), mat('#6b4a34')); l.rotation.set(Math.PI / 2 - 0.5, (i * Math.PI) / 2, 0); l.position.y = 0.5; g.add(l) } const fl = new T.Mesh(new T.ConeGeometry(0.8, 2, 8), mat('#ffb02e', 0.5, { emissive: '#ff7a1a', emissiveIntensity: 1.2 })); fl.position.y = 1.1; g.add(fl); return g }
function cabin(r) { const g = new T.Group(), W = 16, D = 12, H = 8; for (let y = 0.6; y < H; y += 1.2) for (const [w, d, x, z] of [[W, 1.2, 0, D / 2], [W, 1.2, 0, -D / 2], [1.2, D, W / 2, 0], [1.2, D, -W / 2, 0]]) { const lg = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, Math.max(w, d) + 1.2, 10), mat('#8a5a32', 0.9)); if (w > d) lg.rotation.z = Math.PI / 2; else lg.rotation.x = Math.PI / 2; lg.position.set(x, y, z); lg.castShadow = lg.receiveShadow = true; lg.userData.tex = 'wood'; g.add(lg) }
  box(g, W, H, D, '#6b4628', 0, H / 2, 0, 'wood'); const sh = new T.Shape([new T.Vector2(-W / 2 - 1.5, 0), new T.Vector2(W / 2 + 1.5, 0), new T.Vector2(0, 5.5)]); const rf = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: D + 3, bevelEnabled: false }), mat('#4a4440')); rf.position.set(0, H, -D / 2 - 1.5); rf.castShadow = true; rf.userData.tex = 'shingle'; g.add(rf)
  box(g, 3, 6, 0.3, '#4a2e1a', 0, 3, D / 2 + 0.7, 'planks'); for (const x of [-5, 5]) { box(g, 3, 2.6, 0.3, '#ffe7a8', x, 4.6, D / 2 + 0.7); box(g, 3.6, 0.4, 0.5, '#5a3a22', x, 3.2, D / 2 + 0.8) } box(g, 2, 9, 2, '#8d93a3', W / 2 - 3, H + 3, -2, 'stone'); box(g, W + 4, 0.5, 5, '#a07c56', 0, 0.25, D / 2 + 3, 'planks'); return g }

/** Deep woods: a winding dirt trail through the origin, a clearing, firs and leafy trees, logs, rocks, ferns, mushrooms; a cabin, a campfire, a stream with a bridge or a lookout by seed. */
export function forest(TH, seed) {
  const root = new T.Group(), r = rng(seed + 11), keep = []
  flat(root, 900, 900, '#4f7d3a', 0, -0.05, 0, 'leafygrass')
  const fx = windingPath(r, 9 + r() * 8), clearR = 11 + r() * 5
  root.add(ribbon(fx, -260, 120, 4.5, '#8a6a4a', () => 0, 0.03))
  const clear = new T.Mesh(new T.CircleGeometry(clearR, 40), mat('#6f8a44', 0.95)); clear.rotation.x = -Math.PI / 2; clear.position.y = 0.015; clear.receiveShadow = true; clear.userData.tex = 'leafygrass'; root.add(clear)
  const water = pick(r, ['stream', 'none', 'stream', 'pond']), sx = (r() < 0.5 ? -1 : 1) * (18 + r() * 10)
  const wm = new T.MeshStandardMaterial({ color: '#3d8fb8', roughness: 0.12, metalness: 0.1 })
  if (water === 'stream') { const zb = -26 - r() * 20; for (let x = -300; x < 300; x += 4) { const z = zb + Math.sin(x * 0.03 + seed) * 8, m = flat(root, 4.4, 6, wm, x + 2, 0.04, z, null); m.userData.tex = 'none'; m.rotation.y = Math.cos(x * 0.03 + seed) * 0.24 } const bz = zb + Math.sin(fx(zb) * 0.03 + seed) * 8, bx = fx(bz), br = new T.Group(); box(br, 5, 0.5, 9, '#a07c56', 0, 0.6, 0, 'planks'); for (const s of [-1, 1]) { box(br, 0.3, 1.4, 9, '#8a6a4a', s * 2.4, 1.4, 0, 'wood') } br.position.set(bx, 0, bz); root.add(br); keep.push([bx, bz, 6]); root.userData.stream = zb }
  if (water === 'pond') { const px = -sx, pz = -24 - r() * 10, pr = 7 + r() * 3, pond = new T.Mesh(new T.CircleGeometry(pr, 40), wm); pond.rotation.x = -Math.PI / 2; pond.position.set(px, 0.04, pz); pond.userData.tex = 'none'; root.add(pond); keep.push([px, pz, pr + 2]); for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, st = rock(r, 0.6 + r() * 0.5); st.position.set(px + Math.sin(a) * (pr + 0.3), 0.2, pz + Math.cos(a) * (pr + 0.3)); root.add(st) } }
  // the landmark this forest has
  const lm = pick(r, ['cabin', 'campfire', 'lookout', 'cabin', 'fallen'])
  const lx = sx, lz = -30 - r() * 16
  if (lm === 'cabin') { const c = solid(cabin(r)); c.position.set(lx, 0, lz); c.rotation.y = -Math.sign(lx) * (0.3 + r() * 0.4); root.add(c); keep.push([lx, lz, 14]); const f = campfire(r); f.position.set(lx - Math.sign(lx) * 10, 0, lz + 12); root.add(f); keep.push([f.position.x, f.position.z, 4]) }
  if (lm === 'campfire') { const f = campfire(r); f.position.set(fx(-6) + 6, 0, -6); root.add(f); keep.push([f.position.x, -6, 4]); for (let i = 0; i < 3; i++) { const l = log(r, 4.5); l.position.set(f.position.x + Math.sin(i * 2.1) * 4.2, 0.7, -6 + Math.cos(i * 2.1) * 4.2); l.rotation.y = i * 2.1 + Math.PI / 2; root.add(l) } const tent = new T.Mesh(new T.ConeGeometry(4, 4.6, 4), mat(pick(r, ['#d8433b', '#f2a33a', '#2f7de8']), 0.8)); tent.rotation.y = Math.PI / 4; tent.position.set(-sx * 0.8, 2.3, -16); tent.castShadow = true; tent.userData.tex = 'fabric'; root.add(tent); keep.push([-sx * 0.8, -16, 5]) }
  if (lm === 'lookout') { const g = new T.Group(); for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) box(g, 0.7, 16, 0.7, '#7a5232', x, 8, z, 'wood'); box(g, 8, 0.6, 8, '#a07c56', 0, 16, 0, 'planks'); for (const s of [-1, 1]) { box(g, 8, 1.6, 0.3, '#8a6a4a', 0, 17, s * 4, 'wood'); box(g, 0.3, 1.6, 8, '#8a6a4a', s * 4, 17, 0, 'wood') } const rf = new T.Mesh(new T.ConeGeometry(6.4, 3, 4), mat('#5a3a2a')); rf.rotation.y = Math.PI / 4; rf.position.y = 21.6; rf.castShadow = true; g.add(rf); for (let k = 0; k < 8; k++) { const st = box(g, 1.6, 0.25, 0.8, '#a07c56', 3.6, 1 + k * 1.9, -3 + k * 0.75, 'planks'); st.rotation.x = 0 } g.position.set(lx, 0, lz); root.add(solid(g)); keep.push([lx, lz, 8]) }
  if (lm === 'fallen') { for (let i = 0; i < 2; i++) { const l = log(r, 14 + r() * 6, 1 + r() * 0.4); l.position.set(lx + i * 4, l.position.y, lz + i * 6); root.add(l); keep.push([lx + i * 4, lz + i * 6, 8]) } }
  // a sign at the trail head
  { const g = new T.Group(); box(g, 0.5, 4, 0.5, '#6b4a34', 0, 2, 0, 'wood'); const b = box(g, 4.6, 1.2, 0.3, '#a07c56', 1.6, 3.4, 0, 'planks'); b.rotation.z = 0.08; g.position.set(fx(8) + 4.5, 0, 8); root.add(g) }
  const off = (x, z, m) => Math.abs(x - fx(z)) < 4.5 + m || Math.hypot(x, z) < clearR + m || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + m) || (root.userData.stream != null && Math.abs(z - (root.userData.stream + Math.sin(x * 0.03 + seed) * 8)) < 4 + m)
  // trees: dense, near ones a mix of firs and leafy trees, firs further out
  const leafy = 0.2 + r() * 0.4; let n = 0
  for (let i = 0; i < 900 && n < 230; i++) { const a = r() * Math.PI * 2, d = clearR + 2 + Math.pow(r(), 0.7) * 150, x = Math.sin(a) * d, z = Math.cos(a) * d - 30; if (z > 60 || off(x, z, 2)) continue; const kind = d < 60 && r() < leafy ? 'island_tree_01' : pick(r, ['fir_a', 'fir_b', 'fir_c']); root.add(tall(kind, x, z, kind === 'island_tree_01' ? 15 + r() * 6 : 22 + r() * 14, r() * 6)); n++ }
  // the forest floor: ferns and bushes, rocks, logs, mushrooms
  const greens = ['#3f7d38', '#4a8c3a', '#2f6a30', '#5a9a42']
  for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * 120, z = 30 - r() * 120; if (off(x, z, 1)) continue; const k = r(); let o
    if (k < 0.5) o = bush(r, 0.9 + r() * 0.9, pick(r, greens)); else if (k < 0.68) o = rock(r, 0.6 + r() * 1.4); else if (k < 0.8) o = log(r, 3 + r() * 4, 0.45 + r() * 0.3); else o = mushroom(r)
    o.position.x = x; o.position.z = z; root.add(o) }
  grassField(root, r, '#4f7d3a', [-40, 40, -60, 30], (x, z) => off(x, z, 0.5), 2.2)
  backdrop(root, r, TH, 150)
  return root
}

/** Rolling hills: green hills rising all round a flat valley floor where people stand, trees and hedgerows on the slopes, a winding lane, a farmhouse on a hill, sheep, fences that follow the ground. */
export function hills(TH, seed) {
  const root = new T.Group(), r = rng(seed + 23), flatR = 34 + r() * 10
  const bumps = [...Array(14)].map(() => { const a = r() * Math.PI * 2, d = flatR + 30 + r() * 170; return [Math.sin(a) * d, Math.cos(a) * d - 40, 30 + r() * 60, 12 + r() * 36] })
  const H = (x, z) => { const d = Math.hypot(x, z + 10), w = Math.min(1, Math.max(0, (d - flatR) / 50)), k = w * w * (3 - 2 * w); let h = 0; for (const [bx, bz, rad, ht] of bumps) { const q = Math.hypot(x - bx, z - bz) / rad; if (q < 1.6) h += ht * Math.exp(-q * q * 1.4) } return h * k + Math.sin(x * 0.02 + seed) * Math.cos(z * 0.018) * 3 * k }
  const geo = new T.PlaneGeometry(900, 900, 220, 220); geo.rotateX(-Math.PI / 2); const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, H(pos.getX(i), pos.getZ(i)) - 0.05); geo.computeVertexNormals()
  const ground = new T.Mesh(geo, mat('#6aa84a', 0.95)); ground.receiveShadow = true; ground.userData.tex = 'grass'; ground.userData.terrain = true; root.add(ground)
  root.userData.heightAt = H
  // the lane: winds from the valley up and over the hills
  const fx = windingPath(r, 18); root.add(ribbon(fx, -300, 100, 5, '#b9a27c', H))
  // the farmhouse on the nearest hill behind, with a barn
  const [hx, hz] = bumps.filter(([x, z]) => z < -60).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]))[0] ?? [40, -120]
  const fh = house(0, 0, { w: 16, h: 10, d: 13, wall: pick(r, ['#f4f1e8', '#e8d9c0', '#f2e6b8']), roof: pick(r, ['#a8503a', '#5a4a48', '#3a4a6a']) }); fh.position.set(hx, H(hx, hz) - 0.3, hz); fh.rotation.y = -Math.atan2(hx, 60); fh.scale.setScalar(1.4); root.add(solid(fh))
  { const g = new T.Group(); box(g, 18, 11, 13, '#b5433a', 0, 5.5, 0, 'planks'); const sh = new T.Shape([new T.Vector2(-9.7, 0), new T.Vector2(9.7, 0), new T.Vector2(0, 6)]); const rf = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 14, bevelEnabled: false }), mat('#5a4a48')); rf.userData.tex = 'shingle'; rf.position.set(0, 11, -7); rf.castShadow = true; g.add(rf); box(g, 6, 7, 0.3, '#f4f1e8', 0, 3.5, 6.6); const bx = hx + 30, bz = hz + 8; g.position.set(bx, H(bx, bz) - 0.3, bz); g.rotation.y = -0.4; root.add(solid(g)) }
  // trees and hedgerows on the slopes, a lone big tree near the valley
  for (let i = 0; i < 160; i++) { const a = r() * Math.PI * 2, d = flatR + 8 + r() * 200, x = Math.sin(a) * d, z = Math.cos(a) * d - 30; if (Math.abs(x - fx(z)) < 6 || Math.hypot(x - hx, z - hz) < 24) continue; const t = tall(r() < 0.6 ? 'island_tree_01' : pick(r, ['fir_a', 'fir_b']), x, z, 12 + r() * 8, r() * 6); t.position.y = H(x, z) - 0.2; root.add(t) }
  { const a = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), x = Math.sin(a) * (flatR - 6), z = -Math.cos(a) * (flatR - 6) - 10, t = tall('island_tree_01', x, z, 24, 1); root.add(t) }
  // fences along the lane, following the ground
  for (const side of [-1, 1]) for (let z = -120; z < 40; z += 4) { const x = fx(z) + side * 5, y = H(x, z); if (Math.hypot(x, z + 10) < 12) continue; box(root, 0.3, 2, 0.3, '#8a6a4a', x, y + 1, z, 'wood'); const x2 = fx(z + 4) + side * 5, y2 = H(x2, z + 4); for (const yy of [0.8, 1.6]) { const rail = box(root, 0.16, 0.2, 4.1, '#a07c56', (x + x2) / 2, (y + y2) / 2 + yy, z + 2, 'wood'); rail.rotation.y = Math.atan2(x2 - x, 4); rail.rotation.x = -Math.atan2(y2 - y, 4) } }
  // sheep grazing on the slopes
  const sheep = (x, z) => { const g = new T.Group(); const b = new T.Mesh(new T.IcosahedronGeometry(1.3, 1), mat('#f4f2ea', 0.95)); b.scale.set(1.3, 0.9, 1); b.position.y = 1.5; b.castShadow = true; b.userData.tex = 'fabric'; g.add(b); box(g, 0.7, 0.8, 0.7, '#2a2626', 1.7, 1.8, 0); for (const [lx, lz] of [[-0.8, -0.5], [-0.8, 0.5], [0.8, -0.5], [0.8, 0.5]]) box(g, 0.3, 1, 0.3, '#2a2626', lx, 0.5, lz); g.position.set(x, H(x, z), z); g.rotation.y = r() * 6; return g }
  const fl = pick(r, [-1, 1]); for (let i = 0; i < 6 + Math.floor(r() * 8); i++) { const x = fl * (35 + r() * 50), z = -30 - r() * 60; root.add(sheep(x, z)) }
  // wild flowers in the valley
  grassField(root, r, '#6aa84a', [-30, 30, -40, 26], (x, z) => Math.abs(x - fx(z)) < 3.2 || Math.hypot(x, z + 10) > flatR - 2, 2)
  backdrop(root, r, TH, 230)
  return root
}

/** A palm tree: a curved ringed trunk, a crown of drooping fronds, coconuts. */
function palm(r, h = 14) {
  const g = new T.Group(), lean = (r() - 0.5) * 0.5, n = 9; let x = 0, y = 0, z = 0
  for (let i = 0; i < n; i++) { const s = new T.Mesh(new T.CylinderGeometry(0.42 - i * 0.02, 0.5 - i * 0.02, h / n + 0.1, 10), mat(i % 2 ? '#8a6a4a' : '#9a7a54', 0.9)); const a = lean * (i / n); x += Math.sin(a) * h / n; y += Math.cos(a) * h / n; s.position.set(x - Math.sin(a) * h / n / 2, y - h / n / 2, z); s.rotation.z = -a; s.castShadow = true; s.userData.tex = 'wood'; g.add(s) }
  for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2 + r() * 0.3, len = 6 + r() * 1.5, up = 0.5 + r() * 0.4, geo = new T.PlaneGeometry(len, 2.2, 14, 4), p = geo.attributes.position
    for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + len / 2) / len, v = p.getY(i) / 1.1, wdt = Math.sin(Math.min(1, u * 1.15) * Math.PI) * (1 - u * 0.5), saw = 1 - 0.35 * Math.abs(Math.sin(u * 40)); p.setXYZ(i, u * len, up * u * len * 0.5 - u * u * len * 0.75, v * 1.1 * wdt * saw); }
    geo.translate(0, 0, 0); geo.computeVertexNormals(); const lf = new T.Mesh(geo, mat(k % 2 ? '#3f9a3a' : '#4fae44', 0.75, { side: T.DoubleSide })); lf.castShadow = true; lf.rotation.y = a; lf.position.set(x, y, z); lf.userData.tex = 'none'; g.add(lf) }
  for (let k = 0; k < 3; k++) { const c = new T.Mesh(new T.SphereGeometry(0.38, 10, 8), mat('#5a3a22')); c.position.set(x + Math.sin(k * 2.1) * 0.5, y - 0.5, z + Math.cos(k * 2.1) * 0.5); g.add(c) }
  g.userData.tree = true; return g
}
function umbrella(r) { const g = new T.Group(), c = pick(r, ['#e8574c', '#2f7de8', '#f2b233', '#2e9c6a', '#ff7fb0']); box(g, 0.2, 5.2, 0.2, '#f4f4f4', 0, 2.6, 0); const top = new T.Group(); for (let i = 0; i < 8; i++) { const p = new T.Mesh(new T.ConeGeometry(3.4, 1.2, 8, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), mat(i % 2 ? '#ffffff' : c, 0.8, { side: T.DoubleSide })); top.add(p) } top.position.y = 5.4; top.rotation.z = (r() - 0.5) * 0.3; g.add(top); const tw = box(g, 2.2, 0.06, 4.6, pick(r, ['#ff7fb0', '#3ab0e8', '#f2d23a', '#7d5bd6']), 2.4, 0.04, 0.6, 'fabric'); tw.castShadow = false; return g }

/** The beach: sand where people stand, the sea toward -z all the way to the horizon, a foam line, palms, umbrellas and towels, a lifeguard tower, a wooden pier, rocks, beach huts and a sandcastle by seed. */
export function beach(TH, seed) {
  const root = new T.Group(), r = rng(seed + 37), shore = -22 - r() * 10
  flat(root, 900, 900, '#e8d6a8', 0, -0.05, 200, 'sand')
  // the wet sand, the foam, the sea (shallow turquoise near, deep blue far)
  flat(root, 900, 7, '#c9b48a', 0, -0.03, shore + 2, 'sand')
  const foam = flat(root, 900, 1.4, new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, transparent: true, opacity: 0.85 }), 0, 0.0, shore - 1.2, null); foam.userData.tex = 'none'
  const sea = new T.Mesh(new T.PlaneGeometry(2400, 1200), new T.ShaderMaterial({ uniforms: {}, transparent: false, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; void main(){ float d = clamp((${(shore - 1.9).toFixed(2)} - vW.z) / 160., 0., 1.); vec3 near = vec3(.27,.78,.80), far = vec3(.08,.36,.62); vec3 c = mix(near, far, pow(d, .55)); float w = sin(vW.x*.35 + vW.z*.9)*.5+.5; c += (w*w*w)*.05*(1.-d); float h = clamp((-vW.z - 300.) / 700., 0., 1.); c = mix(c, vec3(.62,.75,.86), h*.6); gl_FragColor = vec4(pow(c, vec3(2.2)), 1.); }` }))
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.08, shore - 1.9 - 600); sea.userData.tex = 'none'; sea.userData.water = true; root.add(sea)
  const keep = []
  // the pier: wooden planks on posts out into the sea, on one side
  const ps = r() < 0.5 ? -1 : 1, pxx = ps * (30 + r() * 20); { const g = new T.Group(); box(g, 7, 0.5, 80, '#a07c56', 0, 1.8, -40, 'planks'); for (let z = 0; z > -80; z -= 6) for (const s of [-1, 1]) box(g, 0.6, 4, 0.6, '#6b4a34', s * 3.2, 0, z, 'wood'); for (const s of [-1, 1]) box(g, 0.25, 1.2, 80, '#8a6a4a', s * 3.4, 2.6, -40, 'wood'); g.position.set(pxx, 0, shore + 6); root.add(solid(g)) }
  // the lifeguard tower
  { const g = new T.Group(), lx = -ps * (16 + r() * 10), lz = shore + 14; for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) box(g, 0.4, 6, 0.4, '#f4f4f4', x, 3, z); box(g, 4.4, 0.4, 4.4, '#f4f4f4', 0, 6.2, 0, 'planks'); box(g, 4, 3, 3.6, '#e8382c', 0, 8, 0, 'planks'); box(g, 3, 1.4, 0.2, '#bfe3ff', 0, 8.4, -1.85); const rf = new T.Mesh(new T.ConeGeometry(3.6, 1.6, 4), mat('#f4f4f4')); rf.rotation.y = Math.PI / 4; rf.position.y = 10.3; g.add(rf); box(g, 0.12, 4, 0.12, '#cfd4dc', 2, 12, 0); box(g, 1.6, 1, 0.06, '#e8382c', 2.8, 13.4, 0); for (let k = 0; k < 6; k++) box(g, 2, 0.2, 0.7, '#f4f4f4', 0, 0.9 + k, 2.6 + k * 0.6); g.position.set(lx, 0, lz); root.add(solid(g)); keep.push([lx, lz, 6]) }
  // palms along the back of the beach and a few near
  for (let i = 0; i < 26; i++) { const x = -150 + i * 12 + (r() - 0.5) * 6, z = 30 + r() * 30; root.add(Object.assign(palm(r, 12 + r() * 7), {}).translateX(x).translateZ(z)) }
  for (let i = 0; i < 5; i++) { const x = (r() < 0.5 ? -1 : 1) * (14 + r() * 40), z = shore + 18 + r() * 30; if (keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + 3)) continue; const p = palm(r, 11 + r() * 6); p.position.set(x, 0, z); root.add(p); keep.push([x, z, 2]) }
  // umbrellas and towels, a beach ball, a sandcastle
  for (let i = 0; i < 12; i++) { const x = (r() - 0.5) * 140, z = shore + 8 + r() * 30; if (Math.hypot(x, z) < 10 || Math.abs(x - pxx) < 7 || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + 3)) continue; const u = umbrella(r); u.position.set(x, 0, z); u.rotation.y = r() * 6; root.add(u); keep.push([x, z, 4]) }
  { const ball = new T.Mesh(new T.SphereGeometry(0.8, 16, 12), mat('#ffffff', 0.5)); const cols = ['#e8382c', '#2f7de8', '#f2d23a']; ball.material = cols.map((c) => mat(c, 0.5))[Math.floor(r() * 3)]; ball.position.set(7 + r() * 6, 0.8, shore + 10); ball.castShadow = true; root.add(ball) }
  { const g = new T.Group(), cx = -8 - r() * 8, cz = shore + 9; for (const [x, z, s] of [[0, 0, 1.6], [-2, -1, 1], [2, -1, 1], [0, 1.8, 0.9]]) { const t = new T.Mesh(new T.CylinderGeometry(s * 0.8, s, s * 1.8, 8), mat('#d9c08a', 0.95)); t.position.set(x, s * 0.9, z); t.castShadow = true; t.userData.tex = 'sand'; g.add(t); const tp = new T.Mesh(new T.ConeGeometry(s * 0.85, s, 8), mat('#d9c08a', 0.95)); tp.position.set(x, s * 2.3, z); tp.userData.tex = 'sand'; g.add(tp) } const fl = box(g, 0.08, 1.4, 0.08, '#6b4a34', 0, 4.6, 0); box(g, 0.8, 0.5, 0.04, '#e8382c', 0.4, 5.1, 0); g.position.set(cx, 0, cz); root.add(g) }
  // beach huts in a row behind, by seed
  if (r() < 0.7) { const cols = ['#ff7fb0', '#3ab0e8', '#f2d23a', '#7cc242', '#f07a1a', '#b06bff']; for (let i = 0; i < 7; i++) { const g = new T.Group(), c = cols[(i + Math.floor(seed)) % cols.length]; box(g, 6, 6, 6, c, 0, 3, 0, 'planks'); for (let k = -2; k <= 2; k++) box(g, 0.2, 6, 0.1, '#ffffff', k * 1.2, 3, 3.05); const sh = new T.Shape([new T.Vector2(-3.6, 0), new T.Vector2(3.6, 0), new T.Vector2(0, 2.6)]); const rf = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 7, bevelEnabled: false }), mat('#f4f4f4')); rf.position.set(0, 6, -3.5); rf.castShadow = true; g.add(rf); box(g, 2.4, 4, 0.2, '#ffffff', 0, 2, 3.1, 'planks'); g.position.set(-ps * (40 + i * 8), 0, shore + 50 + r() * 3); g.rotation.y = Math.PI; root.add(solid(g)) } }
  // rocks at both ends of the beach
  for (let i = 0; i < 24; i++) { const s = (i % 2 ? 1 : -1), x = s * (110 + r() * 60), z = shore - 10 + r() * 50, k = rock(r, 3 + r() * 6, '#7a7468'); k.position.set(x, 0.5, z); root.add(k) }
  // far headlands and an island on the horizon
  for (const [x, z, w, h] of [[-640, -640, 150, 26], [680, -700, 170, 32], [260 + r() * 160, -780, 90, 12]]) { const m = new T.Mesh(new T.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#6a8a80', 0.95));   /* far and low, hazy: headlands on the horizon, never a green dome over the shot */ m.scale.set(w, h, w * 0.5); m.position.set(x, -2, z); m.userData.backdrop = true; m.userData.tex = 'leafygrass'; root.add(m) }
  return root
}

/** A sports ground: a football pitch around the origin (people stand at the centre circle), goals with nets, a running track, a basketball court, stands, floodlights, a scoreboard, team benches, fences. */
export function sports(TH, seed) {
  const root = new T.Group(), r = rng(seed + 53), W = 60, L = 96, kit = pick(r, [['#e8382c', '#2f7de8'], ['#f2b233', '#2e9c6a'], ['#7d5bd6', '#f07a1a']])
  flat(root, 900, 900, '#5f9a45', 0, -0.06, 0, 'grass')
  // the pitch: mown stripes and white lines
  for (let i = 0; i < 12; i++) { const m = flat(root, W, L / 12, i % 2 ? '#4f9a3c' : '#5aa846', 0, -0.02, -L / 2 + (i + 0.5) * L / 12, 'grass'); m.receiveShadow = true }
  const line = (w, d, x, z) => flat(root, w, d, '#f4f4f4', x, 0.0, z, 'none')
  line(W, 0.4, 0, -L / 2); line(W, 0.4, 0, L / 2); line(0.4, L, -W / 2, 0); line(0.4, L, W / 2, 0); line(W, 0.4, 0, 0)
  { const ring = new T.Mesh(new T.RingGeometry(9, 9.4, 64), mat('#f4f4f4')); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; root.add(ring) }
  for (const s of [-1, 1]) { line(32, 0.4, 0, s * (L / 2 - 14)); line(0.4, 14, -16, s * (L / 2 - 7)); line(0.4, 14, 16, s * (L / 2 - 7)); line(14, 0.4, 0, s * (L / 2 - 5)); line(0.4, 5, -7, s * (L / 2 - 2.5)); line(0.4, 5, 7, s * (L / 2 - 2.5))
    // goals: white frame, a net of thin strands
    const g = new T.Group(); for (const x of [-6, 6]) box(g, 0.35, 6, 0.35, '#ffffff', x, 3, 0); box(g, 12.4, 0.35, 0.35, '#ffffff', 0, 6, 0); const nm = new T.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.6, transparent: true, opacity: 0.55 })
    for (let x = -6; x <= 6; x += 1) { const st = new T.Mesh(new T.BoxGeometry(0.05, 6, 0.05), nm); st.position.set(x, 3, -3.5); g.add(st) } for (let y = 0.5; y <= 6; y += 1) { const st = new T.Mesh(new T.BoxGeometry(12, 0.05, 0.05), nm); st.position.set(0, y, -3.5); g.add(st) } for (let y = 0.5; y <= 6; y += 1) for (const x of [-6, 6]) { const st = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 3.5), nm); st.position.set(x, y, -1.75); g.add(st) }
    g.position.set(0, 0, s * L / 2); g.rotation.y = s < 0 ? 0 : Math.PI; root.add(solid(g)) }
  // the running track round the pitch
  const tr = new T.Mesh(new T.RingGeometry(1, 1.16, 96), mat('#c0553f', 0.9)); tr.rotation.x = -Math.PI / 2; tr.scale.set(W * 0.82, L * 0.6, 1); tr.position.y = -0.04; tr.receiveShadow = true; tr.userData.tex = 'concrete'; root.add(tr)
  // the stands on one side, with a roof, crowd blocks in the team colours
  const ss = r() < 0.5 ? -1 : 1; { const g = new T.Group(); for (let k = 0; k < 7; k++) { box(g, 70, 1.2, 2.6, '#9aa0a8', 0, 0.6 + k * 1.2, k * 2.6, 'concrete'); for (let i = 0; i < 26; i++) if (r() < 0.6) box(g, 1.2, 1.6, 1, pick(r, [...kit, '#f4f4f4', '#1c1c22']), -32 + i * 2.6 + r() * 0.6, 1.9 + k * 1.2, k * 2.6, 'fabric') } box(g, 74, 0.6, 22, '#cfd4dc', 0, 14, 7.5); for (const x of [-35, 0, 35]) box(g, 0.8, 14, 0.8, '#5a5d63', x, 7, 17); g.position.set(ss * (W / 2 + 22), 0, 0); g.rotation.y = ss > 0 ? Math.PI / 2 : -Math.PI / 2; root.add(solid(g)) }
  // team benches on the other side
  for (const z of [-8, 8]) { const g = new T.Group(); box(g, 9, 0.6, 2, '#2b2f3c', 0, 1.6, 0); box(g, 10, 4, 0.3, new T.MeshStandardMaterial({ color: '#cfe3ff', roughness: 0.1, transparent: true, opacity: 0.35 }), 0, 2.6, -1.4).castShadow = false; box(g, 10, 0.3, 3, kit[z < 0 ? 0 : 1], 0, 4.6, -0.2); g.position.set(-ss * (W / 2 + 6), 0, z * 1.6); g.rotation.y = ss > 0 ? Math.PI / 2 : -Math.PI / 2; root.add(solid(g)) }
  // a basketball court beside the pitch
  { const g = new T.Group(), cw = 30, cl = 50; flat(g, cw, cl, '#2f6aa8', 0, 0.02, 0, 'concrete'); flat(g, cw - 6, cl - 6, '#d8823a', 0, 0.04, 0, 'concrete'); for (const s of [-1, 1]) { box(g, 0.5, 10, 0.5, '#5a5d63', 0, 5, s * (cl / 2 - 2)); box(g, 6, 4, 0.3, '#f4f4f4', 0, 10, s * (cl / 2 - 3)); const hoop = new T.Mesh(new T.TorusGeometry(1, 0.1, 8, 20), mat('#e8572c')); hoop.rotation.x = Math.PI / 2; hoop.position.set(0, 9, s * (cl / 2 - 4.4)); g.add(hoop) } g.position.set(-ss * (W / 2 + 44), 0, -40); root.add(solid(g)) }
  // floodlights in the four corners, a scoreboard behind a goal
  for (const [x, z] of [[-W / 2 - 14, -L / 2 - 10], [W / 2 + 14, -L / 2 - 10], [-W / 2 - 14, L / 2 + 10], [W / 2 + 14, L / 2 + 10]]) { const g = new T.Group(); box(g, 1, 40, 1, '#8a9099', 0, 20, 0); box(g, 8, 5, 1, '#3a3d42', 0, 41, 0); for (let i = 0; i < 6; i++) box(g, 1, 1, 0.3, '#fff8d8', -2.5 + (i % 3) * 2.5, 40 + Math.floor(i / 3) * 2, 0.6).material = mat('#fff8d8', 0.5, { emissive: '#fff2b0', emissiveIntensity: 0.5 }); g.position.set(x, 0, z); g.lookAt(0, 0, 0); root.add(solid(g)) }
  { const g = new T.Group(); for (const x of [-8, 8]) box(g, 0.8, 12, 0.8, '#5a5d63', x, 6, 0); box(g, 22, 8, 1, '#1c1c22', 0, 15, 0); for (const [x, c] of [[-5.5, kit[0]], [5.5, kit[1]]]) box(g, 6, 4, 0.2, c, x, 15, 0.6); g.position.set(0, 0, -L / 2 - 26); root.add(solid(g)) }
  // the fence round the ground and trees beyond
  for (const [w, d, x, z] of [[W + 70, 0.2, 0, -L / 2 - 18], [0.2, L + 36, -W / 2 - 40, 0], [0.2, L + 36, W / 2 + 40, 0]]) { const m = box(root, w, 4, d, new T.MeshStandardMaterial({ color: '#7a8088', roughness: 0.5, metalness: 0.4, transparent: true, opacity: 0.45 }), x, 2, z); m.castShadow = false }
  for (let i = 0; i < 60; i++) { const a = r() * Math.PI * 2, d = 110 + r() * 80, x = Math.sin(a) * d, z = Math.cos(a) * d - 20; root.add(tall(r() < 0.5 ? 'island_tree_01' : pick(r, ['fir_a', 'fir_b']), x, z, 14 + r() * 8, r() * 6)) }
  // a ball on the centre spot
  { const b = new T.Mesh(new T.IcosahedronGeometry(0.55, 1), mat('#f4f4f4', 0.6)); b.position.set(2.5, 0.55, 1.5); b.castShadow = true; b.userData.prop = 'ball'; root.add(b) }
  backdrop(root, r, TH, 200)
  return root
}

// ---------------------------------------------------------------- landmarks (towns put them in their parks; worlds use them too)
export function clockTower(r) { const g = new T.Group(), c = pick(r, ['#c9a46a', '#b5553a', '#e8dcc8', '#9aa0a8']); box(g, 9, 34, 9, c, 0, 17, 0, pick(r, ['brick', 'stone'])); box(g, 10, 1, 10, '#e8e4dc', 0, 34.5, 0); box(g, 10.4, 1.2, 10.4, '#e8e4dc', 0, 0.6, 0, 'stone')
  const rf = new T.Mesh(new T.ConeGeometry(7.6, 10, 4), mat(pick(r, ['#3a4a6a', '#2e6a4a', '#5a4a48']))); rf.rotation.y = Math.PI / 4; rf.position.y = 40; rf.castShadow = true; rf.userData.tex = 'shingle'; g.add(rf)
  for (const [rx, rz, ry] of [[0, 4.6, 0], [0, -4.6, Math.PI], [4.6, 0, Math.PI / 2], [-4.6, 0, -Math.PI / 2]]) { const fc = new T.Mesh(new T.CircleGeometry(3, 36), mat('#fffaf0', 0.5)); fc.position.set(rx * 1.01, 28, rz * 1.01); fc.rotation.y = ry; fc.userData.tex = 'none'; g.add(fc); const rim = new T.Mesh(new T.TorusGeometry(3, 0.25, 6, 36), mat('#22242c')); rim.position.copy(fc.position); rim.rotation.y = ry; g.add(rim)
    for (const [len, ang] of [[2.2, 0.9], [1.5, 3.1]]) { const h = new T.Mesh(new T.BoxGeometry(0.28, len, 0.1), mat('#22242c')); h.geometry.translate(0, len / 2, 0); h.position.set(rx * 1.03, 28, rz * 1.03); h.rotation.set(0, ry, ang); g.add(h) } }
  for (const y of [10, 18]) for (const [rx, rz, ry] of [[0, 4.55, 0], [0, -4.55, Math.PI]]) { const w = box(g, 2, 3.4, 0.2, '#3a5a7a', rx, y, rz); w.rotation.y = ry }
  g.userData.landmark = 'clock tower'; return solid(g) }
export function gazebo(r) { const g = new T.Group(), c = pick(r, ['#f4f4f4', '#f4e9d8']); const fl = new T.Mesh(new T.CylinderGeometry(7, 7.3, 1, 8), mat('#a07c56')); fl.position.y = 0.5; fl.userData.tex = 'planks'; g.add(fl)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; if (i === 2) continue; box(g, 0.5, 7, 0.5, c, Math.cos(a) * 6.4, 4.5, Math.sin(a) * 6.4); const rl = box(g, 4.8, 0.3, 0.25, c, Math.cos(a + 0.39) * 6.2, 2.6, Math.sin(a + 0.39) * 6.2); rl.rotation.y = -(a + 0.39) + Math.PI / 2 }
  const rf = new T.Mesh(new T.ConeGeometry(8.4, 4, 8), mat(pick(r, ['#5a7a9a', '#2e6a4a', '#a8503a']))); rf.position.y = 10; rf.castShadow = true; rf.userData.tex = 'shingle'; g.add(rf); g.userData.landmark = 'gazebo'; return solid(g) }
export function statue(r) { const g = new T.Group(), bronze = new T.MeshStandardMaterial({ color: pick(r, ['#b08a3a', '#6f8f7a', '#c9c9c9']), roughness: 0.35, metalness: 0.6 }); box(g, 5, 5, 5, '#a9adb5', 0, 2.5, 0, 'stone'); box(g, 6, 0.6, 6, '#9aa0a8', 0, 0.3, 0, 'stone')
  const body = new T.Mesh(new T.BoxGeometry(2.4, 3.2, 1.2), bronze); body.position.y = 7.2; g.add(body); for (const sx of [-0.6, 0.6]) { const l = new T.Mesh(new T.BoxGeometry(1.1, 2.6, 1.1), bronze); l.position.set(sx, 4.3 + 0.2, 0); g.add(l) } const hd = new T.Mesh(new T.BoxGeometry(1.5, 1.5, 1.5), bronze); hd.position.y = 9.6; g.add(hd)
  const arm = new T.Mesh(new T.BoxGeometry(0.9, 3, 0.9), bronze); arm.position.set(1.7, 9, 0); arm.rotation.z = 2.6; g.add(arm); const arm2 = new T.Mesh(new T.BoxGeometry(0.9, 2.6, 0.9), bronze); arm2.position.set(-1.65, 7.2, 0); g.add(arm2); g.traverse((o) => { if (o.isMesh) o.castShadow = true }); g.userData.landmark = 'statue'; return solid(g) }
export function waterTower(r) { const g = new T.Group(); for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) box(g, 0.6, 26, 0.6, '#8a9099', x, 13, z); const tk = new T.Mesh(new T.CylinderGeometry(7, 7, 10, 24), mat(pick(r, ['#9fc4e8', '#e8e4dc', '#c8392f']), 0.5)); tk.position.y = 31; tk.castShadow = true; g.add(tk)
  const tp = new T.Mesh(new T.ConeGeometry(7.4, 4, 24), tk.material); tp.position.y = 38; g.add(tp); for (const y of [9, 18]) { box(g, 9, 0.4, 0.4, '#8a9099', 0, y, -4); box(g, 9, 0.4, 0.4, '#8a9099', 0, y, 4) } g.userData.landmark = 'water tower'; return solid(g) }

/** A big park with a playground: winding paths, a lake with ducks, a playground (slides, swings, climbing frame, roundabout, sandpit, see-saw), an ice-cream cart, benches, a gazebo or a statue, picnic blankets, trees all round. */
/** Real park pieces from Shuriken Studio's free town kits (allowed by the studio; fetched per story, never shipped). */
export const PARK_IDS = ['park-gazebo', 'park-footbridge', 'town-dog-park', 'town-flower-bed-set', 'park-picnic-area', 'outdoor-fitness-park', 'founder-statue-monument', 'town-streetlight-set', 'low-poly-skate-park', 'low-poly-playground-set', 'park-fish-fountain', 'low-poly-park-props', 'low-poly-food-truck', 'street-hot-dog-cart', 'street-market-tents', 'green-newsstand-kiosk', 'low-poly-duck-pond', 'low-poly-fruit-trees', 'japanese-koi-garden', 'red-arched-garden-bridge', 'zen-rock-garden', 'japanese-bamboo-garden-set', 'village-square-fountain'].map((n) => 'sk-' + n)
export const PARK_TYPES = ['playground', 'plaza', 'pond', 'garden', 'sports', 'fair']
const SEASONS = { spring: { grass: '#6cc04f', leaf: '#ffffff' }, summer: { grass: '#5fae48', leaf: '#ffffff' }, late: { grass: '#86ad40', leaf: '#f4ecc0' }, autumn: { grass: '#8fa848', leaf: '#ffb26a' } }

/** A town park. Every seed is a different KIND of park, each with its own signature pieces, ground, season and horizon
 * (globalThis.FK_PARK = '<type>' asks for one): playground (play set, duck pond), plaza (paved square, fountain, flower
 * beds, lamps, kiosks, town skyline), pond (big lake, footbridge, gazebo, picnic), garden (koi garden, red bridge, zen
 * garden, bamboo, gravel, blossom trees), sports (skate park, fitness park, dog park, court, food truck), fair (market
 * tents, food truck, carts, bunting). Real Shuriken pieces when they are fetched; the engine's own when not. */
export const parkType = (v) => { const w = String(v ?? '').toLowerCase(); return PARK_TYPES.find((t) => w.includes(t)) ?? (/japan|koi|zen|bamboo|blossom|cherry/.test(w) ? 'garden' : /skate|fitness|gym|dog|court|basket/.test(w) ? 'sports' : /fountain|square|statue|city park/.test(w) ? 'plaza' : /lake|duck|bridge|picnic|gazebo/.test(w) ? 'pond' : /market|food|truck|festival|carnival|stall/.test(w) ? 'fair' : /swing|slide|kids|play/.test(w) ? 'playground' : null) }
export function park(TH, seed, variant) {
  const r = rng(seed + 71), type = parkType(variant) ?? parkType(globalThis.FK_PARK) ?? pick(r, PARK_TYPES)
  if (type === 'playground' && !hasModel('sk-low-poly-playground-set')) return parkClassic(TH, seed)
  const root = new T.Group(), keep = [[0, 0, 14]], season = type === 'garden' ? pick(r, ['spring', 'summer']) : pick(r, ['spring', 'summer', 'summer', 'late', 'autumn']), SE = SEASONS[season]
  const leaf = type === 'garden' && season === 'spring' ? '#ffc8da' : SE.leaf   // blossom in a spring garden
  root.userData.parkType = type; root.userData.season = season
  const face = (x, z) => Math.atan2(-x, -z)   // a piece's front (+z) turned toward the middle, where the story stands
  const put = (n, x, z, { ry = face(x, z), s = 1, rad } = {}) => { const id = 'sk-' + n; if (!hasModel(id)) return null; const m = model(id); m.scale.multiplyScalar(s); m.position.set(x, 0, z); m.rotation.y = ry; m.userData.fixed = true; root.add(solid(m)); const b = new T.Box3().setFromObject(m), sz = b.getSize(new T.Vector3()); keep.push([x, z, rad ?? Math.max(sz.x, sz.z) * 0.55]); return m }
  const free = (x, z, rr = 4) => !keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + rr)
  const paved = { plaza: '#cfc6b8', sports: '#b9bcc2', garden: '#c9b98f' }[type]
  flat(root, 900, 900, SE.grass, 0, -0.05, 0, 'grass')
  if (paved) { const sq = flat(root, type === 'garden' ? 44 : 64, type === 'garden' ? 40 : 56, paved, 0, 0.02, -6, type === 'garden' ? 'sand' : 'concrete'); sq.receiveShadow = true }
  const fx = windingPath(r, type === 'plaza' ? 0 : 9); if (type !== 'plaza') root.add(ribbon(fx, -200, 90, 4.5, type === 'garden' ? '#bfb6a4' : '#d9c9a0', () => 0, 0.03))
  else for (const [w, d] of [[5, 260], [260, 5]]) flat(root, w, d, '#bdb3a2', 0, 0.025, -6, 'concrete')   // the plaza's two straight paved walks
  const L = (n, x, z, o) => put(n, x, z, o)
  if (type === 'playground') { L('low-poly-playground-set', (r() < 0.5 ? -1 : 1) * 30, -34); L('low-poly-duck-pond', -keep[1][0] * 0.9, -26); L(pick(r, ['park-gazebo', 'founder-statue-monument']), r() < 0.5 ? -46 : 46, -64); L('park-picnic-area', (r() < 0.5 ? -1 : 1) * 40, 4) }
  if (type === 'plaza') { L(pick(r, ['park-fish-fountain', 'village-square-fountain']), 0, -28); for (const sx of [-1, 1]) L('town-flower-bed-set', sx * 25, -16); for (const sx of [-1, 1]) L('town-streetlight-set', sx * 14, -12, { rad: 3 }); L('green-newsstand-kiosk', -28, 6); L('street-hot-dog-cart', 27, 4); L('founder-statue-monument', 0, -70) }
  if (type === 'pond') { const lx = (r() < 0.5 ? -1 : 1) * 8, lz = -46, lr = 24, lake = new T.Mesh(new T.CircleGeometry(lr, 48), new T.MeshStandardMaterial({ color: '#3fa8d8', roughness: 0.12, metalness: 0.1 })); lake.rotation.x = -Math.PI / 2; lake.position.set(lx, 0.05, lz); lake.scale.y = 0.7; root.add(lake); keep.push([lx, lz, lr]); for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, k = rock(r, 0.7 + r() * 0.5); k.position.set(lx + Math.cos(a) * (lr + 0.3), 0.2, lz + Math.sin(a) * (lr + 0.3) * 0.7); root.add(k) }
    L('park-footbridge', lx, lz + 12, { ry: Math.PI / 2 * (r() < 0.5 ? 1 : -1), rad: 6 }); L('park-gazebo', -lx * 4.5, -24); L('park-picnic-area', lx * 4.5 + (lx > 0 ? 6 : -6), -10); L('low-poly-fruit-trees', -lx * 5, 14) }
  if (type === 'garden') { L('japanese-koi-garden', 0, -44); L('red-arched-garden-bridge', (r() < 0.5 ? -1 : 1) * 30, -14); L('zen-rock-garden', -keep[keep.length - 1][0] * 0.95, -12); const bs = r() < 0.5 ? -1 : 1; L('japanese-bamboo-garden-set', bs * 52, -50); L('japanese-bamboo-garden-set', -bs * 50, 18); L('red-arched-garden-bridge', -bs * 4, -78) }   // bamboo on two sides and a second bridge far back: the garden reads from every camera direction
  if (type === 'sports') { const sx = r() < 0.5 ? -1 : 1; L('low-poly-skate-park', sx * 40, -32); L('outdoor-fitness-park', -sx * 40, -30); L('town-dog-park', sx * 20, -84); L('low-poly-food-truck', -sx * 30, 8); for (const k of [-1, 1]) L('town-streetlight-set', k * 16, -12, { rad: 3 }) }
  if (type === 'fair') { for (const [x, z] of [[-24, -20], [0, -27], [24, -20]]) L('street-market-tents', x, z); L('low-poly-food-truck', -34, 2); L('street-hot-dog-cart', 32, 0); L('park-picnic-area', 0, -58); L('green-newsstand-kiosk', 40, -36)
    for (const [x0, z0, x1, z1] of [[-24, -20, 0, -27], [0, -27, 24, -20]]) for (let k = 0; k <= 10; k++) { const u = k / 10, fl = new T.Mesh(new T.ConeGeometry(0.5, 1, 3), mat(['#d8322c', '#f2b233', '#2f7de8', '#2e9c6a'][k % 4])); fl.position.set(x0 + (x1 - x0) * u, 11 - Math.sin(u * Math.PI) * 1.4, z0 + (z1 - z0) * u + 6); fl.rotation.x = Math.PI; root.add(fl) } }   // bunting between the tents
  // benches along the paths, and park lamps where there is room
  for (let i = 0; i < 6; i++) { const z = -34 + i * 11, x = (type === 'plaza' ? 0 : fx(z)) + (i % 2 ? 5 : -5); if (!free(x, z, 2)) continue; const b = new T.Group(); box(b, 4, 0.3, 1.2, '#a07c56', 0, 1.2, 0, 'planks'); box(b, 4, 1.2, 0.25, '#a07c56', 0, 1.9, -0.5, 'planks'); for (const bx of [-1.6, 1.6]) box(b, 0.25, 1.2, 1, '#3a3a40', bx, 0.6, 0); b.position.set(x, 0, z); b.rotation.y = i % 2 ? -Math.PI / 2 : Math.PI / 2; root.add(b); keep.push([x, z, 2.5]) }
  // trees: groves round the edges in the season's colour; a garden plants more and lower
  const nT = type === 'plaza' ? 70 : type === 'garden' ? 150 : 120
  for (let i = 0; i < nT; i++) { const a = r() * Math.PI * 2, d = (type === 'plaza' ? 40 : 28) + Math.pow(r(), 0.8) * 130, x = Math.sin(a) * d, z = Math.cos(a) * d - 30; if ((type !== 'plaza' && Math.abs(x - fx(z)) < 5) || !free(x, z, 4) || (z > 0 && Math.abs(x) < 30)) continue; const kind = type === 'garden' || season === 'autumn' ? 'island_tree_01' : r() < 0.65 ? 'island_tree_01' : pick(r, ['fir_a', 'fir_b']); root.add(tall(kind, x, z, (type === 'garden' ? 10 : 14) + r() * 8, r() * 6, kind === 'island_tree_01' ? leaf : '#ffffff')) }
  if (season === 'autumn') for (let i = 0; i < 260; i++) { const x = (r() - 0.5) * 90, z = -40 + r() * 64; if (Math.hypot(x, z) < 6) continue; const lf = new T.Mesh(new T.PlaneGeometry(0.5, 0.4), mat(pick(r, ['#d8742a', '#e2a23a', '#b8462a']))); lf.rotation.set(-Math.PI / 2, 0, r() * 3); lf.position.set(x, 0.07, z); lf.receiveShadow = true; root.add(lf) }   // fallen leaves
  grassField(root, r, SE.grass, [-44, 44, -44, 26], (x, z) => (paved && Math.abs(x) < (type === 'garden' ? 22 : 32) && z > -34 && z < 22) || (type !== 'plaza' && Math.abs(x - fx(z)) < 3) || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr), 1.8)
  // the horizon: a town skyline behind a plaza, sports or fair park; mountains or only woods for the others
  const town = ['plaza', 'sports', 'fair'].includes(type) || (type !== 'garden' && r() < 0.2), ids = [...(TOWN_MODELS.shop ?? []), ...(TOWN_MODELS.home ?? [])].filter(hasModel)
  if (town && ids.length) for (let i = 0; i < 16; i++) { const a = -1.25 + (i / 15) * 2.5 + (r() - 0.5) * 0.06, d = 120 + r() * 26, x = Math.sin(a) * d, z = -30 - Math.cos(a) * d, m = model(ids[(i * 5 + Math.floor(r() * 7)) % ids.length]); m.position.set(x, 0, z); m.rotation.y = face(x, z); m.userData.backdrop = true; m.userData.fixed = true; root.add(m) }
  const prev = globalThis.FK_MOUNTAINS; if (town || r() < 0.35) globalThis.FK_MOUNTAINS = false; try { backdrop(root, r, TH, 180) } finally { globalThis.FK_MOUNTAINS = prev }
  return root
}

/** The first park (procedural playground, lake with ducks, a landmark, ice-cream cart): used when the real pieces are not fetched. */
function parkClassic(TH, seed) {
  const root = new T.Group(), r = rng(seed + 71)
  flat(root, 900, 900, '#5fae48', 0, -0.05, 0, 'grass')
  const fx = windingPath(r, 10); root.add(ribbon(fx, -200, 90, 4.5, '#d9c9a0', () => 0, 0.03)); const fz = windingPath(r, 8); root.add(ribbon((z) => fz(z), -60, 60, 4, '#d9c9a0', () => 0, 0.035).rotateY(Math.PI / 2))
  // the playground: soft red ground, then the play things (the centre is left for the story)
  const pg = new T.Group(), pgx = (r() < 0.5 ? -1 : 1) * (14 + r() * 4), pgz = -16 - r() * 8; flat(pg, 34, 26, '#c8553a', 0, 0.04, 0, 'ground')
  { const s = new T.Group(); box(s, 3, 7, 3, '#2f7de8', 0, 3.5, 0); box(s, 3.6, 0.4, 3.6, '#f2b233', 0, 7.2, 0); const sl = box(s, 2.2, 0.3, 9, '#f2b233', 0, 3.8, 5.2); sl.rotation.x = 0.62; for (const sx of [-1, 1]) { const rail = box(s, 0.2, 0.8, 9, '#f2b233', sx * 1.1, 4.3, 5.2); rail.rotation.x = 0.62 } const lad = new T.Group(); for (const sx of [-0.8, 0.8]) box(lad, 0.2, 7.4, 0.2, '#d8322c', sx, 3.7, 0); for (let y = 1; y < 7; y += 1.2) box(lad, 1.6, 0.2, 0.2, '#d8322c', 0, y, 0); lad.position.set(0, 0, -1.8); lad.rotation.x = -0.2; s.add(lad); s.position.set(-10, 0, -4); pg.add(s) }
  { const s = new T.Group(); for (const sx of [-5, 5]) for (const sz of [-1.4, 1.4]) { const p = box(s, 0.3, 8, 0.3, '#2e9c6a', sx, 4, sz * 0.4 + sz); p.rotation.x = sz * 0.18 } box(s, 10.6, 0.35, 0.35, '#2e9c6a', 0, 7.9, 0); for (const sx of [-2.4, 2.4]) { box(s, 0.06, 5.4, 0.06, '#3a3a40', sx - 0.6, 5.2, 0); box(s, 0.06, 5.4, 0.06, '#3a3a40', sx + 0.6, 5.2, 0); box(s, 1.6, 0.2, 0.8, '#22242c', sx, 2.5, 0) } s.position.set(8, 0, -6); pg.add(s) }
  { const s = new T.Group(); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { box(s, 0.25, 5, 0.25, '#f2b233', -3 + i * 2, 2.5, -2 + j * 2) } for (let y = 1.5; y < 5; y += 1.5) for (let j = 0; j < 3; j++) box(s, 6.2, 0.2, 0.2, '#d8322c', 0, y, -2 + j * 2); s.position.set(-9, 0, 7); pg.add(s) }
  { const mg = new T.Mesh(new T.CylinderGeometry(3, 3, 0.5, 24), mat('#2f7de8')); mg.position.set(4, 0.9, 6); pg.add(mg); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; box(pg, 0.2, 2, 0.2, '#f2b233', 4 + Math.cos(a) * 2.6, 2, 6 + Math.sin(a) * 2.6) } box(pg, 0.3, 2.2, 0.3, '#f2b233', 4, 2, 6) }
  { const sb = box(pg, 7, 0.6, 7, '#a07c56', 12, 0.3, 6, 'wood'); const sand = flat(pg, 6.2, 6.2, '#e8d6a8', 12, 0.62, 6, 'sand'); const b = new T.Mesh(new T.ConeGeometry(1, 1, 8), mat('#e2c890')); b.position.set(12, 1.1, 6); pg.add(b); box(pg, 0.8, 0.8, 0.8, '#d8322c', 13.5, 1, 7) }
  { const ss = box(pg, 9, 0.3, 1, '#d8322c', 13, 1.6, -7); ss.rotation.z = 0.2; box(pg, 0.6, 1.2, 0.6, '#5a5d63', 13, 0.6, -7) }
  for (const [x, z] of [[-17, -13], [17, -13], [-17, 13], [17, 13]]) box(pg, 0.3, 2.4, 0.3, '#2b2f38', x, 1.2, z); for (const [w, d, x, z] of [[34, 0.15, 0, -13], [34, 0.15, 0, 13], [0.15, 26, -17, 0], [0.15, 26, 17, 0]]) box(pg, w, 0.15, d, '#2b2f38', x, 2.2, z)
  pg.position.set(pgx, 0, pgz); pg.rotation.y = (r() - 0.5) * 0.5; root.add(solid(pg)); const keep = [[pgx, pgz, 22]]
  // the lake with ducks and a little bridge
  const lx = -pgx * 1.6, lz = -48 - r() * 20, lr = 16 + r() * 6, lake = new T.Mesh(new T.CircleGeometry(lr, 48), new T.MeshStandardMaterial({ color: '#3fa8d8', roughness: 0.12, metalness: 0.1 })); lake.rotation.x = -Math.PI / 2; lake.position.set(lx, 0.05, lz); lake.scale.y = 0.7; lake.userData.tex = 'none'; root.add(lake); keep.push([lx, lz, lr + 3])
  for (let i = 0; i < 5; i++) { const d = new T.Group(); box(d, 1, 0.7, 1.6, '#f4f4f4', 0, 0.4, 0); box(d, 0.6, 0.6, 0.6, '#2e7a3a', 0, 1, 0.8); box(d, 0.3, 0.15, 0.5, '#f2a33a', 0, 0.95, 1.3); d.position.set(lx + (r() - 0.5) * lr, 0.1, lz + (r() - 0.5) * lr * 0.6); d.rotation.y = r() * 6; root.add(d) }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, k = rock(r, 0.7 + r() * 0.5); k.position.set(lx + Math.cos(a) * (lr + 0.3), 0.2, lz + Math.sin(a) * (lr + 0.3) * 0.7); root.add(k) }
  // a landmark, benches, an ice-cream cart, picnic blankets
  { const lm = pick(r, [gazebo, statue, clockTower])(r), mx = -pgx * 0.9, mz = -14; lm.position.set(mx, 0, mz); root.add(lm); keep.push([mx, mz, 10]) }
  for (let i = 0; i < 6; i++) { const b = new T.Group(); box(b, 4, 0.3, 1.2, '#a07c56', 0, 1.2, 0, 'planks'); box(b, 4, 1.2, 0.25, '#a07c56', 0, 1.9, -0.5, 'planks'); for (const x of [-1.6, 1.6]) box(b, 0.25, 1.2, 1, '#3a3a40', x, 0.6, 0); const z = -30 + i * 12, x = fx(z) + (i % 2 ? 4.5 : -4.5); b.position.set(x, 0, z); b.rotation.y = i % 2 ? -Math.PI / 2 : Math.PI / 2; root.add(b) }
  { const c = new T.Group(); box(c, 4, 3, 2.4, '#f4f4f4', 0, 2.2, 0); for (const sx of [-1.6, 1.6]) { const w = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 0.3, 14), mat('#22242c')); w.rotation.z = Math.PI / 2; w.position.set(sx, 0.7, 1.3); c.add(w) } const u = new T.Mesh(new T.ConeGeometry(3, 1.2, 8, 1, true), mat(pick(r, ['#ff7fb0', '#7fd6ff', '#f2d23a']), 0.8, { side: T.DoubleSide })); u.position.y = 6.4; c.add(u); box(c, 0.15, 3, 0.15, '#cfd4dc', 0, 4.8, 0); for (let i = 0; i < 3; i++) { const sc = new T.Mesh(new T.SphereGeometry(0.4, 10, 8), mat(['#ff9ec7', '#fff2b0', '#8a5a2c'][i])); sc.position.set(-1 + i, 4, 0); c.add(sc) } c.position.set(fx(-26) + 6.5, 0, -26); c.rotation.y = -Math.PI / 2; root.add(solid(c)); keep.push([fx(-26) + 6.5, -26, 5]) }   /* up the path, never in the middle where the story stands */
  for (let i = 0; i < 4; i++) { const x = (r() < 0.5 ? -1 : 1) * (22 + r() * 16), z = -2 - r() * 30; if (keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + 4)) continue; const bl = flat(root, 5, 4, pick(r, ['#d8322c', '#2f7de8', '#f2b233']), x, 0.06, z, 'fabric'); bl.rotation.y = r() * 3; keep.push([x, z, 4]) }
  // trees: groves round the edges, a few big ones near
  for (let i = 0; i < 140; i++) { const a = r() * Math.PI * 2, d = 26 + Math.pow(r(), 0.8) * 140, x = Math.sin(a) * d, z = Math.cos(a) * d - 30; if (Math.abs(x - fx(z)) < 5 || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + 4) || (z > 0 && Math.abs(x) < 30)) continue; root.add(tall(r() < 0.65 ? 'island_tree_01' : pick(r, ['fir_a', 'fir_b']), x, z, 14 + r() * 8, r() * 6)) }
  grassField(root, r, '#5fae48', [-40, 40, -40, 26], (x, z) => Math.abs(x - fx(z)) < 3 || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr), 1.8)
  backdrop(root, r, TH, 180)
  return root
}

/** A moon base / space station: grey moon ground with craters and rocks, white modules joined by tubes, glass domes with plants, a landing pad with a rocket, a rover, solar panels, an antenna dish; black starry sky with the Earth. Its own light (the night theme's sky, a bright sun). */
export function space(TH, seed) {
  const root = new T.Group(), r = rng(seed + 97)
  const geo = new T.PlaneGeometry(900, 900, 160, 160); geo.rotateX(-Math.PI / 2); const pos = geo.attributes.position, craters = [...Array(26)].map(() => [(r() - 0.5) * 600, (r() - 0.5) * 600 - 100, 6 + r() * 26])
  const h = (x, z) => { if (Math.hypot(x, z + 10) < 60) return 0; let y = Math.sin(x * 0.02) * Math.cos(z * 0.025) * 3; for (const [cx, cz, cr] of craters) { const q = Math.hypot(x - cx, z - cz) / cr; if (q < 1.3) y += q < 1 ? -(1 - q * q) * cr * 0.25 : (1.3 - q) * cr * 0.4 } return y * Math.min(1, (Math.hypot(x, z + 10) - 60) / 40) }
  for (let i = 0; i < pos.count; i++) pos.setY(i, h(pos.getX(i), pos.getZ(i)) - 0.05); geo.computeVertexNormals()
  const ground = new T.Mesh(geo, mat('#9a9ca2', 0.95)); ground.receiveShadow = true; ground.userData.tex = 'rock'; ground.userData.terrain = true; root.add(ground); root.userData.heightAt = h
  const white = '#eef0f4', module = (len, rad = 4.5) => { const g = new T.Group(); const c = new T.Mesh(new T.CylinderGeometry(rad, rad, len, 24), mat(white, 0.5)); c.rotation.z = Math.PI / 2; c.position.y = rad + 0.6; c.castShadow = c.receiveShadow = true; g.add(c); for (const sx of [-1, 1]) { const cap = new T.Mesh(new T.SphereGeometry(rad, 24, 12, 0, Math.PI), mat(white, 0.5)); cap.rotation.y = sx * Math.PI / 2; cap.position.set(sx * len / 2, rad + 0.6, 0); g.add(cap) } for (let x = -len / 2 + 3; x < len / 2 - 2; x += 4) { const w = new T.Mesh(new T.CircleGeometry(0.9, 16), new T.MeshStandardMaterial({ color: '#9fd4ff', emissive: '#4a8fd0', emissiveIntensity: 0.6 })); w.position.set(x, rad + 1.4, rad + 0.05); g.add(w) } for (let x = -len / 2 + 1; x < len / 2; x += 5) { const ring = new T.Mesh(new T.TorusGeometry(rad + 0.05, 0.15, 6, 24), mat('#9aa3ad')); ring.rotation.y = Math.PI / 2; ring.position.set(x, rad + 0.6, 0); g.add(ring) } for (const sx of [-len / 3, len / 3]) for (const sz of [-1, 1]) box(g, 0.6, 1.2, 0.6, '#5a5d63', sx, 0.6, sz * rad * 0.7); box(g, 2.4, 3.6, 0.3, '#5a5d63', 0, 2.4, rad + 0.1); return solid(g) }
  const keep = []
  const layout = [[-26, -22, 0, 30], [22, -26, 0.3, 24], [0, -48, Math.PI / 2, 26]]; for (const [x, z, ry, len] of layout) { const m = module(len); m.position.set(x, 0, z); m.rotation.y = ry; root.add(m); keep.push([x, z, len / 2 + 4]) }
  for (const [x, z] of [[-26 + 18, -22], [22 - 14, -26]]) { const t = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 10, 12), mat('#cfd4dc')); t.rotation.z = Math.PI / 2; t.position.set(x, 3, z); root.add(t) }
  for (let i = 0; i < 2; i++) { const dx = (i ? 40 : -48), dz = -44 - r() * 10, d = new T.Mesh(new T.SphereGeometry(9, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: '#cfeaff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 })); d.position.set(dx, 0.2, dz); root.add(d); const base = new T.Mesh(new T.CylinderGeometry(9.4, 9.6, 0.6, 32), mat('#cfd4dc')); base.position.set(dx, 0.3, dz); root.add(base); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; root.add(tree(dx + Math.cos(a) * 4.5, dz + Math.sin(a) * 4.5, 0.45, '#4fae44')) } keep.push([dx, dz, 12]) }
  { const px = 70 + r() * 20, pz = -30 - r() * 20, rp = rocketPad(r); rp.position.set(px, 0, pz); rp.rotation.y = -0.5; root.add(rp); keep.push([px, pz, 32]) }   // the launch pad with a real rocket and its tower
  for (let i = 0; i < 6; i++) { const g = new T.Group(); box(g, 0.4, 3, 0.4, '#9aa3ad', 0, 1.5, 0); const pn = box(g, 8, 0.2, 4, '#1c2a5a', 0, 3.2, 0); pn.rotation.x = -0.5; for (let k = -3; k <= 3; k += 1.5) box(g, 0.08, 0.22, 4, '#9aa3ad', k, 3.25, 0).rotation.x = -0.5; g.position.set(-60 - (i % 3) * 10, 0, -10 - Math.floor(i / 3) * 8); root.add(g) }
  { const g = new T.Group(); box(g, 1, 14, 1, '#cfd4dc', 0, 7, 0); const dish = new T.Mesh(new T.SphereGeometry(6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3), mat('#f4f4f4', 0.4, { side: T.DoubleSide })); dish.rotation.x = Math.PI / 2 + 0.5; dish.position.set(0, 14, 0); g.add(dish); g.position.set(-40, 0, -70); root.add(solid(g)) }
  { const g = new T.Group(); box(g, 6, 1.6, 4, '#f4f4f4', 0, 2, 0); box(g, 3, 1.6, 3.6, '#2f7de8', -1, 3.6, 0); for (const [x, z] of [[-2.4, -2.2], [2.4, -2.2], [-2.4, 2.2], [2.4, 2.2]]) { const w = new T.Mesh(new T.CylinderGeometry(1, 1, 0.8, 14), mat('#3a3d42')); w.rotation.x = Math.PI / 2; w.position.set(x, 1, z); g.add(w) } box(g, 0.2, 3, 0.2, '#cfd4dc', 2, 4, -1.6); g.position.set(18, 0, 8); g.rotation.y = -0.6; root.add(g) }
  for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 300, z = (r() - 0.5) * 300 - 60; if (Math.hypot(x, z) < 14 || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + 2)) continue; const k = rock(r, 0.5 + r() * 2.2, '#8a8c92'); k.position.set(x, h(x, z) + 0.2, z); root.add(k) }
  // the sky: stars and the Earth
  const sm = new T.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, fog: false }), sp = []; for (let i = 0; i < 2200; i++) { const a = r() * Math.PI * 2, e = Math.asin(0.05 + r() * 0.95), R0 = 760; sp.push(Math.cos(a) * Math.cos(e) * R0, Math.sin(e) * R0, Math.sin(a) * Math.cos(e) * R0) } const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); const stars = new T.Points(sg, sm); stars.userData.backdrop = true; root.add(stars)
  { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#2f6fd8'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#4fae44'; for (let i = 0; i < 14; i++) { x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, 20 + Math.random() * 40, 10 + Math.random() * 25, Math.random() * 3, 0, 7); x.fill() } x.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = 0; i < 20; i++) { x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, 20 + Math.random() * 30, 4 + Math.random() * 6, Math.random() * 3, 0, 7); x.fill() } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
    const earth = new T.Mesh(new T.SphereGeometry(60, 48, 32), new T.MeshBasicMaterial({ map: t, fog: false })); earth.position.set(-180, 260, -620); earth.userData.backdrop = true; earth.userData.tex = 'none'; root.add(earth) }
  const sun = new T.DirectionalLight('#ffffff', 3.2); sun.position.set(120, 160, 80); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, far: 600 }); root.add(sun); root.add(new T.HemisphereLight('#9aa8c8', '#3a3a40', 0.8))
  root.userData.space = true
  return root
}

/** A university campus: the main building at the back of a lawn quad, paths across it, trees, benches, a statue, students' bikes. (The building is a real one: rooms inside you can film in.) */
export function campus(TH, seed) {
  const root = new T.Group(), r = rng(seed + 113)
  flat(root, 900, 900, '#5fae48', 0, -0.05, 0, 'grass')
  const B = building({ type: 'university', seed: seed * 7 + 3, at: [0, 0, -70], ground: false }); root.add(B.root); root.userData.campusBuilding = B
  for (const [x, z, w, d] of [[0, -20, 6, 80], [0, -10, 120, 5], [-40, -36, 5, 50], [40, -36, 5, 50]]) flat(root, w, d, '#d9d4c8', x, 0.03, z, 'concrete')
  const st = statue(r); st.position.set(0, 0, -10); root.add(st)
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { root.add(tall('island_tree_01', sx * (22 + i * 9), -46 + i * 14 - (i % 2) * 4, 15 + r() * 5, r() * 6)) }
  for (let i = 0; i < 6; i++) { const b = new T.Group(); box(b, 4, 0.3, 1.2, '#a07c56', 0, 1.2, 0, 'planks'); box(b, 4, 1.2, 0.25, '#a07c56', 0, 1.9, -0.5, 'planks'); for (const x of [-1.6, 1.6]) box(b, 0.25, 1.2, 1, '#3a3a40', x, 0.6, 0); b.position.set((i % 2 ? 1 : -1) * 6, 0, -40 + Math.floor(i / 2) * 12); b.rotation.y = (i % 2 ? -1 : 1) * Math.PI / 2; root.add(b) }
  for (let i = 0; i < 8; i++) { const bk = new T.Group(); for (const z of [-1, 1]) { const w = new T.Mesh(new T.TorusGeometry(0.9, 0.12, 6, 16), mat('#22242c')); w.position.set(0, 0.9, z * 1.2); w.rotation.y = Math.PI / 2; bk.add(w) } box(bk, 0.15, 0.15, 2.4, pick(r, ['#d8322c', '#2f7de8', '#2e9c6a', '#f2b233']), 0, 1.6, 0); bk.position.set(30 + i * 1.6, 0, -50); root.add(bk) }
  for (let i = 0; i < 80; i++) { const a = r() * Math.PI * 2, d = 90 + r() * 120, x = Math.sin(a) * d, z = Math.cos(a) * d - 40; root.add(tall(r() < 0.5 ? 'island_tree_01' : pick(r, ['fir_a', 'fir_b']), x, z, 14 + r() * 8, r() * 6)) }
  grassField(root, r, '#5fae48', [-36, 36, -40, 26], (x, z) => Math.abs(x) < 4 || Math.abs(z + 10) < 3.5 || Math.hypot(x, z + 10) < 5, 1.6)
  backdrop(root, r, TH, 200)
  return root
}

// ---------------------------------------------------------------- campus grounds beside a school (building.js surround, city.js street lots)
const trackOval = (g, w, d, y = 0.04) => { const t = new T.Mesh(new T.RingGeometry(1, 1.22, 72), mat('#c0553f', 0.9)); t.rotation.x = -Math.PI / 2; t.scale.set(w / 2.44, d / 2.44, 1); t.position.y = y; t.receiveShadow = true; t.userData.tex = 'concrete'; g.add(t) }
const goal = (w = 8, h = 4) => { const g = new T.Group(); for (const x of [-w / 2, w / 2]) box(g, 0.3, h, 0.3, '#ffffff', x, h / 2, 0); box(g, w + 0.3, 0.3, 0.3, '#ffffff', 0, h, 0); const nm = new T.MeshStandardMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.5 }); for (let x = -w / 2; x <= w / 2; x += 1) { const s = new T.Mesh(new T.BoxGeometry(0.05, h, 0.05), nm); s.position.set(x, h / 2, -2.4); g.add(s) } for (let y = 0.5; y <= h; y += 1) { const s = new T.Mesh(new T.BoxGeometry(w, 0.05, 0.05), nm); s.position.set(0, y, -2.4); g.add(s) } return solid(g) }
const hoopCourt = (g, x, z, c = '#2f6aa8') => { flat(g, 20, 30, c, x, 0.03, z, 'concrete'); flat(g, 16, 26, '#d8823a', x, 0.05, z, 'concrete'); for (const s of [-1, 1]) { const h = new T.Group(); box(h, 0.4, 8, 0.4, '#5a5d63', 0, 4, 0); box(h, 4.6, 3, 0.25, '#f4f4f4', 0, 8.6, 0.6); const ring = new T.Mesh(new T.TorusGeometry(0.8, 0.09, 8, 18), mat('#e8572c')); ring.rotation.x = Math.PI / 2; ring.position.set(0, 7.6, 1.6); h.add(ring); h.position.set(x, 0, z + s * 14); h.rotation.y = s > 0 ? Math.PI : 0; g.add(solid(h)) } }
const bleachers = (rows, w, c) => { const g = new T.Group(); for (let k = 0; k < rows; k++) { box(g, w, 0.9, 2.2, '#9aa3ad', 0, 0.45 + k * 0.9, -k * 2.2, 'concrete'); box(g, w, 0.3, 1, c, 0, 1.05 + k * 0.9, -k * 2.2 + 0.3) } box(g, w + 1, 0.6, rows * 2.2 + 2, '#cfd4dc', 0, rows * 0.9 + 6, -rows * 1.1 + 0.5); for (const x of [-w / 2, w / 2]) box(g, 0.5, rows * 0.9 + 6, 0.5, '#5a5d63', x, (rows * 0.9 + 6) / 2, -rows * 2.2); return solid(g) }
const bikes = (n, col) => { const g = new T.Group(); box(g, n * 1.6 + 1, 0.2, 0.2, '#9aa3ad', 0, 1.1, 0); for (let i = 0; i < n; i++) { const b = new T.Group(); for (const z of [-1, 1]) { const w = new T.Mesh(new T.TorusGeometry(0.8, 0.1, 6, 14), mat('#22242c')); w.position.set(0, 0.85, z * 1.1); w.rotation.y = Math.PI / 2; b.add(w) } box(b, 0.12, 0.12, 2.2, col[i % col.length], 0, 1.5, 0); b.position.x = -n * 0.8 + 0.8 + i * 1.6; g.add(b) } return g }
/** A school's grounds, laid out in a w x d lot with its front (toward the street) at +z: an elementary school's playground and pitch, a high school's football field in a track with stands and a court, a university's quad and field. Returns { g, w, d }. */
export function campusYard(type, r) {
  const g = new T.Group(), team = pick(r, ['#c8392f', '#2f5aa8', '#2e7a3a', '#7d5bd6', '#f2a33a'])
  if (type === 'high school') { const w = 96, d = 92; flat(g, w, d, '#5aa846', 0, 0.01, 0, 'grass')
    trackOval(g, 74, 48, 0.03); flat(g, 54, 30, '#4f9a3c', 0, 0.05, -2, 'grass'); for (const s of [-1, 1]) { const gl = goal(); gl.position.set(s * 26, 0, -2); gl.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(gl) } flat(g, 0.3, 30, '#ffffff', 0, 0.07, -2, 'none'); const cc = new T.Mesh(new T.RingGeometry(4.4, 4.7, 40), mat('#ffffff')); cc.rotation.x = -Math.PI / 2; cc.position.set(0, 0.08, -2); g.add(cc)
    const bl = bleachers(6, 40, team); bl.position.set(0, 0, -30); bl.rotation.y = 0; g.add(bl); const sb = new T.Group(); for (const x of [-5, 5]) box(sb, 0.6, 10, 0.6, '#5a5d63', x, 5, 0); box(sb, 16, 6, 0.8, '#1c1c22', 0, 12, 0); box(sb, 5, 3, 0.2, team, -4, 12, 0.5); box(sb, 5, 3, 0.2, '#f2c230', 4, 12, 0.5); sb.position.set(0, 0, 30); sb.rotation.y = Math.PI; g.add(solid(sb))
    hoopCourt(g, 40, 30); const bk = bikes(6, [team, '#22242c', '#f4f4f4']); bk.position.set(-36, 0, 40); g.add(bk); for (const [x, z] of [[-44, -40], [44, -40], [-44, 8]]) g.add(tall('island_tree_01', x, z, 15, x))
    return { g, w, d } }
  if (type === 'university') { const w = 90, d = 80; flat(g, w, d, '#5fae48', 0, 0.01, 0, 'grass')
    for (const [pw, pd, x, z, ry] of [[5, 80, 0, 0, 0], [90, 5, 0, 6, 0], [4, 60, 0, 0, 0.78], [4, 60, 0, 0, -0.78]]) { const p = flat(g, pw, pd, '#d9d4c8', x, 0.03, z, 'concrete'); p.rotation.y = ry }
    const fo = new T.Group(); const bas = new T.Mesh(new T.CylinderGeometry(6, 6.4, 1.2, 32), mat('#cfd4dc')); bas.position.y = 0.6; bas.userData.tex = 'stone'; fo.add(bas); const wv = new T.Mesh(new T.CylinderGeometry(5.4, 5.4, 0.2, 32), new T.MeshStandardMaterial({ color: '#4fb6e8', roughness: 0.1 })); wv.position.y = 1.15; wv.userData.tex = 'none'; fo.add(wv); box(fo, 1, 4, 1, '#cfd4dc', 0, 3, 0, 'stone'); fo.position.set(0, 0, 6); g.add(solid(fo))
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(tall('island_tree_01', Math.cos(a) * 32, 6 + Math.sin(a) * 28, 15 + r() * 4, i)) }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2, b = new T.Group(); box(b, 4, 0.3, 1.2, '#a07c56', 0, 1.2, 0, 'planks'); box(b, 4, 1.2, 0.25, '#a07c56', 0, 1.9, -0.5, 'planks'); for (const x of [-1.6, 1.6]) box(b, 0.25, 1.2, 1, '#3a3a40', x, 0.6, 0); b.position.set(Math.cos(a) * 14, 0, 6 + Math.sin(a) * 14); b.rotation.y = -a - Math.PI / 2; g.add(b) }
    const bk = bikes(8, ['#c8392f', '#2f5aa8', '#22242c', '#2e9c6a']); bk.position.set(30, 0, 34); g.add(bk); const st = statue(r); st.position.set(-30, 0, 30); g.add(st)
    return { g, w, d } }
  // an elementary school: a playground, a small pitch, a court, bikes
  const w = 80, d = 70; flat(g, w, d, '#5aa846', 0, 0.01, 0, 'grass')
  const pg = new T.Group(); flat(pg, 30, 24, '#c8553a', 0, 0.04, 0, 'ground'); { const s = new T.Group(); box(s, 3, 6, 3, '#2f7de8', 0, 3, 0); box(s, 3.6, 0.4, 3.6, '#f2b233', 0, 6.2, 0); const sl = box(s, 2.2, 0.3, 8, '#f2b233', 0, 3.3, 4.6); sl.rotation.x = 0.6; s.position.set(-8, 0, -3); pg.add(s) } { const s = new T.Group(); for (const sx of [-5, 5]) for (const sz of [-1.4, 1.4]) { const p = box(s, 0.3, 7, 0.3, '#2e9c6a', sx, 3.5, sz); p.rotation.x = sz * 0.12 } box(s, 10.6, 0.35, 0.35, '#2e9c6a', 0, 6.9, 0); for (const sx of [-2.4, 2.4]) { box(s, 0.06, 4.6, 0.06, '#3a3a40', sx - 0.6, 4.6, 0); box(s, 0.06, 4.6, 0.06, '#3a3a40', sx + 0.6, 4.6, 0); box(s, 1.6, 0.2, 0.8, '#22242c', sx, 2.3, 0) } s.position.set(7, 0, -5); pg.add(s) }
  { const mg = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 0.5, 24), mat('#d8322c')); mg.position.set(6, 0.9, 6); pg.add(mg); box(pg, 0.3, 2, 0.3, '#f2b233', 6, 1.8, 6) } pg.position.set(-20, 0, 14); g.add(solid(pg))
  flat(g, 40, 26, '#4f9a3c', 14, 0.04, -16, 'grass'); for (const s of [-1, 1]) { const gl = goal(6, 3); gl.position.set(14 + s * 19, 0, -16); gl.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(gl) }
  hoopCourt(g, 24, 18, '#2e9c6a'); const bk = bikes(5, ['#ff7fb0', '#3ab0e8', '#f2d23a']); bk.position.set(-26, 0, 30); g.add(bk); for (const [x, z] of [[-34, -26], [34, 30], [-6, -30]]) g.add(tall('island_tree_01', x, z, 14, x))
  return { g, w, d }
}

// ---------------------------------------------------------------- a real launch rocket on its pad, with its tower
/** A two-stage launch rocket (~70 studs) on a pad with a flame trench, a lattice launch tower with a crew arm, lightning masts and fuel tanks. Front (the tower's open side) toward +z. */
export function rocketPad(r) {
  const g = new T.Group(), white = mat('#f4f5f7', 0.35), black = mat('#1c1c22', 0.5), metal = new T.MeshStandardMaterial({ color: '#8a8f99', roughness: 0.3, metalness: 0.8 }), R0 = 3.4
  // the pad: concrete, a flame trench, the hold-down ring
  const pad = new T.Mesh(new T.CylinderGeometry(22, 23, 2, 48), mat('#b8bcc4')); pad.position.y = 1; pad.receiveShadow = true; pad.userData.tex = 'concrete'; g.add(pad); box(g, 8, 2.2, 30, '#3a3d42', 0, 1.15, 14, 'concrete'); box(g, 6, 2.3, 28, '#16161c', 0, 1.2, 14)
  const ringB = new T.Mesh(new T.CylinderGeometry(R0 + 1.6, R0 + 1.8, 2, 32), metal); ringB.position.y = 3; g.add(ringB)
  // the rocket: engines, first stage with legs and grid fins, interstage, second stage, the fairing
  const rk = new T.Group(); rk.position.y = 4
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI * 2, rr = i === 8 ? 0 : 2.1, bell = new T.Mesh(new T.CylinderGeometry(0.45, 1.05, 2.4, 16, 1, true), new T.MeshStandardMaterial({ color: '#3a3a40', roughness: 0.35, metalness: 0.85, side: T.DoubleSide })); bell.position.set(Math.cos(a) * rr, 1.2, Math.sin(a) * rr); rk.add(bell) }
  const s1 = new T.Mesh(new T.CylinderGeometry(R0, R0, 40, 40), white); s1.position.y = 2.4 + 20; rk.add(s1); const skirt = new T.Mesh(new T.CylinderGeometry(R0, R0 + 0.3, 2.4, 40), black); skirt.position.y = 3.6; rk.add(skirt)
  for (const y of [14, 30]) { const band = new T.Mesh(new T.CylinderGeometry(R0 + 0.05, R0 + 0.05, 0.6, 40), mat('#c9ccd2', 0.4)); band.position.y = y; rk.add(band) }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4, leg = new T.Mesh(new T.BoxGeometry(0.9, 11, 0.5), black); leg.position.set(Math.cos(a) * (R0 + 0.3), 8.5, Math.sin(a) * (R0 + 0.3)); leg.rotation.y = -a; rk.add(leg); const fin = new T.Mesh(new T.BoxGeometry(2.4, 2.4, 0.25), mat('#4a4d55', 0.4)); fin.position.set(Math.cos(a) * (R0 + 1.2), 40, Math.sin(a) * (R0 + 1.2)); fin.rotation.y = -a + Math.PI / 2; rk.add(fin) }
  const inter = new T.Mesh(new T.CylinderGeometry(R0, R0, 4, 40), black); inter.position.y = 44.4; rk.add(inter)
  const s2 = new T.Mesh(new T.CylinderGeometry(R0, R0, 12, 40), white); s2.position.y = 52.4; rk.add(s2)
  { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new T.Vector2(Math.max(0.05, (R0 + 0.5) * Math.sqrt(1 - t * t * t)), t * 11)) } const fair = new T.Mesh(new T.LatheGeometry(pts, 40), white); fair.position.y = 58.4; rk.add(fair); const base = new T.Mesh(new T.CylinderGeometry(R0 + 0.5, R0, 0.8, 40), white); base.position.y = 58.4; rk.add(base) }
  { const c = document.createElement('canvas'); c.width = 128; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#1c1c22'; x.font = '700 92px Montserrat, sans-serif'; x.textAlign = 'center'; for (const [i, ch] of [...'NOVA'].entries()) x.fillText(ch, 64, 110 + i * 110); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const dec = new T.Mesh(new T.CylinderGeometry(R0 + 0.03, R0 + 0.03, 22, 40, 1, true, -0.35, 0.7), new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4 })); dec.position.y = 24; dec.rotation.y = Math.PI / 2 - 0.0; rk.add(dec)
    const fl = box(rk, 0.05, 2.2, 3.4, pick(r, ['#c8392f', '#2f5aa8']), R0 + 0.04, 34, 0) }
  rk.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.tex = 'none' } }); g.add(rk)
  // the launch tower: a red-and-grey lattice beside the rocket, a crew arm to the top, a lightning mast on top
  const tw = new T.Group(), TH = 64, TW = 7, post = mat('#9a3a32', 0.6)
  for (const [x, z] of [[-TW / 2, -TW / 2], [TW / 2, -TW / 2], [-TW / 2, TW / 2], [TW / 2, TW / 2]]) { const p = new T.Mesh(new T.BoxGeometry(0.6, TH, 0.6), post); p.position.set(x, TH / 2, z); tw.add(p) }
  for (let y = 4; y < TH; y += 6) { for (const z of [-TW / 2, TW / 2]) { const b1 = new T.Mesh(new T.BoxGeometry(TW, 0.35, 0.35), post); b1.position.set(0, y, z); tw.add(b1); const d1 = new T.Mesh(new T.BoxGeometry(Math.hypot(TW, 6), 0.25, 0.25), post); d1.position.set(0, y + 3, z); d1.rotation.z = Math.atan2(6, TW) * (y % 12 ? 1 : -1); tw.add(d1) } for (const x of [-TW / 2, TW / 2]) { const b2 = new T.Mesh(new T.BoxGeometry(0.35, 0.35, TW), post); b2.position.set(x, y, 0); tw.add(b2); const d2 = new T.Mesh(new T.BoxGeometry(0.25, 0.25, Math.hypot(TW, 6)), post); d2.position.set(x, y + 3, 0); d2.rotation.x = Math.atan2(6, TW) * (y % 12 ? 1 : -1); tw.add(d2) } }
  for (const y of [20, 40, 58]) { const arm = new T.Mesh(new T.BoxGeometry(TW + 6 - R0, 1.8, 2.4), mat('#5a5d63', 0.5)); arm.position.set(TW / 2 + (TW + 6 - R0) / 2 - 1, y, 0); tw.add(arm) } { const hut = new T.Mesh(new T.BoxGeometry(3, 3, 3), mat('#cfd4dc', 0.5)); hut.position.set(TW / 2 + 6 - R0 - 1.4, 60.6, 0); tw.add(hut) }
  const mast = new T.Mesh(new T.CylinderGeometry(0.2, 0.4, 16, 8), metal); mast.position.y = TH + 8; tw.add(mast); tw.position.set(-(TW / 2 + R0 + 6), 2, 0); tw.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.tex = 'none' } }); g.add(tw)
  // fuel tanks (white spheres on legs), lightning masts round the pad
  for (const [x, z] of [[30, -14], [36, 4]]) { const tk = new T.Mesh(new T.SphereGeometry(5, 24, 16), mat('#f4f5f7', 0.4)); tk.position.set(x, 9, z); tk.castShadow = true; g.add(tk); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; box(g, 0.4, 7, 0.4, '#8a8f99', x + Math.cos(a) * 3.4, 3.5, z + Math.sin(a) * 3.4) } }
  for (const [x, z] of [[-24, -20], [24, -20], [-24, 22], [24, 22]]) { const m = new T.Mesh(new T.CylinderGeometry(0.3, 0.6, 50, 8), metal); m.position.set(x, 25, z); m.castShadow = true; g.add(m) }
  g.userData.rocket = rk; return solid(g)
}
