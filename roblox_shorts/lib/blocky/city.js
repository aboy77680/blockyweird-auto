// The town: one procedural street per VIDEO (the story's seed), the same in every scene of that video. The story's places
// decide what kind of town it is (context): a home street (houses, yards, fences, family cars, kids), downtown (shop fronts
// with awnings and signs, taxis, buses, crowds) or a mix; buildings that have a job bring their vehicles and people (an
// ambulance at the hospital, a police car at the station, a school bus and a crossing at the school). Everything is cute
// and lived-in: flower planters and window boxes, bunting across the road, benches, a bus stop, an ice-cream cart,
// hydrants, bikes, traffic lights at the crossings, lamp posts with hanging baskets, a small plaza with a fountain.
// Every engine rule applies here too: all of it is solid (tree trunks, posts, benches, cars where they are), road paint
// and paths never flicker, traffic and walkers only move forward, and anything between the lens and the person filmed
// is lifted out of the frame.
//   const C = metro({ seed: 41, need: ['house', 'hospital', 'store'], at: [0, 0, 0] }); scene.add(C.root)
//   C.b('hospital')            that building (building.js API: rooms, spot, route, walk, use, door, outside)
//   C.spot('street')           [x, y, z] mid-pavement, mid-street;  C.spot('hospital') = outside its door
//   C.step(d, t, keep)         every frame: cars drive their lanes forward, walkers walk forward (keep: [[x, z, r]] spots they avoid)
//   C.people                   the walkers (add them to the cast: direct(env, [...cast, ...C.people]))
//   C.district                 'home' | 'downtown' | 'mixed'
import { crowdFor } from './roles.js'
import { T } from './core.js'
import { building, footprint } from './building.js'
import { someone, Classic } from './classic.js'
import { cast } from './cast.js'
import { playEmote } from './act.js'
import { vehicle, driverSeat, backdrop, daylight, home, TOWN_MODELS, STORY_EXTERIOR, texturize, surfaceModel, dressModel, photoTree, town } from './places.js'
import { model, hasModel } from './models.js'
import { campusYard } from './worlds2.js'
import { CITY_THEMES } from './world.js'

const rng = (seed) => { let s = 1 + ((seed * 7919) % 2147483646); return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
const pick = (r, a) => a[Math.floor(r() * a.length)]
const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.85, ...o })
function box(p, w, h, d, c, x, y, z, tex) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof c === 'string' ? mat(c) : c); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = h > 1; m.userData.tex = tex ?? 'none'; p.add(m); return m }
function ball(p, r, c, x, y, z) { const m = new T.Mesh(new T.SphereGeometry(r, 12, 10), mat(c)); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m }
const FENCE = (m) => { m.userData.fence = true; return m }   // a picket-fence post: steps out of the picture when the lens stands right behind it (camera.js)
const signTex = (text, bg, fg) => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.fillStyle = fg; g.font = '900 76px Montserrat, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68, 480); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t }

/** A street tree: a real-looking photo tree when they are loaded (the default), else a drawn one; only its trunk is solid. */
function streetTree(root, r, x, z, k = 1) { const P = globalThis.FK_TREES ? photoTree(r() < 0.75 ? 'island_tree_01' : pick(r, ['fir_a', 'fir_b']), x, z, (15 + r() * 5) * k) : null
  if (P) { P.userData.tree = true; root.add(P); return P }
  const tr = new T.Group(); tr.position.set(x, 0, z); tr.userData.tree = true; box(tr, 0.6, 3, 0.6, '#6b4320', 0, 1.5, 0); const lc = pick(r, ['#3f8f3a', '#4fa046', '#57a84a', '#6cc070']); for (const [lx, ly, lr] of [[0, 5, 2.6], [-1.2, 4.2, 1.7], [1.3, 4.4, 1.8]]) ball(tr, (lr + r() * 0.4) * k, lc, lx, ly * k, 0); root.add(tr); return tr }
const ROAD = 34, WALK = 11, KERB = ROAD / 2   /* wide enough for two driving lanes and two parking lanes of real-size cars */   // two driving lanes (z ±5) and a parking lane each side (z ±11), then the pavement
const PASTEL = ['#ffd9a8', '#f6c9d8', '#cde8b5', '#bcd7f2', '#f2e6b8', '#e8d0f4', '#ffe7c2', '#c9f0e8', '#f4b8a8', '#d8e6ff']
const AWN = ['#e8574c', '#2f7de8', '#2e9c6a', '#f2a33a', '#9b6ad8', '#ff7fb0']
const FLOWERS = ['#ff6b8a', '#ffd23f', '#ff9f43', '#f7f1ff', '#c56cf0', '#ff4757']
const SHOPS = ['BAKERY', 'TOYS', 'BOOKS', 'CAFE', 'PETS', 'FLOWERS', 'CANDY', 'PIZZA', 'ICE CREAM', 'MUSIC', 'BIKES', 'DONUTS', 'GAMES', 'TEA', 'HATS', 'ARCADE']
// what each kind of building brings to the street outside it: parked vehicles, a crossing, kids, a cart, flags
const CONTEXT = {
  hospital: { cars: ['ambulance', 'ambulance'] }, 'police station': { cars: ['police', 'police'] }, 'fire station': { cars: ['firetruck'] },
  school: { cars: ['bus'], crossing: true, kids: true }, university: { cars: ['bus'], kids: true }, store: { cars: ['van'] }, mall: { cars: ['taxi', 'bus'] },
  cafe: { cart: true }, diner: { cart: true }, gym: { cars: ['suv'] }, library: { kids: true }, museum: { cars: ['bus'] }, 'town hall': { flags: true },
}
const HOMEY = new Set(['house', 'apartment'])

/** A shop front (front toward +z): pastel walls, a big window and door, a striped 3D awning, a sign, flower boxes upstairs. */
function shopFront(r, w, h, name) {
  const g = new T.Group(), d = 14, wall = pick(r, PASTEL), awn = pick(r, AWN), trim = '#fffaf0'
  box(g, w, h, d, wall, 0, h / 2, 0, pick(r, ['siding', 'brick', 'none', 'none']))
  box(g, w + 0.6, 0.8, d + 0.6, trim, 0, h + 0.4, 0)                                         // cornice
  const glass = mat('#2c4a66', { roughness: 0.15, emissive: '#2a3a55', emissiveIntensity: 0.25 })
  box(g, w * 0.62, 5.2, 0.2, glass, -w * 0.12, 3.6, d / 2 + 0.1); box(g, w * 0.62 + 0.6, 0.4, 0.4, trim, -w * 0.12, 6.3, d / 2 + 0.2); box(g, w * 0.62 + 0.6, 0.5, 0.6, trim, -w * 0.12, 0.85, d / 2 + 0.3)
  box(g, 2.6, 5.6, 0.25, pick(r, ['#c8392f', '#2f5aa8', '#2e9c6a', '#f2c230', '#22242c']), w * 0.33, 2.8, d / 2 + 0.13)   // the door
  box(g, 0.3, 0.3, 0.4, '#ffd23f', w * 0.33 - 0.9, 2.8, d / 2 + 0.35)                       // door knob
  const aw = new T.Group(), n = Math.max(4, Math.round(w / 1.6)); for (let i = 0; i < n; i++) box(aw, w / n, 0.18, 3.4, i % 2 ? '#ffffff' : awn, -w / 2 + (i + 0.5) * (w / n), 0, 0)
  aw.position.set(0, 7.6, d / 2 + 1.6); aw.rotation.x = 0.35; g.add(aw)
  const sg = new T.Mesh(new T.PlaneGeometry(Math.min(w * 0.8, 16), 2.6), new T.MeshBasicMaterial({ map: signTex(name, pick(r, ['#22242c', '#2f5aa8', '#c8392f', '#2e9c6a']), '#ffffff') })); sg.position.set(0, 10.2, d / 2 + 0.15); g.add(sg)
  for (let fy = 14; fy < h - 2; fy += 6) for (const k of [-1, 1]) { const x = k * w * 0.25
    box(g, 3.2, 3.6, 0.2, glass, x, fy, d / 2 + 0.1); box(g, 3.8, 0.35, 0.35, trim, x, fy + 1.95, d / 2 + 0.2)
    box(g, 3.8, 0.8, 1, '#8a5a3a', x, fy - 2.2, d / 2 + 0.55); for (let f = 0; f < 4; f++) ball(g, 0.42, pick(r, FLOWERS), x - 1.4 + f * 0.95, fy - 1.6, d / 2 + 0.6) }   // a window box of flowers
  if (r() < 0.5) { box(g, 3, 4, 3, '#9aa3ad', w * 0.3, h + 2.8, -2); ball(g, 1.6, '#c4ccd6', w * 0.3, h + 5, -2) }     // a rooftop tank
  g.userData.shop = name; return g
}

/** Little cute street things, each a group standing on the pavement (front toward +z). */
const THINGS = {
  planter: (r) => { const g = new T.Group(); box(g, 3, 1.4, 1.6, '#a0704c', 0, 0.7, 0, 'planks'); for (let i = 0; i < 6; i++) ball(g, 0.5, pick(r, FLOWERS), -1.1 + (i % 3) * 1.1, 1.7 + Math.floor(i / 3) * 0.3, -0.35 + Math.floor(i / 3) * 0.7); ball(g, 0.9, '#4fa046', 0, 1.6, 0).scale.set(1.6, 0.6, 0.8); return g },
  bench: () => { const g = new T.Group(); box(g, 4.2, 0.3, 1.3, '#c98a4a', 0, 1.3, 0, 'planks'); box(g, 4.2, 1.1, 0.3, '#c98a4a', 0, 2.1, -0.55, 'planks'); for (const x of [-1.8, 1.8]) box(g, 0.3, 1.3, 1.2, '#2b2f38', x, 0.65, 0); return g },
  bin: (r) => { const g = new T.Group(); box(g, 1.1, 1.8, 1.1, pick(r, ['#2e9c6a', '#2f7de8', '#f2a33a']), 0, 0.9, 0); box(g, 1.25, 0.2, 1.25, '#22242c', 0, 1.9, 0); return g },
  hydrant: () => { const g = new T.Group(); box(g, 0.7, 1.4, 0.7, '#e8382c', 0, 0.7, 0); box(g, 1.2, 0.35, 0.35, '#e8382c', 0, 0.9, 0); ball(g, 0.4, '#e8382c', 0, 1.5, 0); return g },
  mailbox: () => { const g = new T.Group(); box(g, 1.2, 1.6, 1, '#2f5fa8', 0, 1.2, 0); box(g, 0.4, 0.5, 0.4, '#2f5fa8', 0, 0.25, 0); return g },
  bikes: (r) => { const g = new T.Group(); for (let k = 0; k < 3; k++) { const c = pick(r, AWN); for (const z of [-0.9, 0.9]) { const w = new T.Mesh(new T.TorusGeometry(0.65, 0.09, 6, 16), mat('#22242c')); w.position.set(k * 1.3 - 1.3, 0.7, z); w.rotation.y = Math.PI / 2; g.add(w) } box(g, 0.15, 0.15, 1.8, c, k * 1.3 - 1.3, 1.1, 0) } return g },
  cart: (r) => { const g = new T.Group(); box(g, 3.2, 2, 1.8, '#fffaf0', 0, 1.4, 0); box(g, 3.2, 0.4, 1.8, '#ff7fb0', 0, 2.6, 0); for (const x of [-1.2, 1.2]) { const w = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.3, 14), mat('#22242c')); w.rotation.x = Math.PI / 2; w.position.set(x, 0.5, 1); g.add(w) } box(g, 0.15, 4.5, 0.15, '#9aa3ad', 0, 4.5, 0); const u = new T.Mesh(new T.ConeGeometry(2.6, 1.2, 8, 1, true), mat(pick(r, AWN), { side: T.DoubleSide })); u.position.set(0, 6.9, 0); g.add(u); for (let i = 0; i < 3; i++) ball(g, 0.35, pick(r, ['#ffd1dc', '#fff1b8', '#c9f0e8']), -0.8 + i * 0.8, 3.1, 0.6); return g },
  busstop: () => { const g = new T.Group(); box(g, 7, 0.3, 3.2, '#2f5aa8', 0, 6.2, 0); for (const x of [-3.2, 3.2]) box(g, 0.3, 6.2, 0.3, '#9aa3ad', x, 3.1, -1.3); box(g, 6.6, 4.4, 0.15, mat('#bfe3ff', { transparent: true, opacity: 0.45 }), 0, 3.4, -1.45); box(g, 5, 0.3, 1.1, '#c98a4a', 0, 1.4, -0.8, 'planks'); box(g, 0.2, 7.5, 0.2, '#9aa3ad', 4.4, 3.75, 0.6); const s = new T.Mesh(new T.PlaneGeometry(1.8, 1.8), new T.MeshBasicMaterial({ map: signTex('BUS', '#2f5aa8', '#ffffff') })); s.position.set(4.4, 7.3, 0.72); g.add(s); return g },
  fountain: () => { const g = new T.Group(); const b = new T.Mesh(new T.CylinderGeometry(5, 5.4, 1.4, 28), mat('#d9d4c8')); b.position.y = 0.7; g.add(b); const w = new T.Mesh(new T.CylinderGeometry(4.5, 4.5, 0.2, 28), mat('#6cc8f0', { roughness: 0.1, emissive: '#2a8ac0', emissiveIntensity: 0.25 })); w.position.y = 1.32; g.add(w); const c = new T.Mesh(new T.CylinderGeometry(0.6, 0.9, 3.2, 12), mat('#d9d4c8')); c.position.y = 2.6; g.add(c); const t = new T.Mesh(new T.CylinderGeometry(2, 1.2, 0.6, 20), mat('#d9d4c8')); t.position.y = 4.3; g.add(t); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, s = new T.Mesh(new T.SphereGeometry(0.35, 8, 6), mat('#bfe9ff', { emissive: '#9fd8ff', emissiveIntensity: 0.6 })); s.position.set(Math.cos(a) * 1.8, 3.4, Math.sin(a) * 1.8); g.add(s) } return g },
  flagpole: (r) => { const g = new T.Group(); box(g, 0.25, 12, 0.25, '#d9d4c8', 0, 6, 0); box(g, 3, 1.8, 0.08, pick(r, AWN), 1.6, 10.8, 0); return g },
}

const realOf = (kind) => (TOWN_MODELS[kind] ?? []).filter((id) => hasModel(id))   // real kit buildings for the fillers (places.js TOWN_MODELS); a missing one is skipped
export function city({ seed = 1, need = [], at = [0, 0, 0], fillers, walkers, cars, theme = 'sunny' } = {}) {
  const r = rng(seed * 13 + 5), root = new T.Group(); root.position.set(...at)
  // the street's own shape, by seed (its own random stream, so the rest of the street stays as it was): the middle (nothing,
  // a crossroads, a T-junction) and the far end (a crossroads, a town square beside the road, a roundabout)
  const lr = rng(seed * 31 + 9), NETON = globalThis.FK_TOWN_NET !== false, LAY = String(globalThis.FK_LAYOUT ?? '').split(',')
  const mid = LAY[0] || (NETON ? pick(lr, ['none', 'cross', 'tee', 'cross', 'none']) : 'none'), endKind = LAY[1] || (NETON ? pick(lr, ['cross', 'square', 'roundabout', 'square', 'roundabout']) : 'cross'), teeSide = lr() < 0.5 ? -1 : 1, sqSide = lr() < 0.5 ? -1 : 1
  const GW = 46, gapOn = (sz) => mid === 'cross' || (mid === 'tee' && sz === teeSide)   // the cross street's mouth: 24 of road + pavements
  // context: what kind of street this story lives on
  const homey = need.filter((t) => HOMEY.has(t)).length, district = !need.length ? pick(r, ['home', 'downtown', 'mixed']) : homey === need.length ? 'home' : homey ? 'mixed' : 'downtown'
  fillers ??= 6
  const fillKind = () => district === 'home' ? (r() < 0.85 ? 'home' : 'shop') : district === 'downtown' ? (r() < 0.85 ? 'shop' : 'home') : (r() < 0.5 ? 'shop' : 'home')
  const list = [...need.map((t) => ({ type: t, story: true })), ...Array.from({ length: fillers }, () => ({ type: fillKind(), story: false }))]
  if (district !== 'home') list.splice(Math.min(list.length, 1 + Math.floor(r() * 3)), 0, { type: 'plaza', story: false })
  // a living street: people and traffic grow with the street (14 walkers along a long street read as a dead town)
  walkers ??= Math.min(48, Math.max(district === 'home' ? 14 : 22, Math.round(list.length * (district === 'home' ? 1.8 : 2.6)))); cars ??= Math.min(20, Math.max(district === 'home' ? 6 : 10, Math.round(list.length * (district === 'home' ? 0.7 : 1.1))))
  // lots: alternate north / south of the road; story buildings keep their real footprint, fillers are sized to look right
  const shopNames = [...SHOPS].sort(() => r() - 0.5); let si = 0
  const sides = { n: [], s: [] }; list.forEach((b, i) => { b.seed = seed * 7 + i * 37
    const pool = !b.story && (b.type === 'shop' || b.type === 'home') ? realOf(b.type) : []
    const ext = b.story ? (STORY_EXTERIOR[b.type] ?? []).find((id) => hasModel(id)) : null
    if (ext) { const m = model(ext), bx = new T.Box3().setFromObject(m); b.ext = { m, bx, id: ext }; b.fp = { W: bx.max.x - bx.min.x + 6, D: bx.max.z - bx.min.z } }   // a real building on the street
    else if (pool.length) { const id = pool[(i * 7 + Math.floor(r() * 97)) % pool.length], m = model(id), bx = new T.Box3().setFromObject(m); b.real = { m, bx, id }; b.fp = { W: bx.max.x - bx.min.x + 4, D: bx.max.z - bx.min.z } }
    else if (b.story && ['school', 'high school', 'university'].includes(b.type)) { const f = footprint(b.type, b.seed); b.campus = campusYard(b.type, rng(b.seed + 5)); b.fp0 = f; b.fp = { W: f.W + b.campus.w + 8, D: Math.max(f.D + 10, b.campus.d) } }   // a school's lot holds its campus too
    else b.fp = b.story ? footprint(b.type, b.seed) : b.type === 'shop' ? { W: 20 + Math.round(r() * 10), D: 14 } : b.type === 'plaza' ? { W: 34, D: 26 } : { W: 40, D: 30 }
    ;(i % 2 ? sides.s : sides.n).push(b) })
  const GAP = 6, rowLen = (row) => row.reduce((a, b) => a + b.fp.W + GAP, 0), half = (row) => Math.ceil(row.length / 2)
  const extent = (row, sz) => gapOn(sz) ? 2 * Math.max(rowLen(row.slice(0, half(row))), rowLen(row.slice(half(row)))) + GW : rowLen(row)
  const L = Math.max(extent(sides.n, -1), extent(sides.s, 1)) + 60
  const out = { root, buildings: {}, people: [], cars: [], length: L, district }
  const fronts = []   // [x, side] of every door on the street, so street things and parked cars keep clear of them
  const kerb = []      // [x0, x1, side] of every parked vehicle: each reserves its real length, nothing parks on top of it
  const park = (v, x, sz) => { v.rotation.y = sz < 0 ? -Math.PI / 2 : Math.PI / 2; v.position.set(x, -0.15, 0); v.updateMatrixWorld(true); const b0 = new T.Box3().setFromObject(v); v.position.z = sz * (KERB - 0.5 - (b0.max.z - b0.min.z) / 2); v.updateMatrixWorld(true); const b = new T.Box3().setFromObject(v), half = (b.max.x - b.min.x) / 2 + 1   /* flush against the kerb, whatever its width */
    if (kerb.some(([a0, a1, s0]) => s0 === sz && x + half > a0 && x - half < a1)) return false; kerb.push([x - half, x + half, sz]); v.userData.parked = true; root.add(v); return true }
  for (const [side, row] of Object.entries(sides)) { const sz = side === 'n' ? -1 : 1, turn = side === 'n' ? 0 : Math.PI, gp = gapOn(sz); let x = gp ? -GW / 2 - rowLen(row.slice(0, half(row))) : -rowLen(row) / 2
    for (const [bi, b] of row.entries()) { if (gp && bi === half(row)) x = GW / 2; /* the cross street's mouth in the middle of this side */ const cx = x + b.fp.W / 2 + GAP / 2, z = sz * (KERB + WALK + 2 + b.fp.D / 2)
      if (b.story && b.ext) { const { m, bx } = b.ext, g = new T.Group(); m.position.x -= (bx.min.x + bx.max.x) / 2; m.position.z -= (bx.min.z + bx.max.z) / 2; m.position.y -= bx.min.y; g.add(m)
        g.position.set(cx, 0, sz * (KERB + WALK + 1 + b.fp.D / 2)); g.rotation.y = turn; g.userData.fixed = true; root.add(g); dressModel(g); fronts.push([cx, sz])
        const IX = -3000 - Object.keys(out.buildings).length * 260, B = building({ type: b.type, seed: b.seed, at: [at[0] + IX, at[1], at[2]], turn: 0, ground: false }); root.add(B.root); B.root.position.set(IX, 0, 0); B.root.updateMatrixWorld(true); { const gr = new T.Mesh(new T.PlaneGeometry(240, 240), mat('#5e9a46')); gr.rotation.x = -Math.PI / 2; gr.position.set(IX, -0.35, 0); gr.receiveShadow = true; gr.userData.tex = 'grass'; root.add(gr) }   /* at ground level far past the town, its hills and roads, on its own lawn: nothing reaches into its rooms, never in a street shot */   // plain grass round it (its own yard and hedges ended up inside the rooms)   // its rooms, off the street, for the scenes inside
        B.outside = [at[0] + cx, at[1], at[2] + sz * (KERB + WALK - 0.5)]; let key = b.type, k = 2; while (out.buildings[key]) key = `${b.type} ${k++}`; out.buildings[key] = B }
      else if (b.story) { const C0 = b.campus, bx = C0 ? cx - b.fp.W / 2 + b.fp0.W / 2 : cx, bz = C0 ? sz * (KERB + WALK + 12 + b.fp0.D / 2) : z   /* set back: its columned entrance and steps stand on its own forecourt, not the pavement */
        if (C0) { C0.g.position.set(cx - b.fp.W / 2 + b.fp0.W + 8 + C0.w / 2, -0.16, sz * (KERB + WALK + 2 + C0.d / 2)); C0.g.rotation.y = turn; C0.g.userData.campus = true; root.add(C0.g) }
        const B = building({ type: b.type, seed: b.seed, at: [at[0] + bx, at[1], at[2] + bz], turn, ground: false }); root.add(B.root); B.root.position.set(bx, 0, bz); B.root.updateMatrixWorld(true)
        let key = b.type, k = 2; while (out.buildings[key]) key = `${b.type} ${k++}`; out.buildings[key] = B
        const door = B.outside, dz0 = sz * (KERB + WALK), dz1 = door[2] - at[2]; box(root, 3.6, 0.08, Math.abs(dz1 - dz0) + 0.5, '#d9d4c8', door[0] - at[0], 0.04, (dz0 + dz1) / 2, 'concrete'); fronts.push([door[0] - at[0], sz]) }
      else if (b.real) { const { m, bx } = b.real, g = new T.Group(); m.position.x -= (bx.min.x + bx.max.x) / 2; m.position.z -= (bx.min.z + bx.max.z) / 2; m.position.y -= bx.min.y; g.add(m)
        g.position.set(cx, 0, sz * (KERB + WALK + 1 + b.fp.D / 2)); g.rotation.y = turn; g.userData.fixed = true; root.add(g); dressModel(g); if (!String(b.real.id).startsWith('sk-')) surfaceModel(g, 'concrete');   /* glass, roof shingles, brick, wood, metal, plaster: real materials on the kit building */ fronts.push([cx, sz])
        if (b.type === 'home') { for (let fx = -b.fp.W / 2 + 1; fx <= b.fp.W / 2 - 1; fx += 1.4) if (Math.abs(fx) > 2.5) FENCE(box(root, 0.3, 2.2, 0.3, '#fffaf0', cx + fx, 1.1, sz * (KERB + WALK + 0.6))); const mb = THINGS.mailbox(); mb.position.set(cx + 3.4, 0, sz * (KERB + WALK - 0.4)); root.add(mb) } }
      else if (b.type === 'shop') { const S = shopFront(r, b.fp.W, 15 + Math.round(r() * 3) * 6, shopNames[si++ % shopNames.length]); S.position.set(cx, 0, sz * (KERB + WALK + 0.5 + 7)); S.rotation.y = turn; root.add(S); fronts.push([cx + (side === 'n' ? 1 : -1) * b.fp.W * 0.33, sz]) }
      else if (b.type === 'home') { const h = home(r, CITY_THEMES.sunny, { wall: pick(r, PASTEL) }); h.scale.setScalar(2.4); h.position.set(cx, 0, sz * (KERB + WALK + 6 + 12)); h.rotation.y = turn; root.add(h)
        for (let fx = -b.fp.W / 2 + 1; fx <= b.fp.W / 2 - 1; fx += 1.4) if (Math.abs(fx) > 2.5) FENCE(box(root, 0.3, 2.2, 0.3, '#fffaf0', cx + fx, 1.1, sz * (KERB + WALK + 1)))   // a picket fence with a gate gap
        box(root, (b.fp.W - 6) / 2, 0.25, 0.2, '#fffaf0', cx - (b.fp.W + 6) / 4 + 0.5, 1.8, sz * (KERB + WALK + 1)); box(root, (b.fp.W - 6) / 2, 0.25, 0.2, '#fffaf0', cx + (b.fp.W + 6) / 4 - 0.5, 1.8, sz * (KERB + WALK + 1))
        box(root, 3, 0.08, 5, '#d9d4c8', cx, -0.2, sz * (KERB + WALK + 3.5), 'concrete')
        const mb = THINGS.mailbox(); mb.position.set(cx + 3.6, 0, sz * (KERB + WALK + 0.3)); root.add(mb); for (let k = 0; k < 4; k++) ball(root, 0.9 + r() * 0.4, pick(r, ['#4fa046', '#57a84a', '#3f8f3a']), cx + (r() - 0.5) * (b.fp.W - 8), 0.7, sz * (KERB + WALK + 7 + r() * 3)); fronts.push([cx, sz]) }
      else if (b.type === 'plaza') { const pz = sz * (KERB + WALK + 2 + 13); box(root, b.fp.W, 0.12, 26, '#e8dcc8', cx, -0.18, pz, 'tiles'); const f = THINGS.fountain(); f.position.set(cx, 0, pz); root.add(f)
        for (const [dx, dz, ry] of [[-11, -6, 0.5], [11, -6, -0.5], [-11, 6, 2.6], [11, 6, -2.6]]) { const bn = THINGS.bench(); bn.position.set(cx + dx, 0, pz + dz); bn.rotation.y = ry; root.add(bn) }
        for (const dx of [-14, 14]) { const p = THINGS.planter(r); p.position.set(cx + dx, 0, pz + sz * 9); root.add(p) } fronts.push([cx, sz]) }
      // context: the vehicles that belong to this building park at the kerb in front of it
      const C = CONTEXT[b.type]; if (C?.cars) { let px = cx - b.fp.W / 2 + 4; for (const kind of C.cars) { const v = vehicle(kind, '#f4f4f4'); for (let k = 0; k < 8 && !park(v, px, sz); k++) px += 4; px += new T.Box3().setFromObject(v).getSize(new T.Vector3()).x + 3 } }
      if (C?.crossing) for (let k = -ROAD / 2 + 1.5; k < ROAD / 2; k += 2.6) box(root, 6, 0.02, 1.3, '#fffaf0', cx + 14, -0.14, k)
      if (C?.cart) { const ct = THINGS.cart(r); ct.position.set(cx + 8, 0, sz * (KERB + WALK - 0.2)); ct.rotation.y = sz < 0 ? 0 : Math.PI; root.add(ct); fronts.push([cx + 8, sz]) }
      if (C?.flags) for (const dx of [-8, 8]) { const fp = THINGS.flagpole(r); fp.position.set(cx + dx, 0, sz * (KERB + WALK - 1)); root.add(fp) }
      x += b.fp.W + GAP } }
  const maxD = Math.max(...list.map((b) => b.fp.D)), backZ = KERB + WALK + 2 + maxD + 16, BR = 18
  // ground, road (two lanes + parking lanes), kerbs, pavements, lane marks, crossings with traffic lights
  const depthMax = Math.max(...list.map((b) => b.fp.D)) + KERB + WALK + 60
  const NET0 = NETON, XMIN = -(L / 2 + 260), XMAX = NET0 ? L / 2 + 455 : L / 2 + 130, LS = XMAX - XMIN, LX = (XMAX + XMIN) / 2, XE = -(L / 2 + 30)   // the main street's length (and centre): on through the town to its far end when the road network is there
  { const gc = pick(r, ['#6fae4f', '#7fbf6a', '#79b85a']); box(root, L + 1100, 0.4, Math.max(depthMax, backZ + 140) * 2 + 900, globalThis.FK_TOWN_NET !== false ? CITY_THEMES.sunny.grass : gc, 0, -0.45, 0, 'grass') }   // the same green as the town's lawns round it
  box(root, LS, 0.1, ROAD, '#6a6e76', LX, -0.2, 0, 'asphalt')
  for (const sz of [-1, 1]) { box(root, LS, 0.3, WALK, pick(r, ['#e2dccf', '#d9d4c8', '#e8e2d6']), LX, -0.1, sz * (KERB + WALK / 2), 'tiles'); box(root, LS, 0.34, 0.6, '#b8bec6', LX, -0.08, sz * KERB, 'concrete')
    for (let px = -L / 2 - 120; px < L / 2 + 120; px += 7) box(root, 0.15, 0.02, 4.5, '#fffaf0', px, -0.14, sz * (KERB - 3)) }   // parking bays
  for (let px = -L / 2 - 120; px < L / 2 + 120; px += 9) box(root, 4.5, 0.02, 0.4, '#ffd23f', px, -0.14, 0)
  const crosses = mid === 'none' ? [-L / 4, L / 4] : [0, pick(lr, [-1, 1]) * L / 3]; for (const sz of [-1, 1]) if (gapOn(sz)) { kerb.push([-GW / 2 - 2, GW / 2 + 2, sz]); fronts.push([0, sz], [-GW / 4, sz], [GW / 4, sz], [-GW / 2, sz], [GW / 2, sz]) } for (const cx of crosses) { for (let k = -ROAD / 2 + 1.5; k < ROAD / 2; k += 2.6) box(root, 6, 0.02, 1.3, '#fffaf0', cx, -0.14, k)
    for (const sz of [-1, 1]) { const tl = new T.Group(); box(tl, 0.35, 7, 0.35, '#2b2f38', 0, 3.5, 0); box(tl, 1, 2.6, 0.8, '#22242c', 0, 7.6, 0); for (const [y, c] of [[8.4, '#ff4040'], [7.6, '#ffc83a'], [6.8, '#3ddc84']]) { const lt = new T.Mesh(new T.SphereGeometry(0.3, 10, 8), mat(c, { emissive: c, emissiveIntensity: y === 6.8 ? 1.2 : 0.15 })); lt.position.set(0, y, -sz * 0.45); tl.add(lt) } tl.position.set(cx + 4, 0, sz * (KERB + 1)); root.add(tl) } }
  // lamp posts with hanging flower baskets at the kerb, trees at the far edge of the pavement, bunting across the road
  const nearDoor = (x, sz, w = 4) => fronts.some(([fx, fs]) => fs === sz && Math.abs(fx - x) < w)
  const lamps = []; for (let x = -L / 2; x < L / 2; x += 26) for (const sz of [-1, 1]) { const zz = sz * (KERB + 1.2); if (nearDoor(x, sz, 7)) continue   // never in front of a door: that is where the story's people stand and the camera looks
    box(root, 0.35, 11, 0.35, '#2b2f38', x, 5.5, zz); box(root, 2.4, 0.3, 0.35, '#2b2f38', x, 11, zz - sz * 1); const lamp = new T.Mesh(new T.BoxGeometry(1, 0.35, 0.8), mat('#fff8d8', { emissive: '#fff2b0', emissiveIntensity: 0.6 })); lamp.position.set(x, 10.8, zz - sz * 2); root.add(lamp)
    const bk = new T.Group(); box(bk, 1.4, 0.8, 1.4, '#8a5a3a', 0, 0, 0); for (let i = 0; i < 5; i++) ball(bk, 0.4, pick(r, FLOWERS), (i % 3 - 1) * 0.5, 0.5, i < 3 ? -0.3 : 0.3); bk.position.set(x, 7.5, zz + sz * 0.6); root.add(bk); lamps.push([x, zz])
    const tz = sz * (KERB + WALK - 0.6), tx = x + 13; if (r() < 0.75 && !nearDoor(tx, sz)) streetTree(root, r, tx, tz) }   /* a tree: only its trunk is solid, people walk under the crown */
  if (district !== 'home' || r() < 0.5) for (let x = -L / 2 + 13; x < L / 2; x += 52) { const n = 22, z0 = -(KERB + 1.2), z1 = KERB + 1.2
    for (let i = 1; i < n; i++) { const u = i / n, f = new T.Mesh(new T.ConeGeometry(0.45, 1, 3), mat(FLOWERS[i % FLOWERS.length], { side: T.DoubleSide })); f.position.set(x, 10.4 - Math.sin(u * Math.PI) * 2.2 - 0.5, z0 + (z1 - z0) * u); f.rotation.z = Math.PI; f.scale.z = 0.15; root.add(f) } }
  // street things along the pavements, picked by district (seeded), never in front of a door or a lamp post
  const kinds = district === 'home' ? ['planter', 'mailbox', 'bin', 'hydrant', 'bench'] : ['planter', 'bench', 'bin', 'hydrant', 'bikes', 'planter', 'bench']
  for (let x = -L / 2 + 6; x < L / 2 - 6; x += 9 + r() * 6) for (const sz of [-1, 1]) { if (r() < 0.45 || nearDoor(x, sz, 5) || lamps.some(([lx]) => Math.abs(lx - x) < 2.5)) continue; const T0 = THINGS[pick(r, kinds)](r); T0.position.set(x, 0, sz * (KERB + 1.9)); T0.rotation.y = sz < 0 ? 0 : Math.PI; root.add(T0) }
  if (district !== 'home') { const bs = THINGS.busstop(), bx = -L / 2 + 20 + r() * 30; bs.position.set(bx, 0, KERB + WALK + 0.2); bs.rotation.y = Math.PI; root.add(bs); fronts.push([bx, 1]) }   /* against the building line, facing the road: walkers pass in front */
  // parked cars in the parking lanes (none at crossings or doors), traffic forward in its lane (right-hand side)
  const familyCars = ['sedan', 'hatch', 'suv', 'pickup', 'minivan', 'ev', 'convertible', 'suv'], townCars = ['sedan', 'taxi', 'hatch', 'van', 'suv', 'bus', 'taxi', 'minivan', 'pickup', 'sports', 'ev', 'garbage', 'limo', 'icecream'], paint = ['#d8433b', '#2f5aa8', '#f4f4f4', '#22242c', '#2e9c6a', '#f2c230', '#ff8fc8', '#7fd6ff']
  for (let x = -L / 2 + 8; x < L / 2 - 8; x += 16 + r() * 14) for (const sz of [-1, 1]) { if (r() < 0.45 || crosses.some((c) => Math.abs(c - x) < 12) || nearDoor(x, sz, 7)) continue; park(vehicle(pick(r, familyCars), pick(r, paint)), x, sz) }
  const laneSpeed = { 1: 9 + r() * 3, [-1]: 9 + r() * 3 }
  for (let i = 0; i < cars; i++) { const lane = i % 2 ? 1 : -1, v = vehicle(pick(r, district === 'home' ? familyCars : townCars), pick(r, paint))
    addDriver(v, crowdFor(['street', ...need], cars, seed * 7 + 3)[i], 'driver' + i, seed * 500 + i)   // v3.8 engine rule: every car on the road has a driver, attached to it (rides with it, hidden with it)
    v.rotation.y = lane > 0 ? Math.PI / 2 : -Math.PI / 2; v.updateMatrixWorld(true); { const bb = new T.Box3().setFromObject(v); v.userData.laneZ = lane * Math.max(4, (bb.max.z - bb.min.z) / 2 + 0.8) } v.userData.lane = lane; v.userData.x0 = -L / 2 + (Math.floor(i / 2) / Math.ceil(cars / 2)) * (L + 200) + (lane > 0 ? 0 : 17); v.userData.speed = laneSpeed[lane]; root.add(v); out.cars.push(v) }   /* a lane's cars share one speed, evenly spaced: nobody catches the car ahead */
  // walkers on both pavements, in the clear middle, each forward at their own pace; school / library streets get kids
  const kidsToo = need.some((t) => CONTEXT[t]?.kids)
  const pathSpeed = { 1: 3.6 + r() * 0.8, [-1]: 3.6 + r() * 0.8 }   /* real walking pace (legs matched to it in classic.js) */, perPath = Math.ceil(walkers / 4)
  for (let i = 0; i < walkers; i++) { const side = i % 2 ? 1 : -1, dir = Math.floor(i / 2) % 2 ? 1 : -1, slot = Math.floor(i / 4), role = crowdFor(['street', ...need], walkers, seed)[i], c = Classic(cast(role, { name: 'walker' + i, seed: seed * 100 + i })); c.role = role; c.root.userData.extra = true   // the people who belong on this street (its buildings' staff, pupils, shoppers: roles.js)
    // two paths on each pavement, one per direction (toward the kerb: the way traffic beside it goes), so walkers never meet head-on;
    // a path's walkers share one pace and stay evenly spaced, so nobody walks into the one ahead
    c.walkDir = dir; c.walkLane = side * (KERB + (dir === side ? 4.6 : 7.4)); c.walkSpeed = pathSpeed[dir]; c.walkX0 = -L / 2 + ((slot + r() * 0.3) / perPath) * (L + 40); c.walkSide = side; root.add(c.root); out.people.push(c) }
  // v3.8 the walkers' own strips (npc rule): every walker owns one line on its pavement and one stretch of the street, walks it
  // and turns round at the ends. Two strips never overlap, so two walkers can never touch; the strips are cut where the story
  // stands (see out.step), so nobody walks through the story's people or across the lens, and nobody pops in or out.
  { const LINES = [3.9, 6.1]   /* clear of the benches and lamps (kerb side, to ~3 studs) and the shop-front groups (from ~7.5); 2.2 apart: two walkers side by side never touch shoulders */
    for (const side of [-1, 1]) { const ws = out.people.filter((c) => c.walkSide === side && !c.inGroup), per = Math.max(1, Math.ceil(ws.length / LINES.length)), span = L - 20
      ws.forEach((c, k) => { const line = k % LINES.length, slot = Math.floor(k / LINES.length), a0 = -span / 2 + (slot / per) * span, a1 = a0 + span / per - 3
        c.strip = { z: side * (KERB + LINES[line]), a: a0, b: a1, ph: r() } }) } }
  // street life: people who stop and do something that fits the street, by the building fronts (out of the walkers' lanes,
  // clear of doors): friends chatting (one talks with their hands, the others nod and laugh), someone on their phone,
  // someone looking in a shop window, a wave across the street, kids playing outside a school; each on its own clock
  out.groups = []; { const nG = Math.min(16, Math.max(5, Math.round(list.length * 1.1))), gr = rng(seed * 61 + 5)
    for (let i = 0, tries = 0; out.groups.length < nG && tries < nG * 4; tries++, i++) { const side = i % 2 ? 1 : -1, x = -L / 2 + 22 + gr() * (L - 44), z = side * (KERB + 9.3)
      if (fronts.some(([fx, fs]) => fs === side && Math.abs(fx - x) < 6) || out.groups.some((g) => g.side === side && Math.abs(g.x - x) < 9)) continue
      const kind = kidsToo && gr() < 0.4 ? 'play' : pick(gr, ['chat', 'chat', 'chat', 'phone', 'window', 'wave', 'chat']), n = kind === 'chat' ? (gr() < 0.3 ? 3 : 2) : kind === 'play' ? 3 : 1
      const roles = crowdFor(['street', ...need], n + 2, seed * 13 + i), members = []
      for (let k = 0; k < n; k++) { const c = Classic(cast(kind === 'play' ? pick(gr, ['kid', 'sister', 'brother']) : roles[k], { name: `npc${i}s${k}`, seed: seed * 300 + i * 7 + k })); c.inGroup = true; root.add(c.root); out.people.push(c)
        const a = n === 1 ? 0 : (k / n) * Math.PI * 2 + gr(), rr = n === 1 ? 0 : 2.6, mx = x + Math.cos(a) * rr, mz = z + Math.sin(a) * rr * 0.7
        const yaw = n === 1 ? (kind === 'window' ? (side > 0 ? 0 : 180) : kind === 'wave' ? (side > 0 ? 180 : 0) : (side > 0 ? 180 : 0) + (gr() - 0.5) * 60) : Math.atan2(x - mx, z - mz) * 180 / Math.PI
        members.push({ c, x: mx, z: mz, yaw }) }
      out.groups.push({ kind, side, x, z, members, ph: gr() * 20, mood: pick(gr, ['smile', 'happy', 'grin', 'neutral']) }) } }
  // the rest of the town (same seed, same district): a back street behind each row of buildings, cross streets past both
  // ends, and blocks of houses or shops along the back streets, so every wide and high shot sees a town, not a forest
  const NET = globalThis.FK_TOWN_NET !== false
  if (!NET) for (const sz of [-1, 1]) { box(root, L + 260, 0.1, BR, '#6a6e76', 0, -0.2, sz * backZ, 'asphalt'); for (let px = -L / 2 - 120; px < L / 2 + 120; px += 9) box(root, 3.5, 0.02, 0.35, '#fffaf0', px, -0.14, sz * backZ)
    for (const e of [-1, 1]) box(root, L + 260, 0.3, 5, '#d9d4c8', 0, -0.1, sz * (backZ + e * (BR / 2 + 2.5)), 'tiles') }
  if (!NET) for (const ex of [-1, 1]) { const x = ex * (L / 2 + 6); box(root, 16, 0.1, backZ * 2 + BR, '#6a6e76', x, -0.21, 0, 'asphalt'); for (let k = -BR / 2 + 1.5; k < BR / 2; k += 2.6) for (const sz of [-1, 1]) box(root, 1.2, 0.02, 5, '#fffaf0', x + k * 0.8, -0.14, sz * (KERB + 2.5)) }
  if (!NET) for (const sz of [-1, 1]) for (const rowAt of [backZ + BR / 2 + 5 + 16, backZ + BR / 2 + 5 + 16 + 52]) { let x = -L / 2 - 40
    while (x < L / 2 + 40) { const kind = district === 'home' ? 'home' : district === 'downtown' ? (r() < 0.8 ? 'shop' : 'home') : (r() < 0.5 ? 'shop' : 'home')
      if (kind === 'home') { const h = home(r, CITY_THEMES.sunny, { wall: pick(r, PASTEL) }); h.scale.setScalar(2.4); h.position.set(x + 20, 0, sz * rowAt); h.rotation.y = sz < 0 ? Math.PI : 0; root.add(h); for (let k = 0; k < 2; k++) streetTree(root, r, x + 2 + k * 36, sz * (rowAt - 10), 1.1); x += 46 }
      else { const w = 20 + Math.round(r() * 8), S = shopFront(r, w, 15 + Math.round(r() * 3) * 6, pick(r, SHOPS)); S.position.set(x + w / 2, 0, sz * (rowAt - 4)); S.rotation.y = sz < 0 ? Math.PI : 0; root.add(S); x += w + 4 } } }
  // beyond those blocks, the town goes on as a real road network (v4's town plan, City Atlas's method: junctions on a
  // jittered grid, a spanning tree with a few loops, lots along every road, parks, a shop district), turned so its main
  // street carries on from ours. Everything of it that would overlap the street and its blocks is left out.
  let reach = 0
  let sideZ = { [-1]: backZ + 90, 1: backZ + 90 }
  const SQ = { x0: XE - 24 - 96, x1: XE - 24, z0: KERB + WALK, z1: KERB + WALK + 92 }   // the town square's ground (on the sqSide of the road)
  if (NET) { const K = 1.25, Q0 = 13, toW = (xl, zl) => [-zl * K, (xl - 10.5) * K]
    const skip = (xl, zl, rad = 0, kind) => { const [X, Z] = toW(xl, zl), m = rad * K
      if (Math.abs(X) < L / 2 + 8 + m && Math.abs(Z) < backZ - 4 + m) return true   // our street's blocks
      if (mid !== 'none' && Math.abs(X) < GW / 2 + 6 + m && [-1, 1].some((sz) => gapOn(sz) && Z * sz > 0 && Math.abs(Z) < backZ + 2 - (kind === 'road' ? Q0 : 0))) return true   // our cross street (it ends at the street behind our blocks, which stays)
      if (endKind === 'square' && X > SQ.x0 - m && X < SQ.x1 + m && Z * sqSide > SQ.z0 - m && Z * sqSide < SQ.z1 + m) return true   // the town square
      if (kind === 'road') return false
      if (Math.abs(Z) < KERB + WALK + 2 + m) return true   // the main street runs on through the town
      return endKind === 'roundabout' && Math.hypot(X - XE, Z) < 40 + m }
    const net = town(CITY_THEMES.sunny, seed + 17, { top: (L / 2 + 30) / K, keepBottom: -(L / 2 + 30) / K + 14, bottom: -(L / 2 + 420) / K, ring: true, side: (backZ + 2) / K + 19, x0: -(backZ + 360) / K, x1: (backZ + 380) / K, skip, skipMain: true, mainHalf: (KERB + WALK) / K, bare: true })   // its rows (cross streets) just past both ends of our street and on beyond one end; its columns (parallel streets) behind our blocks; our main street is its main column
    net.scale.setScalar(K); net.rotation.y = -Math.PI / 2; net.position.set(0, 0.32, -10.5 * K); net.updateMatrixWorld(true)   // its main column (x 10.5, along z) becomes our street's line (z 0, along x), at our scale; lifted so its lowest surface (asphalt) stays clear of our grass
    const drop = []; for (const o of net.children) { const b = new T.Box3().setFromObject(o); if (b.isEmpty() || b.max.x - b.min.x > 1000) { drop.push(o); continue } reach = Math.max(reach, Math.hypot(b.max.x + 10, b.max.z - 50), Math.hypot(b.min.x + 10, b.min.z - 50), Math.hypot(b.max.x + 10, b.min.z - 50), Math.hypot(b.min.x + 10, b.max.z - 50)) }
    for (const o of drop) net.remove(o); net.userData.townNet = true; root.add(net)
    // where the streets behind our blocks run (the plan's ring), so our cross street meets them
    const P = net.userData.plan; if (P) { const mc = P.cols.indexOf(P.main); for (const sz of [-1, 1]) { const ci = mc + sz, A = P.nodes.find((n) => n.ri === 0 && n.ci === ci), B = P.nodes.find((n) => n.ri === 1 && n.ci === ci); if (A && B) { const t = (0 - (-A.z * K)) / ((-B.z * K) - (-A.z * K)), xl = A.x + (B.x - A.x) * Math.max(0, Math.min(1, t)); sideZ[sz] = Math.abs((xl - 10.5) * K) - 17 * K } } } }
  // the cross street in the middle (both sides, or one: a T-junction), from our pavement to the street behind the blocks
  for (const sz of [-1, 1]) if (gapOn(sz)) { const z0 = KERB + WALK, z1 = Math.max(z0 + 30, sideZ[sz]), len = z1 - z0, zc = sz * (z0 + len / 2)
    box(root, 24, 0.1, len, '#6a6e76', 0, -0.2, zc, 'asphalt'); for (const sx of [-1, 1]) { box(root, 8, 0.3, len, '#d9d4c8', sx * 16, -0.1, zc, 'tiles'); box(root, 0.6, 0.34, len, '#b8bec6', sx * 12, -0.08, zc, 'concrete') }
    for (let zz = z0 + 6; zz < z1 - 4; zz += 9) box(root, 0.35, 0.02, 4.5, '#ffd23f', 0, -0.14, sz * zz)
    for (let k = -10.5; k <= 10.5; k += 2.6) box(root, 1.3, 0.02, 6, '#fffaf0', k, -0.14, sz * (z0 + 5)) }
  // the far end: a town square beside the road, or a roundabout the main street runs round (a crossroads otherwise: the town's own)
  if (endKind === 'square') { const g = new T.Group(), w = SQ.x1 - SQ.x0, d = SQ.z1 - SQ.z0, cx = (SQ.x0 + SQ.x1) / 2, cz = sqSide * (SQ.z0 + d / 2)
    box(g, w, 0.4, d, '#e8dcc8', cx, 0.0, cz, 'cobble'); for (const [dx, dz] of [[0, 0]]) { const f = THINGS.fountain(); f.position.set(cx + dx, 0.2, cz + dz); g.add(f) }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; streetTree(g, r, cx + Math.cos(a) * w * 0.4, cz + Math.sin(a) * d * 0.4) }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, bn = THINGS.bench(); bn.position.set(cx + Math.cos(a) * 16, 0.2, cz + Math.sin(a) * 16); bn.rotation.y = -a + Math.PI / 2; g.add(bn) }
    for (let i = 0; i < 4; i++) { const st = THINGS.cart(r); st.position.set(SQ.x0 + 14 + i * (w - 28) / 3, 0.2, sqSide * (SQ.z1 - 12)); st.rotation.y = sqSide > 0 ? Math.PI : 0; g.add(st) }
    { const ct = new T.Group(); box(ct, 9, 34, 9, '#c9a46a', 0, 17, 0, 'brick'); box(ct, 10, 1, 10, '#e8e4dc', 0, 34.5, 0); const rf = new T.Mesh(new T.ConeGeometry(7.6, 9, 4), mat('#3a4a6a')); rf.rotation.y = Math.PI / 4; rf.position.y = 39.5; rf.castShadow = true; ct.add(rf); for (const [rx, rz, ry] of [[0, 4.7, 0], [0, -4.7, Math.PI], [4.7, 0, Math.PI / 2], [-4.7, 0, -Math.PI / 2]]) { const fc = new T.Mesh(new T.CircleGeometry(2.8, 32), mat('#fffaf0')); fc.position.set(rx, 28, rz); fc.rotation.y = ry; ct.add(fc); const h = box(ct, 0.3, 2.2, 0.1, '#22242c', rx * 1.02, 28.8, rz * 1.02); h.rotation.y = ry } ct.position.set(SQ.x0 + 12, 0.2, sqSide * (SQ.z1 - 14)); g.add(ct) }
    for (const dx of [-w / 2 + 6, w / 2 - 6]) { const fp = THINGS.flagpole(r); fp.position.set(cx + dx, 0.2, sqSide * (SQ.z0 + 4)); g.add(fp) }
    g.userData.square = true; root.add(g) }
  if (endKind === 'roundabout') { const g = new T.Group(), RA = 30, y = 0.26   // above our road and pavements (layers apart, no flicker)
    const disc = new T.Mesh(new T.CylinderGeometry(RA, RA, 0.3, 64), mat('#6a6e76')); disc.position.set(XE, y - 0.15, 0); disc.receiveShadow = true; disc.userData.tex = 'asphalt'; g.add(disc)
    const ring = new T.Mesh(new T.CylinderGeometry(RA + 6, RA + 6, 0.32, 64, 1, true), mat('#d9d4c8')); ring.position.set(XE, y - 0.16, 0); g.add(ring)
    const isl = new T.Mesh(new T.CylinderGeometry(11, 11.6, 1, 48), mat('#5aa846')); isl.position.set(XE, y + 0.5, 0); isl.castShadow = isl.receiveShadow = true; isl.userData.tex = 'grass'; g.add(isl)
    const kb = new T.Mesh(new T.TorusGeometry(11.4, 0.4, 8, 48), mat('#f4f4f4')); kb.rotation.x = Math.PI / 2; kb.position.set(XE, y + 0.9, 0); g.add(kb)
    const centre = pick(lr, ['statue', 'tree', 'fountain']); if (centre === 'tree') streetTree(g, r, XE, 0, 1.6); else if (centre === 'fountain') { const f = THINGS.fountain(); f.position.set(XE, y + 1, 0); g.add(f) } else { box(g, 3, 4, 3, '#a9adb5', XE, y + 3, 0, 'stone'); const st = new T.Mesh(new T.CylinderGeometry(0.9, 1.1, 6, 12), mat('#b08a3a', 0.4)); st.position.set(XE, y + 8, 0); st.material.metalness = 0.6; g.add(st); const hd = new T.Mesh(new T.SphereGeometry(1, 14, 10), st.material); hd.position.set(XE, y + 11.6, 0); g.add(hd) }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, fl = new T.Mesh(new T.SphereGeometry(0.5, 8, 6), mat(FLOWERS[i % FLOWERS.length])); fl.position.set(XE + Math.cos(a) * 9.5, y + 1.2, Math.sin(a) * 9.5); g.add(fl) }
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 2) for (let k = -3; k <= 3; k++) { const zb = box(g, 1.3, 0.02, 4.5, '#fffaf0', XE + Math.cos(a) * (RA + 3) - Math.sin(a) * k * 2.6, y + 0.02, Math.sin(a) * (RA + 3) + Math.cos(a) * k * 2.6); zb.rotation.y = -a }
    g.userData.roundabout = true; root.add(g); out.roundabout = { x: XE, r: RA, y } }
  // the horizon round the street and the sky dome: the street sits in a place, not in a void
  { const TH = CITY_THEMES[theme] ?? CITY_THEMES.sunny, ring = new T.Group();   /* theme 'night': the moonlit sky and light */ ring.position.set(-10, 0, 50); backdrop(ring, r, TH, Math.max(L / 2 + 140, backZ + 170, Math.min(reach + 20, 520))); ring.traverse((o) => { o.userData.backdrop = true }); root.add(ring)
    const tmp = new T.Group(), D = daylight(tmp, TH); if (tmp.userData.photoSky) root.userData.photoSky = true;   /* keep the 'real cloudy sky' flag: the renderer shows the photo sky */ for (const o of [...tmp.children]) { if (o.isMesh) { o.scale.multiplyScalar(0.58); o.position.multiplyScalar(0.58); o.userData.backdrop = true } root.add(o) }   /* the sun (with shadows) and the sky light too, not only the sky */
    out.mood = (name = 'day', p = at) => D.mood(name, [p[0] - at[0], p[1] - at[1], p[2] - at[2]]); out.fog = D.fog; out.mood('day', at) }   /* C.mood('day', [x, y, z]): the sun's shadows follow the action */
  texturize(root)   // asphalt, pavement tiles, kerbs, grass, brick and siding: the street's surfaces get their textures
  out.b = (name) => out.buildings[name] ?? Object.entries(out.buildings).find(([k]) => k.startsWith(name))?.[1]
  // v3.8 where a story stands at a building on the street: on the pavement a few studs in from the kerb, in front of its
  // door (not against the door), so the camera on the building side has room and the road with its traffic and walkers is
  // behind the people (the old spot at the door put the camera in the road and all the street life behind it)
  out.stage = (name) => { const B = name && name !== 'street' ? out.b(name) : null; if (!B) return out.spot(name); const sz = Math.sign(B.outside[2] - at[2]) || 1; return [B.outside[0], B.outside[1], at[2] + sz * (KERB + 2.2)] }   /* by the kerb: ~9 studs of pavement in front of the house for the camera (at 3.5 the lens ended inside the house and swung round to their backs); no lamp or street thing stands in front of a door */
  out.spot = (name) => { if (!name || name === 'street') return [at[0], at[1], at[2] + KERB + WALK / 2]; const B = out.b(name); return B ? B.outside : [at[0], at[1], at[2]] }
  /** every frame: cars drive their lane forward and wrap round, walkers walk the pavement forward (clear of keep: [[x, z, r]]) */
  // the roundabout: whoever drives or walks the main street goes round its island (right-hand), never through it, and rides
  // up onto its surface; z, y and the slope (dz/dx) at x for a lane at z0 that swings out to radius rr
  const round = (x, z0, rr, y0) => { const R0 = out.roundabout; if (!R0) return [z0, y0, 0]; const RB = R0.r + 6, dx = x - R0.x; if (Math.abs(dx) >= RB) return [z0, y0, 0]
    const sg = Math.sign(z0) || 1, a = Math.abs(z0), u = Math.PI * dx / RB, z = sg * (a + (rr - a) * (0.5 + 0.5 * Math.cos(u))), m = -sg * (rr - a) * 0.5 * Math.sin(u) * Math.PI / RB
    const k = Math.min(1, Math.max(0, (RB - Math.abs(dx)) / 4)); return [z, y0 + (R0.y - y0) * k * k * (3 - 2 * k), m] }
  out.step = (d, t, keep = []) => {
    for (const v of out.cars) { const span = L + 420,   /* they wrap far behind the tree line, never in sight */ x = ((v.userData.x0 + v.userData.lane * v.userData.speed * t) % span + span * 1.5) % span - span / 2, [z, y, m] = round(x, v.userData.laneZ, 20, -0.15); v.position.set(x, y, z); v.rotation.y = Math.atan2(v.userData.lane, v.userData.lane * m) }
    { const shot0 = String(globalThis.FK_SHOT ?? ''); if (out.carShot !== shot0 || globalThis.FK_CUT || globalThis.FK_STILLS) { out.carShot = shot0; out.carOut = new Set(); out.lensDone = false; out.clashDone = false }   // a car that would touch another vehicle in this shot (a parked one, or traffic where the lanes bend at the street's ends) sits the shot out: never pops mid-shot
      // v3.8: no parked vehicle beside where the story stands (it filled the frame behind people on the road view, or stood
      // between the lens and them): parked vehicles within 16 studs along the street of a story spot, on its side, are taken
      // away for the whole video (decided once: nothing pops)
      if (!out.parkCleared) { out.parkCleared = true; root.updateMatrixWorld(true); const pv = []; root.traverse((o) => { if (o.userData.parked) pv.push(o) })
        for (const o of pv) { const b = new T.Box3().setFromObject(o), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, half = (b.max.x - b.min.x) / 2
          if (keep.some(([kx, kz]) => Math.abs(cx - kx) < 16 + half && Math.sign(cz - at[2]) === (Math.sign(kz - at[2]) || 1))) { o.visible = false; o.userData.parked = false; o.userData.parkedAway = true } } }
      const parked = (out.parkedBoxes ??= (() => { root.updateMatrixWorld(true); const a = []; root.traverse((o) => { if (o.userData.parked) a.push(new T.Box3().setFromObject(o).expandByScalar(0.3)) }); return a })())
      const live = out.cars.filter((v) => !out.carOut.has(v)); for (const v of live) { v.updateMatrixWorld(true); v.userData.box = new T.Box3().setFromObject(v) }
      // decided once, at the shot's first frame, over the whole shot (looked ahead 4 s): a car that would touch a parked car or
      // another car (where the lanes bend at the street's ends) sits the whole shot out; nothing is hidden mid-shot (that popped)
      if (!out.clashDone) { out.clashDone = true; const span = L + 420, at2 = (v, tt) => { const U = v.userData, x = ((U.x0 + U.lane * U.speed * tt) % span + span * 1.5) % span - span / 2, [z] = round(x, U.laneZ, 20, -0.15), hl = (U.box ? U.box.max.x - U.box.min.x : 12) / 2, hw = (U.box ? U.box.max.z - U.box.min.z : 6) / 2; return new T.Box3(new T.Vector3(x - hl + at[0], -1, z - hw + at[2]), new T.Vector3(x + hl + at[0], 9, z + hw + at[2])) }
        for (let i = 0; i < live.length; i++) { const v = live[i]; if (out.carOut.has(v)) continue
          for (let dt = 0; dt <= 4; dt += 0.2) { const bv = at2(v, t + dt); if (parked.some((b) => b.intersectsBox(bv)) || live.slice(0, i).some((u) => !out.carOut.has(u) && at2(u, t + dt).intersectsBox(bv))) { out.carOut.add(v); break } } } }
      if (!out.lensDone) { out.lensDone = true; const cam = globalThis.FK_CAMERA?.position, lk = Array.isArray(globalThis.FK_CAMLOOK) ? globalThis.FK_CAMLOOK : null
        if (cam) { const P = cam.clone(), Lk = lk ? new T.Vector3(...lk) : null, len = Lk ? Lk.distanceTo(P) : 0, ray = Lk ? new T.Ray(P.clone(), Lk.clone().sub(P).normalize()) : null, hv = new T.Vector3(), span = L + 420
          const boxAt = (v, tt) => { const U = v.userData, x = ((U.x0 + U.lane * U.speed * tt) % span + span * 1.5) % span - span / 2, [z] = round(x, U.laneZ, 20, -0.15), hl = (U.box ? U.box.max.x - U.box.min.x : 12) / 2, hw = (U.box ? U.box.max.z - U.box.min.z : 6) / 2; return new T.Box3(new T.Vector3(x - hl + at[0], -1, z - hw + at[2]), new T.Vector3(x + hl + at[0], 9, z + hw + at[2])) }
          for (const v of out.cars) { if (out.carOut.has(v)) continue
            for (let dt = 0; dt <= 4; dt += 0.1) { const b = boxAt(v, t + dt); if (b.distanceToPoint(P) < 3 || (ray && ray.intersectBox(b, hv) && hv.distanceTo(P) < len - 1.5)) { out.carOut.add(v); break } } }
          // v3.8 a parked vehicle between the lens and the person filmed (or at the lens) sits this shot out too, decided at the
          // shot's first frame (a parked car's roof filled the bottom of the picture); it is back for the next shot
          for (const o of out.parkOut ?? []) o.visible = true; out.parkOut = []
          if (ray) root.traverse((o) => { if (!o.userData.parked || !o.visible) return; const b = new T.Box3().setFromObject(o); if (b.distanceToPoint(P) < 3 || (ray.intersectBox(b, hv) && hv.distanceTo(P) < len - 1.5)) { o.visible = false; out.parkOut.push(o) } }) } }   // a car that would pass at the lens, or between the lens and the person filmed, during the shot sits it out (a truck filled the frame); behind them it is just traffic
      { const SL = globalThis.FK_STORY_LANES; if (SL?.size) for (const v of out.cars) if (SL.has(v.userData.lane)) out.carOut.add(v) }   // a story vehicle drives this lane: its traffic sits the whole shot out (nothing drives through it)
      for (const v of out.cars) v.visible = !out.carOut.has(v) }
    // the drivers: seated, hands on the wheel, head in the window band, in the car's own frame (so they ride with it)
    for (const v of out.cars) seatDriver(d, v)
    // walkers that would cross the story's spots during this shot sit the whole shot out (looked ahead 1.6 s), the rest stay
    // in it: nobody pops in or out mid-shot. They wrap far behind the tree line.
    const shot = String(globalThis.FK_SHOT ?? ''), cut = !!globalThis.FK_CUT || globalThis.FK_STILLS; if (out.keepShot !== shot || cut) { out.keepShot = shot; out.keepOut = new Set() }
    for (const G of out.groups ?? []) { const wx = G.x + at[0], wz = G.z + at[2]; if (!out.keepOut.has(G) && keep.some(([kx, kz, kr]) => Math.hypot(wx - kx, wz - kz) < kr + 2)) out.keepOut.add(G)
      for (const [k, m] of G.members.entries()) { const c = m.c; if (out.keepOut.has(G)) { c.root.visible = false; continue }
        d.show(c, m.x, 0, m.z, m.yaw, G.kind === 'phone' ? 'neutral' : G.mood); const T0 = t + G.ph + k * 1.3
        if (G.kind === 'chat') { const turn = 2.6, who = Math.floor((t + G.ph) / turn) % G.members.length, te = (t + G.ph) % turn, cyc = Math.floor((t + G.ph) / turn)
          if (k === who) playEmote(c, ['point', 'shrug', 'think', 'laugh', 'clap', 'point'][(cyc + k) % 6], te) || c.idle?.(T0)
          else if (!playEmote(c, ['nod', 'laugh', 'nod', 'no'][(cyc + k) % 4], te - 0.5)) c.idle?.(T0) }
        else if (G.kind === 'play') { if (!playEmote(c, ['cheer', 'jacks', 'dance', 'laugh'][k % 4], T0 % 4.2)) c.idle?.(T0) }
        else if (G.kind === 'phone') { c.pose({ armR: [62, -12], armL: [30, -6], head: [16, 0, 0] }); if (T0 % 7 > 5.2) playEmote(c, 'laugh', T0 % 7 - 5.2) }
        else if (G.kind === 'window') { if (!playEmote(c, T0 % 9 < 4.5 ? 'look' : 'point', T0 % 4.5)) c.idle?.(T0) }
        else if (G.kind === 'wave') { if (!playEmote(c, 'wave', T0 % 5)) c.idle?.(T0) } } }
    // walkers: each on its own strip (above), cut by the story's bands: the stretch of pavement within 8 studs (along the
    // street) of a spot where the story stands, on that spot's side. A walker never enters a band; one whose strip is mostly
    // band stands at its end instead. Pure in time: a frame needs only its time.
    out.bands ??= keep.map(([kx, kz]) => ({ x: kx - at[0], side: Math.sign(kz - at[2]) || 1 }))
    for (const c of out.people) { if (c.inGroup || !c.strip) continue; const S0 = c.strip
      if (!S0.cut) { let a = S0.a, b = S0.b; for (const B of out.bands) { if (B.side !== Math.sign(S0.z)) continue; const lo = B.x - 8, hi = B.x + 8; if (hi <= a || lo >= b) continue; if (lo - a >= b - hi) b = Math.min(b, lo); else a = Math.max(a, hi) } S0.cut = [a, b] }
      const [a, b] = S0.cut, len = b - a, sp = c.walkSpeed
      if (len < 4) { d.show(c, b - 1, 0, S0.z, Math.sign(S0.z) > 0 ? 180 : 0, 'neutral'); c.idle?.(t + S0.ph * 9); continue }   // no room: stands at the strip's end, facing the road
      const P = (2 * len) / sp, u = ((t / P + S0.ph) % 1 + 1) % 1, out1 = u < 0.5, x = out1 ? a + u * 2 * len : b - (u - 0.5) * 2 * len, near = Math.min(x - a, b - x)
      const ending = (u % 0.5) >= 0.25 && near < 1.5, yaw = (out1 ? 90 : -90) + (ending ? (out1 ? -1 : 1) * 180 * (1 - near / 1.5) : 0)   /* turns through 0, never across the +-180 seam (that read as a one-frame spin) */   // a smooth half-turn over the last 1.5 studs of each leg
      const [rz, ry] = round(x, S0.z, 33, 0); d.show(c, x, ry, rz, yaw, 'neutral'); c.walk(3.6 * sp * t) } }
  // the background town (the road network's houses and blocks, the horizon) never stands inside a story building: a
  // high school is far bigger than a shop, and a background house overlapping it showed its walls inside the classroom
  { root.updateMatrixWorld(true); const homes = Object.values(out.buildings).map((B) => new T.Box3().setFromObject(B.root).expandByScalar(0.5)), gone = []
    const isBg = (o) => { for (let q = o; q && q !== root; q = q.parent) if (q.userData.townNet || q.userData.backdrop) return true; return false }
    const inStory = (o) => { for (let q = o; q && q !== root; q = q.parent) if (q.userData.building) return true; return false }
    root.traverse((o) => { if (!o.isMesh || !isBg(o) || inStory(o)) return; const b = new T.Box3().setFromObject(o), sz = b.getSize(new T.Vector3()); if (sz.y < 0.8 || sz.x > 120 || sz.z > 120) return   /* roads, pavements and the ground stay */
      if (homes.some((h) => h.intersectsBox(b))) gone.push(o) })
    for (const o of gone) o.parent?.remove(o) }
  root.userData.city = out; root.userData.world = true; root.userData.outdoor = true
  return out
}

/** v3.8 engine rule: a vehicle gets its driver (DRIVERS / driverSeat in places.js), attached to it: rides with it, hidden with it.
 * Street traffic and the vehicle viewer (scenes/garage.js) both use this, so what the viewer shows is what stories get. */
export function addDriver(v, role, name, seed) {
  const ds = driverSeat(v); if (!ds) return null
  const c = Classic(cast(role, { name, seed })); c.root.userData.extra = true; c.riding = true; v.add(c.root); v.userData.driver = { c, ...ds }; return c
}
/** every frame: the driver seated, head in the window band, arms per the car's rule and never out of the body */
export function seatDriver(d, v) {
  const D0 = v.userData.driver; if (!D0 || !v.visible) return; const c = D0.c
      d.sit(c, D0.x, D0.seatY ?? D0.headY, D0.z, D0.deg, 'neutral'); c.pose(D0.arms === 'lap' ? { armL: [12, 4], armR: [12, -4] } : { armL: [62, 0], armR: [62, 0] }); if (D0.arms === 'hide') for (const k of ['armL', 'armR']) if (c.parts[k]) c.parts[k].visible = false; c.riding = true; c.airborne = true; for (const k of ['legL', 'legR']) if (c.parts[k]) c.parts[k].visible = false   // legs are inside the car's body (they poked out under its floor)
      if (D0.seatY == null) { if (D0.dy == null) { v.updateMatrixWorld(true); const h = v.worldToLocal(new T.Box3().setFromObject(c.parts.head).getCenter(new T.Vector3()));   /* the head's middle, not its neck pivot */ D0.dy = D0.headY - h.y } c.root.position.y += D0.dy }
      // arms stay inside the car: an arm that pokes out of the body (a narrow cab, a small car) goes down to the lap, else is not drawn
      if (D0.arms == null && D0.body) { v.updateMatrixWorld(true); const inv = v.matrixWorld.clone().invert(), inner = D0.body.clone().expandByVector(new T.Vector3(-0.25, 0, -0.25)), out = () => ['armL', 'armR'].some((k) => { const p = c.parts[k]; if (!p) return false; const ab = new T.Box3().setFromObject(p).applyMatrix4(inv); return ab.min.x < inner.min.x || ab.max.x > inner.max.x || ab.min.z < inner.min.z || ab.max.z > inner.max.z })
        if (D0.want !== 'lap' && !out()) D0.arms = 'wheel'; else { c.pose({ armL: [12, 4], armR: [12, -4] }); v.updateMatrixWorld(true); D0.arms = out() ? 'hide' : 'lap'; if (D0.arms === 'hide') for (const k of ['armL', 'armR']) if (c.parts[k]) c.parts[k].visible = false } } 
}
