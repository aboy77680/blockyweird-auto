// Procedural buildings: a house, an apartment, a school, an office or a store, generated from a seed. Floor plans with
// rooms by purpose (living room and kitchen downstairs, bedrooms upstairs; a school corridor with classrooms), walls with
// real door and window openings, doors that swing open, stairs between floors, a roof, and every room furnished by the
// procedural room rules (places.js furnishRoom). Walls nearest the camera are cut away while filming (camera.js), so a
// shot inside a closed room still sees in, like a sitcom set.
//
//   const B = building({ type: 'house', seed: 41, at: [300, 0, 0] }); scene.add(B.root)
//   B.rooms              [{ name: 'kitchen', kind: 'kitchen', floor: 0, x0, x1, z0, z1, y, center: [x, y, z] }]
//   B.room('kitchen')    one room (by name, or by kind: the first of that kind)
//   B.spot('kitchen')    [x, y, z] where people act in it (the middle, clear of furniture)
//   B.door('hall', 'kitchen').open(v)   swing a door (0 shut .. 1 open); B.door('front') is the front door
//   B.path(from, to)     the doorways to walk through between two rooms, in order (for d.walkTo legs)
import { sitOn, seatTop } from './seating.js'
import { T } from './core.js'
import { furnishRoom, texturize, roomFloor, roomIsDark, home, backdrop, pine, daylight, photoTree, vehicle } from './places.js'
import { CITY_THEMES, tree } from './world.js'
import { navPath } from './game.js'
import { campusYard } from './worlds2.js'

const H = 12, WT = 0.3            // storey height and wall layer thickness (studs)
const rng = (seed) => { let s = 1 + ((seed * 7919) % 2147483646); return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
const pick = (r, a) => a[Math.floor(r() * a.length)]
const mat = (color, rough = 0.9) => new T.MeshStandardMaterial({ color, roughness: rough })
function box(parent, w, h, d, color, x, y, z, tag) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof color === 'string' ? mat(color) : color); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.userData.tex = tag ?? 'none'; parent.add(m); return m }

/** a stained-glass window: a mosaic of bright panes in lead lines, different for every window */
function stained(r) { const c = document.createElement('canvas'); c.width = 128; c.height = 192; const x = c.getContext('2d'); x.fillStyle = '#22242c'; x.fillRect(0, 0, 128, 192)
  const cols = ['#d8433b', '#2f7de8', '#f2c230', '#2e9c6a', '#b06bff', '#ff8fc8', '#19b6a6']; for (let yy = 0; yy < 192; yy += 24) for (let xx = 0; xx < 128; xx += 32) { x.fillStyle = cols[Math.floor(r() * cols.length)]; x.fillRect(xx + 2, yy + 2, 28, 20) }
  x.fillStyle = '#ffe9a0'; x.beginPath(); x.arc(64, 60, 26, 0, Math.PI * 2); x.fill(); x.fillStyle = '#22242c'; x.fillRect(61, 20, 6, 80); x.fillRect(40, 50, 48, 6)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.55, side: T.DoubleSide }) }
const FACADE = ['#f4f1e8', '#e8d9c0', '#bcd7f2', '#cde8b5', '#f4c6d8', '#d8c2a2', '#c3b4ef', '#ffffff']
const ROOF = ['#4a4f58', '#3f4f66', '#5a4a48', '#2f3440', '#7a4b3a', '#4f5a4a', '#5b6470']   // slate, blue-grey, plum, charcoal, terracotta, moss, steel
const WALLS = ['#c3b4ef', '#bfe6e0', '#bcd7f2', '#eef0f4', '#f4c6d8', '#cde8b5', '#f2e6b8', '#ffffff']

// ---------- building types: rule specs (an agent adds its own with defineBuilding) ----------
// layout 'house': living room, kitchen and hall downstairs, bedrooms and a bathroom up the stairs (or all on one floor).
// layout 'corridor': a corridor through the middle, rooms on both sides (back: spec.back, front: spec.front), an
//   entrance in the middle of the front, stairs at one end on every floor; spec.upper = the rooms of the upper floors.
// layout 'hall': one big main room (spec.main) at the front with the entrance, a row of side rooms behind (spec.side).
// Room entries are room kinds (places.js KINDS, or defineRoom); a kind may be given as 'kind:Name' to name the room.
export const BUILDINGS = {
  house: { layout: 'house', floors: [1, 2], facade: ['#e8dfd0', '#e8d9c0', '#bcd7f2', '#cde8b5', '#f4c6d8', '#d8c2a2', '#c3b4ef', '#f2d7a8'], roof: 'gable' },
  apartment: { layout: 'house', floors: [1, 1], facade: ['#d8c2a2', '#cfd4dc', '#e8d9c0'], roof: 'flat' },
  school: { layout: 'corridor', room: 26, floors: [1, 2], back: ['classroom', 'classroom', 'cafeteria', 'kitchen', 'classroom', 'library', 'gym'], front: ['office:principal office', 'bathroom', 'classroom', 'classroom'], upper: ['classroom', 'classroom', 'library', 'classroom'], facade: ['#c8392f', '#e8d9c0', '#bcd7f2', '#f2e6b8'], roof: 'flat', sign: 'SCHOOL' },
  university: { layout: 'corridor', room: 30, floors: [2, 3], back: ['lecture:lecture hall', 'library', 'cafeteria', 'lecture:lecture hall'], front: ['office', 'bathroom', 'classroom:seminar room'], upper: ['lecture:lecture hall', 'classroom:lab', 'library', 'office'], facade: ['#e8d9c0', '#cfd4dc', '#c8a878'], roof: 'flat', sign: 'UNIVERSITY' },
  'high school': { layout: 'corridor', room: 28, floors: [2, 3], back: ['classroom', 'classroom:science lab', 'cafeteria', 'kitchen', 'gym', 'classroom', 'library'], front: ['office:principal office', 'hallway:lockers', 'bathroom', 'classroom'], upper: ['classroom', 'classroom:science lab', 'classroom', 'library', 'classroom:art room'], facade: ['#c8392f', '#e8d9c0', '#2f5aa8', '#cfd4dc'], roof: 'flat', sign: 'HIGH SCHOOL' },
  cinema: { layout: 'hall', main: 'lobby:lobby', side: ['cinema:screen 1', 'cinema:screen 2', 'bathroom'], facade: ['#8a1c24', '#e8dcc8', '#2f3a6a', '#6a1a3a'], roof: 'flat', sign: 'CINEMA' },
  office: { layout: 'corridor', room: 20, floors: [1, 2], back: ['office', 'office', 'kitchen:break room', 'meeting:meeting room'], front: ['reception', 'bathroom', 'office'], upper: ['office', 'meeting:meeting room', 'office', 'office'], facade: ['#cfd4dc', '#eef0f4', '#9aa3ad'], roof: 'flat' },
  tower: { layout: 'corridor', room: 20, floors: [3, 6], back: ['office', 'office', 'meeting:meeting room'], front: ['reception', 'bathroom'], upper: ['office', 'office', 'meeting:meeting room', 'kitchen:break room'], facade: ['#9fc4e8', '#cfd4dc', '#5a6b7d'], roof: 'flat', glassy: true, sign: 'TOWER' },
  hospital: { layout: 'corridor', room: 24, floors: [1, 2], back: ['ward', 'surgery:operating room', 'ward', 'clinic:exam room'], front: ['reception:waiting room', 'bathroom', 'ward'], upper: ['ward', 'ward', 'surgery:operating room', 'clinic:exam room'], facade: ['#ffffff', '#eef0f4'], roof: 'flat', sign: 'HOSPITAL' },
  'police station': { layout: 'corridor', room: 22, floors: [1, 1], back: ['cell', 'cell', 'office', 'meeting:interview room'], front: ['reception', 'office'], facade: ['#2f5aa8', '#cfd4dc'], roof: 'flat', sign: 'POLICE' },
  'fire station': { layout: 'hall', main: 'garage', side: ['kitchen', 'bedroom:bunk room', 'bathroom'], facade: ['#c8392f'], roof: 'flat', sign: 'FIRE STATION' },
  'town hall': { layout: 'hall', main: 'meeting:council hall', side: ['office:mayor office', 'office', 'bathroom'], facade: ['#f4f1e8', '#e8d9c0'], roof: 'gable', sign: 'TOWN HALL' },
  church: { layout: 'hall', main: 'nave', side: ['office', 'bathroom'], facade: ['#f4f1e8', '#e8d9c0', '#cfd4dc'], roof: 'steeple' },
  mall: { layout: 'corridor', room: 22, floors: [1, 2], corridorW: 16, back: ['shop', 'shop', 'cafeteria:food court', 'shop'], front: ['shop', 'bathroom', 'shop'], upper: ['shop', 'shop', 'shop', 'cafeteria:food court'], facade: ['#f4c6d8', '#bcd7f2', '#f2e6b8', '#ffffff'], roof: 'flat', sign: 'MALL' },
  store: { layout: 'hall', main: 'shop:store', side: ['kitchen:back room'], facade: ['#f4f1e8', '#bcd7f2', '#f2c230'], roof: 'flat', sign: 'STORE' },
  cafe: { layout: 'hall', main: 'diner:cafe', side: ['kitchen'], facade: ['#f4c6d8', '#cde8b5', '#f4f1e8'], roof: 'flat', sign: 'CAFE' },
  diner: { layout: 'hall', main: 'diner', side: ['kitchen'], facade: ['#c8392f', '#f4f1e8'], roof: 'flat', sign: 'DINER' },
  gym: { layout: 'hall', main: 'gym', side: ['bathroom', 'office'], facade: ['#22242c', '#cfd4dc'], roof: 'flat', sign: 'GYM' },
  museum: { layout: 'hall', main: 'museum', side: ['gallery', 'gallery:gift shop', 'bathroom'], facade: ['#f4f1e8', '#e8d9c0', '#cfd4dc'], roof: 'gable', sign: 'MUSEUM' },
  club: { layout: 'hall', main: 'club', side: ['bathroom', 'living:vip room'], facade: ['#22242c', '#2f2440'], roof: 'flat', sign: 'CLUB' },
  'party hall': { layout: 'hall', main: 'party', side: ['kitchen', 'bathroom'], facade: ['#f4c6d8', '#bcd7f2', '#f2e6b8'], roof: 'flat', sign: 'PARTY HALL' },
  library: { layout: 'hall', main: 'library', side: ['office', 'bathroom', 'classroom:study room'], facade: ['#e8d9c0', '#c8a878'], roof: 'gable', sign: 'LIBRARY' },
  gallery: { layout: 'hall', main: 'gallery', side: ['office', 'bathroom'], facade: ['#ffffff', '#22242c'], roof: 'flat', sign: 'ART GALLERY' },
}
/** Add or change a building type: defineBuilding('library', { layout: 'hall', main: 'library', side: ['office'], sign: 'LIBRARY' }) */
export function defineBuilding(type, spec) { BUILDINGS[type] = { facade: ['#f4f1e8'], roof: 'flat', ...spec }; return BUILDINGS[type] }

const parseRoom = (e) => { const [kind, name] = String(e).split(':'); return { kind, name: name ?? kind } }
function plan(type, r) {
  const S = BUILDINGS[type] ?? BUILDINGS.house, F = [], doors = [], fl = S.floors ?? [1, 1]
  const nFloors = fl[0] + Math.floor(r() * (fl[1] - fl[0] + 1)), seen = {}
  const named = (e) => { const { kind, name } = parseRoom(e); seen[name] = (seen[name] ?? 0) + 1; return { kind, name: seen[name] > 1 ? `${name} ${seen[name]}` : name } }
  if (S.layout === 'house') {
    const W = 64 + Math.round(r() * 14), D = 46 + Math.round(r() * 10), a =   /* rooms sized like the game's houses (a room is 4-6 avatars across), not a stage set */ -W / 2 + Math.round(W * (0.48 + r() * 0.1)), zb = -D / 2 + Math.round(D * (0.55 + r() * 0.1))
    const two = nFloors > 1, flip = r() < 0.5
    const X = (x) => (flip ? -x : x), rect = (x0, x1, z0, z1) => ({ x0: Math.min(X(x0), X(x1)), x1: Math.max(X(x0), X(x1)), z0, z1 })
    const g = [{ name: 'living room', kind: 'living', ...rect(-W / 2, a, -D / 2, D / 2) }, { name: 'kitchen', kind: 'kitchen', ...rect(a, W / 2, -D / 2, zb) }, { name: 'hall', kind: 'hall', ...rect(a, W / 2, zb, D / 2), stairRoom: two }]
    doors.push(['living room', 'hall'], ['kitchen', 'hall'], ['front', 'hall']); if (r() < 0.6) doors.push(['living room', 'kitchen'])
    if (!two) { const zl = -D / 2 + Math.round(D * 0.5); g[0].z0 = zl; g.push({ name: 'bedroom', kind: 'bedroom', ...rect(-W / 2, a - 19, -D / 2, zl) }, { name: 'bathroom', kind: 'bathroom', ...rect(a - 19, a, -D / 2, zl) }); doors.push(['bedroom', 'living room'], ['bathroom', 'living room']) }
    F.push(g)
    if (two) { const b = Math.round(D * (0.5 + r() * 0.1)) - D / 2
      F.push([{ name: 'bedroom', kind: 'bedroom', ...rect(-W / 2, a, -D / 2, b) }, { name: 'kids room', kind: 'bedroom', ...rect(-W / 2, a, b, D / 2) }, { name: 'bathroom', kind: 'bathroom', ...rect(a, W / 2, -D / 2, zb) }, { name: 'landing', kind: 'hall', ...rect(a, W / 2, zb, D / 2), stairRoom: true }])
      doors.push(['bedroom', 'landing'], ['kids room', 'landing'], ['bathroom', 'landing']) }
    return { W, D, floors: F, doors, front: 'hall', facade: pick(r, S.facade), roof: S.roof, spec: S }
  }
  if (S.layout === 'corridor') {
    const RW = Math.round((S.room ?? 24) * 1.3), cw = Math.round((S.corridorW ?? 10) * 1.3), RD = 28, n = Math.max(3, Math.min(6, 3 + Math.floor(r() * 3))), W = (n + 1) * RW, D = 2 * RD + cw, cz0 = -cw / 2, cz1 = cw / 2
    for (let f = 0; f < nFloors; f++) {
      const g = [{ name: f ? `corridor ${f + 1}` : 'corridor', kind: 'hallway', x0: -W / 2, x1: W / 2, z0: cz0, z1: cz1 }]
      const back = f ? (S.upper ?? S.back) : S.back, front = f ? (S.upper ?? S.front) : S.front
      // stairs at the west end (front side) on every floor when there is more than one
      const stairX0 = -W / 2, first = nFloors > 1 ? 1 : 0
      if (nFloors > 1) { const st = { name: f ? `stairs ${f + 1}` : 'stairs', kind: 'hall', x0: stairX0, x1: stairX0 + RW, z0: cz1, z1: D / 2, stairRoom: true }; g.push(st); doors.push([st.name, g[0].name]) }
      const mid = Math.floor((n + 1) / 2)
      for (let i = 0; i <= n; i++) { const x0 = -W / 2 + i * RW
        const B = named(back[i % back.length]); g.push({ ...B, x0, x1: x0 + RW, z0: -D / 2, z1: cz0 }); doors.push([B.name, g[0].name])
        if (i < first) continue
        const Fr = f === 0 && i === mid ? { kind: 'reception', name: 'entrance' } : named(front[(i - first) % front.length]); g.push({ ...Fr, x0, x1: x0 + RW, z0: cz1, z1: D / 2 }); doors.push([Fr.name, g[0].name]) }
      F.push(g) }
    doors.push(['front', 'entrance'])
    return { W, D, floors: F, doors, front: 'entrance', facade: pick(r, S.facade), roof: S.roof, spec: S }
  }
  // 'hall': one big main room in front, side rooms in a row behind
  const W = 60 + Math.round(r() * 16), D = 54 + Math.round(r() * 10), sd = 17, side = S.side ?? [], M = named(S.main ?? 'living')
  const g = [{ ...M, x0: -W / 2, x1: W / 2, z0: -D / 2 + sd, z1: D / 2 }], sw = W / Math.max(1, side.length)
  side.forEach((e, i) => { const Rm = named(e); g.push({ ...Rm, x0: -W / 2 + i * sw, x1: -W / 2 + (i + 1) * sw, z0: -D / 2, z1: -D / 2 + sd }); doors.push([Rm.name, M.name]) })
  doors.push(['front', M.name]); F.push(g)
  return { W, D, floors: F, doors, front: M.name, facade: pick(r, S.facade), roof: S.roof, spec: S }
}

// ---------- walls with openings ----------
// a wall along `axis` ('x': runs along x at z = at; 'z': runs along z at x = at), from a to b, on storey base y, with
// openings [{ c, w, y0, y1, kind }], `thick` deep, pushed `off` from the line (toward the room it belongs to)
function wall(g, axis, at, a, b, y, ops, color, off, cut, base, tex) {
  const L = b - a; if (L <= 0.05) return
  const piece = (u0, u1, h0, h1) => { if (u1 - u0 < 0.05 || h1 - h0 < 0.05) return; const cu = (u0 + u1) / 2, ch = y + (h0 + h1) / 2
    const m = axis === 'x' ? box(g, u1 - u0, h1 - h0, WT, color, cu, ch, at + off) : box(g, WT, h1 - h0, u1 - u0, color, at + off, ch, cu); m.castShadow = false; if (cut) m.userData.cut = true; if (tex) m.userData.tex = tex
    if (base && h0 === 0) { const bo = at + off + Math.sign(off) * (WT / 2 + 0.06), bb = axis === 'x' ? box(g, u1 - u0, 0.8, 0.12, '#ffffff', cu, y + 0.4, bo) : box(g, 0.12, 0.8, u1 - u0, '#ffffff', bo, y + 0.4, cu); bb.userData.cut = true }   // the baseboard stops at doorways
    return m }
  const os = ops.filter((o) => o.c + o.w / 2 > a && o.c - o.w / 2 < b).sort((p, q) => p.c - q.c)
  let u = a
  for (const o of os) { const o0 = Math.max(a, o.c - o.w / 2), o1 = Math.min(b, o.c + o.w / 2); piece(u, o0, 0, H); piece(o0, o1, o.y1, H); piece(o0, o1, 0, o.y0); u = o1 }
  piece(u, b, 0, H)
}

/** The footprint a building of this type and seed will have ({ W, D }), without building it (the city lays out lots with it). */
/** Each building's own silhouette, from its seed (its own random stream, so the rooms inside never change): the roof
 * (gable either way, hip, flat, a roof terrace), an outside wing (a garage on a house, a lower wing on shops and public
 * buildings) and a taller block on part of a big building. The rooms stay as planned; these are outside volumes. */
function shapeOf(type, seed) {
  const r = rng(seed * 977 + 13), S = BUILDINGS[type] ?? BUILDINGS.house, home = type === 'house'
  const roof = S.roof === 'gable' ? pick(r, ['gable', 'gableZ', 'hip', 'hip', home ? 'gable' : 'flat']) : S.roof === 'flat' ? pick(r, ['flat', 'flat', 'terrace']) : S.roof
  const wingP = home ? 0.6 : ['store', 'cafe', 'diner', 'gym', 'library', 'museum', 'hospital', 'police station', 'fire station', 'school', 'church', 'club', 'party hall', 'gallery'].includes(type) ? 0.55 : 0.25
  const annex = r() < wingP ? { side: r() < 0.5 ? -1 : 1, w: home ? 18 + Math.round(r() * 6) : 14 + Math.round(r() * 12), dk: 0.5 + r() * 0.35, h: home ? 10 : 9 + Math.round(r() * 3) * 3, kind: home ? 'garage' : 'wing' } : null
  const tower = ['hospital', 'office', 'school', 'university', 'mall', 'town hall', 'museum', 'library', 'tower'].includes(type) && r() < 0.65 ? { side: r() < 0.5 ? -1 : 1, wk: 0.28 + r() * 0.15, floors: 1 + Math.floor(r() * 3), dk: 0.55 + r() * 0.3 } : null
  return { roof, annex, tower }
}
export function footprint(type = 'house', seed = 1) { const P = plan(type, rng(seed * 31 + 7)), SH = shapeOf(type, seed); return { W: P.W + (SH.annex ? 2 * (SH.annex.w + 1) : 0), D: P.D } }
export function building({ type = 'house', seed = 1, at = [300, 0, 0], floors, turn = 0, ground = true } = {}) {
  const r = rng(seed * 31 + 7), P = plan(type, r), SH = shapeOf(type, seed), root = new T.Group();
  if (SH.roof === 'flat' || SH.roof === 'terrace') { P.roof = 'flat'; P.terrace = SH.roof === 'terrace' } else if (SH.roof === 'gableZ' || SH.roof === 'hip') P.roof = SH.roof   // this building's own roof shape
  P.shape = SH; root.position.set(...at); root.rotation.y = turn
  { const t = String(type), ur = rng(seed * 53 + 11)   // the outer walls get a real surface for their kind (plain paint read as a toy box next to the shops)
    P.facadeTex = /school|police|fire|town hall|library|museum|church|gym|club|party|diner|cafe|store/.test(t) ? pick(ur, ['brick', 'brick', 'stone']) : /hospital|office|tower|mall|cinema|university/.test(t) ? pick(ur, ['stone', 'concrete']) : /house|apartment/.test(t) ? pick(ur, ['siding', 'brick', 'siding']) : pick(ur, ['brick', 'stone'])
    if (!/fire|police/.test(t)) P.facade = pick(ur, (CITY_THEMES[globalThis.FK_THEME] ?? CITY_THEMES.sunny).walls) }   // the shop street's warm muted palette (the toy-bright facades read as plastic)
  const cs = Math.cos(turn), sn = Math.sin(turn), Wp = (x, y, z) => [at[0] + x * cs + z * sn, at[1] + y, at[2] - x * sn + z * cs]   // local -> world (turn: the building faces another way)
  if (floors != null) P.floors = P.floors.slice(0, Math.max(1, floors))
  const rooms = [], doors = [], openings = []   // openings: { axis, at, c, w, y0, y1, floor, kind, rooms: [a, b] }
  P.floors.forEach((list, f) => list.forEach((rm) => rooms.push({ ...rm, floor: f, y: f * H, wall: globalThis.FK_STYLE?.rooms?.[rm.name]?.wall ?? globalThis.FK_STYLE?.rooms?.[rm.kind]?.wall ?? (rm.kind === 'hall' || rm.kind === 'hallway' ? pick(r, ['#ffffff', '#f4f1e8', '#f2e6b8']) : pick(r, WALLS)) })))   // the taste's room colours win
  const byName = (n) => rooms.find((x) => x.name === n) ?? rooms.find((x) => x.kind === n)
  // shared edge between two rooms on one floor: where a door goes
  const shared = (A, B) => {
    if (A.floor !== B.floor) return null
    if (Math.abs(A.x1 - B.x0) < 0.01 || Math.abs(B.x1 - A.x0) < 0.01) { const x = Math.abs(A.x1 - B.x0) < 0.01 ? A.x1 : A.x0, z0 = Math.max(A.z0, B.z0), z1 = Math.min(A.z1, B.z1); if (z1 - z0 > 6) return { axis: 'z', at: x, a: z0, b: z1 } }
    if (Math.abs(A.z1 - B.z0) < 0.01 || Math.abs(B.z1 - A.z0) < 0.01) { const z = Math.abs(A.z1 - B.z0) < 0.01 ? A.z1 : A.z0, x0 = Math.max(A.x0, B.x0), x1 = Math.min(A.x1, B.x1); if (x1 - x0 > 6) return { axis: 'x', at: z, a: x0, b: x1 } }
    return null }
  for (const [na, nb] of P.doors) {
    if (na === 'front') { const R = byName(nb); if (!R) continue; const w = 4.6, c = R.x0 + 3 + r() * (R.x1 - R.x0 - 6 - w) + w / 2; openings.push({ axis: 'x', at: R.z1, c, w, y0: 0, y1: 8.6, floor: R.floor, kind: 'door', rooms: ['front', R.name], front: true }); continue }
    const A = byName(na), B = byName(nb); if (!A || !B) continue; const e = shared(A, B); if (!e) continue
    const w = 4.6, c = e.a + 2 + r() * Math.max(0, e.b - e.a - 4 - w) + w / 2
    openings.push({ axis: e.axis, at: e.at, c, w, y0: 0, y1: 8.6, floor: A.floor, kind: 'door', rooms: [A.name, B.name] })
  }
  // windows on the outside walls
  const outer = (rm, side) => side === 'n' ? Math.abs(rm.z0 + P.D / 2) < 0.01 : side === 's' ? Math.abs(rm.z1 - P.D / 2) < 0.01 : side === 'w' ? Math.abs(rm.x0 + P.W / 2) < 0.01 : Math.abs(rm.x1 - P.W / 2) < 0.01
  for (const rm of rooms) for (const side of ['n', 's', 'w', 'e']) {
    if (!outer(rm, side) || roomIsDark(rm.kind)) continue   // a cinema or a club has no windows
    const axis = side === 'n' || side === 's' ? 'x' : 'z', at0 = side === 'n' ? rm.z0 : side === 's' ? rm.z1 : side === 'w' ? rm.x0 : rm.x1, a = axis === 'x' ? rm.x0 : rm.z0, b = axis === 'x' ? rm.x1 : rm.z1
    const n = Math.max(0, Math.floor((b - a) / 8)); for (let i = 0; i < n; i++) { const w = 3.8 + r() * 1.2, c = a + ((i + 0.5) * (b - a)) / n; if (openings.some((o) => o.floor === rm.floor && o.axis === axis && Math.abs(o.at - at0) < 0.01 && Math.abs(o.c - c) < (o.w + w) / 2 + 1)) continue
      openings.push({ axis, at: at0, c, w, y0: 3.4, y1: 8.4, floor: rm.floor, kind: 'window', rooms: [rm.name] }) }
  }
  const opsOn = (axis, at0, floor) => openings.filter((o) => o.axis === axis && Math.abs(o.at - at0) < 0.01 && o.floor === floor)
  // each room: floor slab, its four walls (inner layer in the room's colour), a light; outer walls get a facade layer outside
  const g = root, glassM = new T.MeshStandardMaterial({ color: '#e6f3ff', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.22 }); glassM.userData.windowGlass = true   /* clear glass: the view outside shows (a blue-tinted pane read as a blue board) */
  for (const rm of rooms) {
    const y = rm.y, w = rm.x1 - rm.x0, d = rm.z1 - rm.z0, cx = (rm.x0 + rm.x1) / 2, cz = (rm.z0 + rm.z1) / 2
    const FL = roomFloor(rm.kind === 'hall' ? 'living' : rm.kind, r), floorC = FL.material; if (roomIsDark(rm.kind)) rm.wall = rm.kind === 'cinema' ? '#3a1418' : pick(r, ['#22242c', '#2f2440', '#16161c']); if (rm.kind === 'lobby') rm.wall = '#6a1a2a'
    const top = P.floors.length - 1, strip = (f) => (f % 2 === 0 ? [rm.x1 - 6.5, rm.x1 - 0.5] : [rm.x0 + 0.5, rm.x0 + 6.5])   // each floor's flight on the other side
    rm.up = rm.stairRoom && rm.floor < top ? strip(rm.floor) : null; rm.hole = rm.stairRoom && rm.floor > 0 ? strip(rm.floor - 1) : null
    if (rm.hole) { const [h0, h1] = rm.hole; for (const [a, b] of [[rm.x0, h0], [h1, rm.x1]]) if (b - a > 0.05) box(g, b - a, 0.1, d, floorC, (a + b) / 2, y - 0.05, cz, FL.tex).userData.floorSlab = true
      const rx = h0 > rm.x0 + 1 ? h0 - 0.15 : h1 + 0.15; box(g, 0.3, 3, d - 4, '#5d381a', rx, y + 1.5, cz + 2).userData.cut = true }   // a rail along the stairwell
    else { const lift = (rooms.indexOf(rm) % 4) * 0.008, s = box(g, w, 0.1, d, floorC, cx, y - 0.05 + lift, cz, FL.tex); s.userData.floorSlab = true }   /* rooms' finishes a few millimetres apart in height: two floors never share one plane */   // a thin finish, flush with the next room's: no slab edges or steps when walls are cut away
    for (const [axis, at0, a, b, off] of [['x', rm.z0, rm.x0, rm.x1, WT / 2], ['x', rm.z1, rm.x0, rm.x1, -WT / 2], ['z', rm.x0, rm.z0, rm.z1, WT / 2], ['z', rm.x1, rm.z0, rm.z1, -WT / 2]])
      wall(g, axis, at0, a, b, y, opsOn(axis, at0, rm.floor), rm.wall, off, true, true)
    const L = new T.PointLight(roomIsDark(rm.kind) ? '#b06bff' : '#ffffff', roomIsDark(rm.kind) ? 8 : 26, Math.max(w, d) * 1.6, 1.3); L.position.set(cx, y + H - 1.2, cz); L.userData.roomLamp = true; g.add(L)
    if (!roomIsDark(rm.kind)) { const F2 = new T.PointLight('#fff8f0', 8, Math.max(w, d) * 1.5, 1.2); F2.position.set(cx, y + 6.5, rm.z1 - 1.5); F2.userData.roomLamp = true; g.add(F2) }   // a soft key light from the front (the camera side): faces are lit like a TV set, never only from the ceiling
    const lamp = box(g, 2.4, 0.3, 2.4, '#ffffff', cx, y + H - 0.75, cz); lamp.userData.cut = true
    // the ceiling (the floor above covers it; the top storey gets its own)
    { const c = box(g, w, 0.12, d, '#f6f4ee', cx, y + H - 0.5, cz); c.userData.cut = true; c.castShadow = false }   // a white ceiling (under the floor above, or under the roof)
    if (rm.up) { // a straight flight against the side wall, up to the stairwell in the floor above
      const n = 16, sx = (rm.up[0] + rm.up[1]) / 2, sc = pick(r, ['#8a5a2c', '#a07c56', '#cfd4dc']); for (let i = 0; i < n; i++) { const st = box(g, 6, (H / n) * (i + 1), d / n, sc, sx, ((H / n) * (i + 1)) / 2 + y, rm.z1 - (d / n) * (i + 0.5)); st.userData.stairs = true } }
  }
  // one continuous base slab per storey under every room (the finishes sit on it), with the stairwell open
  for (let f = 0; f < P.floors.length; f++) { const holes = rooms.filter((x) => x.floor === f && x.hole)
    if (!holes.length) { const base = box(g, P.W + WT * 2, 0.4, P.D + WT * 2, '#cfc8bc', 0, f * H - 0.3, 0); base.userData.floorSlab = true; base.userData.cut = f > 0; continue }
    const hx0 = Math.min(...holes.map((x) => x.hole[0])), hx1 = Math.max(...holes.map((x) => x.hole[1])), hz0 = Math.min(...holes.map((x) => x.z0)), hz1 = Math.max(...holes.map((x) => x.z1))
    for (const [x0, x1, z0, z1] of [[-P.W / 2 - WT, hx0, -P.D / 2 - WT, P.D / 2 + WT], [hx1, P.W / 2 + WT, -P.D / 2 - WT, P.D / 2 + WT], [hx0, hx1, -P.D / 2 - WT, hz0], [hx0, hx1, hz1, P.D / 2 + WT]]) if (x1 - x0 > 0.05 && z1 - z0 > 0.05) { const m = box(g, x1 - x0, 0.4, z1 - z0, '#cfc8bc', (x0 + x1) / 2, f * H - 0.3, (z0 + z1) / 2); m.userData.floorSlab = true; m.userData.cut = true } }
  // outer facade: one layer outside the footprint per storey, with the same openings
  const facadeFrom = g.children.length
  for (let f = 0; f < P.floors.length; f++) {
    const y = f * H
    for (const [axis, at0, a, b, off] of [['x', -P.D / 2, -P.W / 2, P.W / 2, -WT / 2], ['x', P.D / 2, -P.W / 2, P.W / 2, WT / 2], ['z', -P.W / 2, -P.D / 2, P.D / 2, -WT / 2], ['z', P.W / 2, -P.D / 2, P.D / 2, WT / 2]])
      wall(g, axis, at0, a - WT, b + WT, y, opsOn(axis, at0, f), (P.facadeLit ??= '#' + new T.Color(P.facade).multiplyScalar(1.22).getHexString()), off * 3, true, false, P.facadeTex)   /* a textured wall is lighter underneath: the surface itself darkens it */
    if (P.spec?.glassy) for (const [axis, at0, a, b] of [['x', P.D / 2 + WT * 1.6, -P.W / 2, P.W / 2], ['x', -P.D / 2 - WT * 1.6, -P.W / 2, P.W / 2]]) { const m = box(g, b - a, 0.6, 0.4, '#5a6b7d', 0, y + H - 0.3, at0); m.userData.cut = true }   // floor bands on a glass tower
  }
  const facadeTo = g.children.length
  // window glass and frames, door leaves (hinged), the front door
  for (const o of openings) {
    const y = o.floor * H, cx = o.axis === 'x' ? o.c : o.at, cz = o.axis === 'x' ? o.at : o.c, rot = o.axis === 'x' ? 0 : Math.PI / 2
    const kinds = o.rooms.map((n) => byName(n)?.kind)
    if (o.kind === 'window') { const gl = new T.Mesh(new T.PlaneGeometry(o.w, o.y1 - o.y0), kinds.includes('nave') ? stained(r) : glassM); gl.position.set(cx, y + (o.y0 + o.y1) / 2, cz); gl.rotation.y = rot; gl.userData.cut = true; g.add(gl)
      if (!kinds.includes('nave')) { const H = o.y1 - o.y0, my = y + (o.y0 + o.y1) / 2, ax = o.axis === 'x', bar = (w, h, dx, dy) => { const m = box(g, ax ? w : 0.32, h, ax ? 0.32 : w, '#f4f4f2', cx + (ax ? dx : 0), my + dy, cz + (ax ? 0 : dx)); m.userData.cut = true }   // a white frame and a cross of glazing bars: it reads as a window
        bar(o.w, 0.22, 0, H / 2 - 0.11); bar(o.w, 0.22, 0, -H / 2 + 0.11); bar(0.22, H, -o.w / 2 + 0.11, 0); bar(0.22, H, o.w / 2 - 0.11, 0); bar(0.16, H, 0, 0); bar(o.w, 0.16, 0, H * 0.12) }
      const sill = box(g, o.axis === 'x' ? o.w + 0.6 : 1.7, 0.3, o.axis === 'x' ? 1.7 : o.w + 0.6,   /* sticks out past the facade cladding (flush faces flickered) */ '#ffffff', cx, y + o.y0 - 0.15 + 0.07, cz); sill.userData.cut = true; continue }   // its top just above the opening's sill line (a shared plane with the wall under the window flickered)
    const hinge = new T.Group(), leafW = o.w - 0.3, color = o.front ? pick(r, ['#c8392f', '#2f5aa8', '#2e9c6a', '#22242c', '#8a5a2c']) : pick(r, ['#ffffff', '#f4f1e8', '#a07c56'])
    hinge.position.set(o.axis === 'x' ? o.c - o.w / 2 + 0.15 : o.at, y, o.axis === 'x' ? o.at : o.c - o.w / 2 + 0.15); hinge.rotation.y = rot
    if (kinds.includes('cell')) { for (let bx = 0.2; bx < leafW; bx += 0.75) box(hinge, 0.18, o.y1 - 0.2, 0.18, '#5a5d63', bx, (o.y1 - 0.2) / 2, 0).userData.cut = true; for (const by of [0.4, o.y1 / 2, o.y1 - 0.5]) box(hinge, leafW, 0.25, 0.25, '#5a5d63', leafW / 2, by, 0).userData.cut = true }   // a cell door is bars
    else { const leaf = box(hinge, leafW, o.y1 - 0.2, 0.25, color, leafW / 2, (o.y1 - 0.2) / 2, 0); leaf.userData.cut = true; leaf.userData.door = true; leaf.userData.tex = 'none' }
    box(hinge, 0.25, 0.25, 0.6, '#f2c230', leafW - 0.6, 4.2, 0).userData.cut = true
    hinge.userData.carried = true   // a door never blocks the walking routes (people walk through doorways)
    g.add(hinge)
    const D = { rooms: o.rooms, pos: Wp(cx, y, cz), hinge, front: !!o.front, v: 0, open(v) { D.v = Math.max(0, Math.min(1, v)); hinge.rotation.y = rot - D.v * (Math.PI / 2) * 0.92 } }
    D.open(o.front ? 0 : 0.85)   // inside doors stand open, the front door is shut
    hinge.userData.doorD = D   // v3.8: the director swings it (people walking through, the story's "door" commands)
    doors.push(D)
  }
  // roof
  const top = P.floors.length * H
  if (P.roof === 'gable') { const rc = pick(r, ROOF), ov = 2, half = P.D / 2 + ov, rise = 9, len = Math.hypot(half, rise), ang = Math.atan2(rise, half)
    for (const s of [-1, 1]) { const m = box(g, P.W + 2 * ov, 0.8, len, rc, 0, top + rise / 2, (s * half) / 2); m.rotation.x = s * ang; m.userData.cut = true }
    for (const s of [-1, 1]) { const sh = new T.Shape(); sh.moveTo(-P.D / 2, 0); sh.lineTo(P.D / 2, 0); sh.lineTo(0, rise); sh.closePath(); const m = new T.Mesh(new T.ShapeGeometry(sh), mat(P.facade)); m.position.set((s * P.W) / 2, top, 0); m.rotation.y = (s * Math.PI) / 2; m.material.side = T.DoubleSide; m.userData.cut = true; g.add(m) } }
  else if (P.roof === 'gableZ') { const rc = pick(r, ROOF), ov = 2, half = P.W / 2 + ov, rise = 9, len = Math.hypot(half, rise), ang = Math.atan2(rise, half)   // the ridge runs front to back
    for (const s of [-1, 1]) { const m = box(g, len, 0.8, P.D + 2 * ov, rc, (s * half) / 2, top + rise / 2, 0, 'shingle'); m.rotation.z = -s * ang; m.userData.cut = true }
    for (const s of [-1, 1]) { const sh = new T.Shape(); sh.moveTo(-P.W / 2, 0); sh.lineTo(P.W / 2, 0); sh.lineTo(0, rise); sh.closePath(); const m = new T.Mesh(new T.ShapeGeometry(sh), mat(P.facade)); m.position.set(0, top, (s * P.D) / 2); m.material.side = T.DoubleSide; m.userData.cut = true; g.add(m) } }
  else if (P.roof === 'hip') { const rc = pick(r, ROOF), ov = 2, x0 = -P.W / 2 - ov, x1 = P.W / 2 + ov, z0 = -P.D / 2 - ov, z1 = P.D / 2 + ov, rise = 8, inset = Math.min(P.W, P.D) / 2 + ov
    const rx0 = Math.min(0, x0 + inset), rx1 = Math.max(0, x1 - inset), y = top, Y = top + rise, v = [x0, y, z0, x1, y, z0, rx1, Y, 0, rx0, Y, 0, x1, y, z1, x0, y, z1, rx0, Y, 0, rx1, Y, 0]   // four slopes to a short ridge
    const idx = [0, 3, 2, 0, 2, 1, 4, 7, 6, 4, 6, 5, 1, 2, 7, 1, 7, 4, 5, 6, 3, 5, 3, 0], g0 = new T.BufferGeometry(); g0.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g0.setIndex(idx); const gg = g0.toNonIndexed(); gg.computeVertexNormals()
    const uv = []; const pa = gg.attributes.position; for (let i = 0; i < pa.count; i++) uv.push(pa.getX(i), pa.getZ(i)); gg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    const m = new T.Mesh(gg, mat(rc)); m.material.side = T.DoubleSide; m.castShadow = true; m.userData.cut = true; m.userData.tex = 'shingle'; m.userData.uvStuds = true; g.add(m) }
  else { const m = box(g, P.W + 1, 1, P.D + 1, '#6f747c', 0, top + 0.5, 0, 'concrete'); m.userData.cut = true; for (let k = 0; k < Math.max(1, Math.floor(P.W / 24)); k++) { const sk = box(g, 5, 0.6, 5, '#bfe3ff', -P.W / 2 + (k + 0.5) * (P.W / Math.max(1, Math.floor(P.W / 24))), top + 1.2, -P.D * 0.15); sk.userData.cut = true }   /* a gravel roof with skylights, never a blank white slab */ const pa = box(g, P.W + 1.6, 1.6, 0.6, P.facade, 0, top + 1.3, P.D / 2 + 0.5); pa.userData.cut = true }
  if (P.roof === 'steeple') { // a church: a bell tower over the entrance with a spire and a cross
    const tx = 0, tz = P.D / 2 - 5, tw = 9, th = 16, c0 = P.facade; for (const m of [box(g, tw, th, tw, c0, tx, top + th / 2, tz)]) m.userData.cut = true
    const sp = new T.Mesh(new T.ConeGeometry(tw * 0.72, 14, 4), mat(pick(r, ['#5a5d63', '#2f3a52', '#8a3a2c']))); sp.position.set(tx, top + th + 7, tz); sp.rotation.y = Math.PI / 4; sp.userData.cut = true; g.add(sp)
    box(g, 0.6, 5, 0.6, '#f2c230', tx, top + th + 16.5, tz).userData.cut = true; box(g, 3, 0.6, 0.6, '#f2c230', tx, top + th + 17.5, tz).userData.cut = true
    const bell = box(g, 3, 3, 0.4, '#22242c', tx, top + th - 4, tz + tw / 2 + 0.1); bell.userData.cut = true }
  // a name sign over the entrance (public buildings)
  const name = P.spec?.sign; if (name) { const fd = openings.find((o) => o.front); if (fd) { const c = document.createElement('canvas'); c.width = 1024; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#22242c'; x.fillRect(0, 0, 1024, 200); x.fillStyle = '#ffffff'; let fs = 150; do { x.font = `700 ${fs}px Montserrat, sans-serif`; fs -= 6 } while (x.measureText(name).width > 960); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 512, 104)
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const sm = new T.Mesh(new T.PlaneGeometry(Math.min(P.W * 0.8, name.length * 1.7 + 3), 2.6), new T.MeshBasicMaterial({ map: t })); sm.position.set(fd.c, 10.75, P.D / 2 + WT * 3 + 0.2)   /* between the canopy and the eaves: never behind the canopy */; g.add(sm) } }
  // furnish every room by its purpose (the procedural room rules), keeping clear of doors, windows and stairs
  for (const rm of rooms) {
    const ops = openings.filter((o) => o.floor === rm.floor && (o.rooms.includes(rm.name) || o.kind === 'window') && (o.axis === 'x' ? Math.abs(o.at - rm.z0) < 0.01 || Math.abs(o.at - rm.z1) < 0.01 : Math.abs(o.at - rm.x0) < 0.01 || Math.abs(o.at - rm.x1) < 0.01))
    const keep = []; for (const s0 of [rm.up, rm.hole]) if (s0) keep.push([s0[0] - 1, rm.z0, s0[1] + 1, rm.z1])
    rm.items = []
    const furnFrom = g.children.length
    globalThis.FK_ROOM_NAME = rm.name   // the agent's pieces are asked per room name (places[].pieces)
    if (rm.kind !== 'hall') furnishRoom(g, rm.kind, rng(seed * 101 + rooms.indexOf(rm) * 17), { x0: rm.x0 + WT, x1: rm.x1 - WT, z0: rm.z0 + WT, z1: rm.z1 - WT, y: rm.y, front: rm.z1, items: rm.items, seats: (rm.seats = []), view: Math.cos(turn) < 0 ? 1 : -1 }, ops, keep)   // view: the wall the camera looks toward (stories film from world +z)
    // nothing of a room pokes through its walls onto the street: a piece crossing them is pushed back in, or left out if it can't fit
    { g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), lo = { x0: rm.x0 + WT * 2, x1: rm.x1 - WT * 2, z0: rm.z0 + WT * 2, z1: rm.z1 - WT * 2 }
      for (const ch of g.children.slice(furnFrom)) { const b = new T.Box3().setFromObject(ch).applyMatrix4(inv); if (b.isEmpty()) continue
        if (b.max.x - b.min.x > lo.x1 - lo.x0 || b.max.z - b.min.z > lo.z1 - lo.z0) { g.remove(ch); continue }
        const dx = b.min.x < lo.x0 ? lo.x0 - b.min.x : b.max.x > lo.x1 ? lo.x1 - b.max.x : 0, dz = b.min.z < lo.z0 ? lo.z0 - b.min.z : b.max.z > lo.z1 ? lo.z1 - b.max.z : 0
        if (dx || dz) { ch.position.x += dx; ch.position.z += dz } } }
  }
  // world positions: each room's acting spot is the clear floor nearest its middle (never on a sofa or a rug's table)
  root.updateMatrixWorld(true)
  const blocks = []; root.traverse((o) => { if (!o.isMesh || o.userData.cut || o.userData.floorSlab || o.userData.stairs) return; for (let q = o; q; q = q.parent) if (q.userData.carried) return; const b = new T.Box3().setFromObject(o); if (b.getSize(new T.Vector3()).y > 0.5) blocks.push(b) })
  for (const rm of rooms) {
    const cx = (rm.x0 + rm.x1) / 2, cz = (rm.z0 + rm.z1) / 2, y0 = rm.y + at[1], front = Math.min(9, (rm.z1 - rm.z0) * 0.4)   /* the camera films from inside the room: leave it room in front of the people (a spot by the front wall left space for one face only) */
 const clearW = (x, z) => { const [wx, , wz] = Wp(x, 0, z); return clear(wx, wz) }
    const clear = (x, z) => { const pb = new T.Box3(new T.Vector3(x - 3.6, y0 + 0.3, z - 1.6), new T.Vector3(x + 3.6, y0 + 5, z + 1.6)); return !blocks.some((b) => b.intersectsBox(pb)) }
    // the spot: clear floor for a group (three people side by side, ~16 studs) with room for the camera in front; failing
    // that a spot for one person with camera room; failing that the old rule (clear floor anywhere but the back wall)
    const clearG = (x, z, hw) => { const [wx, , wz] = Wp(x, 0, z), pb = new T.Box3(new T.Vector3(wx - hw, y0 + 0.3, wz - 1.6), new T.Vector3(wx + hw, y0 + 5, wz + 1.6)); return !blocks.some((b) => b.intersectsBox(pb)) }
    let best = null
    for (const [hw, fr, R] of [[8, front, 10], [3.6, front, 10], [3.6, 2, 8]]) { search: for (let rr = 0; rr <= R; rr += 1) for (let k = 0; k < Math.max(1, rr * 6); k++) { const a = (k / Math.max(1, rr * 6)) * Math.PI * 2, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; if (x < rm.x0 + Math.min(hw, (rm.x1 - rm.x0) / 2 - 0.5) || x > rm.x1 - Math.min(hw, (rm.x1 - rm.x0) / 2 - 0.5) || z < rm.z0 + 3 || z > rm.z1 - fr) continue; if (clearG(x, z, hw)) { best = [x, z]; break search } } if (best) break }
    best ??= [cx, cz]
    rm.local = [best[0], rm.y, best[1]]; rm.center = Wp(best[0], rm.y, best[1]) }
  const B = {
    root, rooms, doors, type, plan: P, storeys: P.floors.length,
    room: (n) => byName(n),
    spot: (n) => (n === 'outside' ? Wp(...outL) : byName(n)?.center),
    door(a, b) { if (a === 'front') return doors.find((d) => d.front); return doors.find((d) => d.rooms.includes(a) && (b == null || d.rooms.includes(b))) ?? doors.find((d) => d.rooms.includes(byName(a)?.name) && (b == null || d.rooms.includes(byName(b)?.name))) },
    /** the doorways between two rooms on one floor, in walking order (a breadth-first search over the door graph) */
    path(a, b) { const A = byName(a)?.name, Bn = byName(b)?.name; if (!A || !Bn) return []; const prev = { [A]: null }, q = [A]
      while (q.length) { const n = q.shift(); if (n === Bn) break; for (const d of doors) if (d.rooms.includes(n)) { const m = d.rooms.find((x) => x !== n); if (m && m !== 'front' && !(m in prev)) { prev[m] = [n, d]; q.push(m) } } }
      const out = []; let n = Bn; while (prev[n]) { out.unshift(prev[n][1]); n = prev[n][0] } return out },
  }
  /** The walking route between two rooms as world points [x, y, z]: through each doorway (a step either side of it), and up
   * or down the stairs when the rooms are on different floors. */
  const routeLocal = (a, b) => {
    const A = byName(a), Bm = byName(b); if (!A || !Bm) return []
    const pts = [A.local.slice()], ox = 0, oy = 0, oz = 0   // worked out in the building's own frame, turned to world at the end
    const through = (list, from) => { let cur = from; for (const dd of list) { const o = openings.find((q) => q.kind === 'door' && q.rooms.includes(dd.rooms[0]) && q.rooms.includes(dd.rooms[1])); if (!o) continue
        const y = o.floor * H + oy, nx = o.axis === 'x' ? 0 : 1, nz = o.axis === 'x' ? 1 : 0, cx = (o.axis === 'x' ? o.c : o.at) + ox, cz = (o.axis === 'x' ? o.at : o.c) + oz
        const R0 = byName(cur), side = R0 ? Math.sign((o.axis === 'x' ? (R0.z0 + R0.z1) / 2 - o.at : (R0.x0 + R0.x1) / 2 - o.at)) || 1 : 1
        pts.push([cx + nx * side * 2.5, y, cz + nz * side * 2.5], [cx - nx * side * 2.5, y, cz - nz * side * 2.5]); cur = dd.rooms.find((x) => x !== cur) ?? cur } }
    if (A.floor === Bm.floor) through(B.path(A.name, Bm.name), A.name)
    else { // floor by floor up or down the stairs
      const stairsOn = (f) => rooms.find((x) => x.floor === f && x.stairRoom); let cur = A.name, f = A.floor
      while (f !== Bm.floor) { const lo = stairsOn(Math.min(f, Bm.floor > f ? f : f - 1)), hi = stairsOn(Bm.floor > f ? f + 1 : f); if (!lo || !hi) break
        const sx = (lo.up[0] + lo.up[1]) / 2 + ox, inward = lo.up[0] > (lo.x0 + lo.x1) / 2 ? -5 : 5
        const bottom = [sx, lo.y + oy, lo.z1 - 1.5 + oz], approach = [sx + inward, lo.y + oy, lo.z1 - 2 + oz], topP = [sx, hi.y + oy, lo.z0 + 1 + oz], off = [sx + inward * 1.4, hi.y + oy, lo.z0 + 2.5 + oz]
        if (Bm.floor > f) { through(B.path(cur, lo.name), cur); pts.push(approach, bottom, topP, off); cur = hi.name; f++ } else { through(B.path(cur, hi.name), cur); pts.push(off, topP, bottom, approach); cur = lo.name; f-- } }
      through(B.path(cur, Bm.name), cur) }
    pts.push(Bm.local.slice()); return pts }
  // the street side of the front door: 'outside' works as a room name in route, walk and spot
  const outZ = P.D / 2 + (SCHOOLY.has(type) ? 14 : 8), fd = openings.find((o) => o.front), outL = fd ? [fd.c, 0, outZ] : [0, 0, outZ],   /* past a school's columned entrance */ dOut = fd ? [fd.c, 0, fd.at + 2.5] : outL, dIn = fd ? [fd.c, 0, fd.at - 2.5] : outL
  B.route = (a, b) => { let pts
    if (a === 'outside' && b === 'outside') pts = [outL]
    else if (a === 'outside') pts = [outL, dOut, dIn, ...routeLocal(P.front, b)]
    else if (b === 'outside') pts = [...routeLocal(a, P.front), dIn, dOut, outL]
    else pts = routeLocal(a, b)
    return pts.map((q) => Wp(q[0], q[1], q[2])) }
  B.outside = Wp(...outL)
  /** Walk someone along B.route(from, to): d = direct(), c = the person. o: { speed (studs/s, 4.5), at (seconds into the
   * shot to start), last (only the last N studs of the route: they come in through the doorway), face }. Doors on the way
   * swing open as they reach them. Returns { arrived }. */
  B.walk = (d, c, from, to, o = {}) => {
    { const R = byName(to); if (R) { const bx = new T.Box3(); for (const [x, z] of [[R.x0, R.z0], [R.x1, R.z0], [R.x0, R.z1], [R.x1, R.z1]]) for (const yy of [R.y, R.y + 11.2]) bx.expandByPoint(root.localToWorld(new T.Vector3(x, yy, z))); c.enteringRoom = bx; c.enteringSpot = R.center } }   // the camera films an entrance from inside the room they walk into, set up once
    const key = `${from}>${to}>${c.root.scale.x}`, cache = (B.walkCache ??= {})
    let pts = cache[key]
    if (!pts) { const raw = B.route(from, to), scene = (() => { let p = root; while (p.parent) p = p.parent; return p })(); pts = raw.length ? [raw[0]] : []
      // every flat leg goes around the furniture (the engine's A*); stairs legs stay straight
      for (let i = 1; i < raw.length; i++) { const a = raw[i - 1], b = raw[i]
        if (Math.abs(a[1] - b[1]) > 0.5) { pts.push(b); continue }
        const legs = navPath(scene, a[0], a[2], b[0], b[2], c.root.scale.x * 1.5, a[1]) /* elbow room: swinging arms never brush the furniture */; for (const [x, z] of legs.slice(1)) pts.push([x, a[1], z]) }
      cache[key] = pts }
    if (pts.length < 2) return { arrived: true }
    const seg = []; let total = 0; for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); seg.push(L); total += L }
    const start = o.last ? Math.max(0, total - o.last) : 0, dist = Math.min(total, start + (o.speed ?? 4.5) * Math.max(0, d.u - (o.at ?? 0)))
    let k = 0, rem = dist; while (k < seg.length - 1 && rem > seg[k]) { rem -= seg[k]; k++ }
    const a = pts[k], b = pts[k + 1], t = seg[k] ? Math.min(1, rem / seg[k]) : 1, P = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    const yaw = (Math.atan2(b[0] - a[0], b[2] - a[2]) * 180) / Math.PI, done = dist >= total - 0.01
    d.show(c, P[0], P[1], P[2], done ? (o.endTurn ?? 0) : yaw, o.face ?? 'neutral'); if (!done) { c.walk(3.6 * dist / c.root.scale.x); c.root.position.y += 0.08 * c.root.scale.x }   /* a long stride dips the sole: lift it clear of the floor */
    for (const D of doors) { const q = Math.hypot(D.pos[0] - P[0], D.pos[2] - P[2]); if (Math.abs(D.pos[1] - P[1]) < 4 && q < 7) D.open(Math.max(D.v, 1 - (q - 2) / 5)) }
    return { arrived: done } }
  /** Use a piece of furniture: B.use(d, c, room, activity, { face, at }). Activities: sleep (lie in bed), sit, watch, game
   * (sofa, controller in hand), poop (toilet), shower (stand in the tub, scrub), bath, work (desk, typing), eat (dining
   * table), cook (stove), brush (sink). Puts the person on the right spot of the right piece, facing the right way, and
   * moves them while they do it. Returns the piece used (or null when the room has none). */
  B.use = (d, c, room, act, o = {}) => {
    const R = byName(room); if (!R) return null
    const want = { write: ['bed', 'desk'], sleep: ['bed'], nap: ['bed', 'sofa'], sit: ['sofa', 'armchair'], watch: ['sofa', 'armchair'], game: ['sofa', 'armchair', 'desk', 'officedesk'], poop: ['toilet'], shower: ['tub'], bath: ['tub'], work: ['officedesk', 'desk', 'teacherdesk'], study: ['desk', 'officedesk'], eat: ['dining', 'lunchtable', 'booth'], cook: ['stove', 'counter'], brush: ['sink'], wash: ['sink'] }[act] ?? [act]
    const it = want.map((n) => R.items?.find((x) => x.name === n)).find(Boolean); if (!it) return null
    root.updateMatrixWorld(true); const ob = it.obj, yaw = ob.rotation.y + root.rotation.y
    // the piece's real footprint in the world (its own model, not the things that come with it), and the way into the room
    const core = new T.Box3().setFromObject(ob.children[0] ?? ob), cen = core.getCenter(new T.Vector3()), fx = Math.sin(yaw), fz = Math.cos(yaw), depth = Math.abs(fx) > 0.5 ? core.max.x - core.min.x : core.max.z - core.min.z, top = core.max.y - core.min.y
    const W = (lx, ly, lz) => { const k = lz - depth / 2; return new T.Vector3(cen.x + fx * k + Math.cos(yaw) * lx, core.min.y + ly, cen.z + fz * k - Math.sin(yaw) * lx) }   // lz measured from the back of the piece, toward the room
    const t = Math.max(0, d.u - (o.at ?? 0)), s = c.root.scale.x, deg = (yaw * 180) / Math.PI, sin = Math.sin
    const facing = ['work', 'study', 'cook', 'brush', 'wash', 'eat'].includes(act)   // these face the piece (back half to the room)
    if (act === 'sleep' || act === 'nap' && it.name === 'bed') {
      const p = W(0, top * 0.5, depth * 0.88); d.show(c, p.x, p.y, p.z, deg, o.face ?? 'sleep'); c.root.rotation.order = 'YXZ'; c.root.rotation.x = -Math.PI / 2 + 0.06
      c.pose({ armL: [8, 4], armR: [8, 4], head: [-4 + 2 * sin(t * 1.4), 0, 0] }); c.root.position.y += 0.1 * Math.max(0, sin(t * 1.4)) * s; c.touching = true; c.airborne = true; c.still = true; return it }
    if (act === 'write' && it.name === 'bed') {   // sitting on the side of the bed, writing on the lap: on the measured mattress by the seating rules
      const wid = Math.abs(fx) > 0.5 ? core.max.z - core.min.z : core.max.x - core.min.x, rc = new T.Vector3((R.x0 + R.x1) / 2, 0, (R.z0 + R.z1) / 2), sideOf = (sd) => W(sd * (wid / 2 + 2), 0, depth * 0.62), side = (o.slot ?? 0) % 2 ? -1 : 1, roomward = sideOf(1).distanceTo(root.localToWorld(rc.clone())) < sideOf(-1).distanceTo(root.localToWorld(rc.clone())) ? 1 : -1, sd2 = o.slot != null ? side : roomward, p = W(sd2 * (wid / 2 - 0.9 * s), 0, depth * 0.62)   /* the side of the bed that faces into the room (a bed stands against a wall: the wall side leaves no room for the camera) */
      const seatY = (it.sideY ??= (() => { const h = new T.Raycaster(new T.Vector3(p.x, core.max.y + 3, p.z), new T.Vector3(0, -1, 0)).intersectObject(ob, true)[0]; return h ? h.point.y : core.min.y + top * 0.55 })())
      sitOn(d, c, { x: p.x, z: p.z, seatY, yaw: deg + sd2 * 90, face: o.face ?? 'determined' })
      c.pose({ armL: [52, -14], armR: [58 + 5 * sin(t * 22), -20 + 4 * sin(t * 11)], head: [28, 0, 0], torso: [10, 0, 0] }); c.still = true; return it }
    if (act === 'shower' || act === 'bath') {
      const p = W(0, 0, depth * 0.5); if (act === 'bath') { d.sit(c, p.x, p.y + top * 0.55, p.z, deg + 90, o.face ?? 'happy'); c.pose({ armL: [40, 30 + 10 * sin(t * 4)], armR: [40, 30 - 10 * sin(t * 4)] }) }
      else { d.show(c, p.x, p.y + top * 0.25, p.z, deg, o.face ?? 'happy'); c.airborne = true; c.pose({ armL: [165, 22 + 14 * sin(t * 9)], armR: [165, 22 - 14 * sin(t * 9)], head: [6 * sin(t * 4.5), 0, 0] }) }
      c.touching = true; c.still = true; return it }
    if (act === 'poop') { const p = W(0, 0, depth * 0.74); d.sit(c, p.x, p.y + top * 0.44, p.z, deg, o.face ?? (Math.floor(t * 1.3) % 2 ? 'teeth' : 'determined')); c.pose({ armL: [38, 10], armR: [38, 10], torso: [10 + 3 * sin(t * 18) * (Math.floor(t * 1.3) % 2), 0, 0] }); c.still = true; return it }
    if (['sit', 'watch', 'game', 'nap'].includes(act) && !facing && ['sofa', 'armchair'].includes(it.name)) {
      const p = W((o.slot ?? 0) * 2.4, 0, depth * 0.55)
      // the real seat: a ray straight down onto this piece, at the middle of its seat (a guess from its total height sank people into sofas with tall backs)
      const seatY = (it.seatY ??= (() => { ob.updateMatrixWorld(true); const rc = new T.Raycaster(new T.Vector3(p.x, core.max.y + 3, p.z), new T.Vector3(0, -1, 0), 0, top + 6), ys = [0, 0.5, -0.5].map((dx) => { rc.ray.origin.set(p.x + Math.cos(yaw) * dx, core.max.y + 3, p.z - Math.sin(yaw) * dx); return rc.intersectObject(ob, true)[0]?.point.y }).filter((y) => y != null && y > core.min.y + 0.6 && y < core.max.y - top * 0.18); return ys.length ? Math.min(...ys) : core.min.y + top * 0.45 })())
      sitOn(d, c, { x: p.x, z: p.z, seatY, yaw: deg, face: o.face ?? (act === 'game' ? 'determined' : act === 'nap' ? 'sleep' : 'neutral'), chair: ob })   // the seating rules (seating.js)
      if (act === 'game') c.pose({ armL: [62 + 3 * sin(t * 23), 12], armR: [62 + 3 * sin(t * 19 + 1), 12], head: [12, 0, 0], torso: [8 + 4 * sin(t * 2.2), 0, 0] })
      c.still = true; return it }
    // facing the piece: a chair or a spot in front of it
    let front = W(0, 0, depth + 1.8 * s), tableYaw = null; const seated = ['work', 'study', 'eat', 'game'].includes(act)
    if (act === 'eat') {   // v3.8: seats around the table itself: each eater gets a side of the real tabletop, facing its middle
      const tb = core, tc = tb.getCenter(new T.Vector3()), hx = (tb.max.x - tb.min.x) / 2, hz = (tb.max.z - tb.min.z) / 2, gap = 1.7 * s
      const sides = [[0, hz + gap], [0, -hz - gap], [hx + gap, 0], [-hx - gap, 0]], k = (it.eaters ??= []).indexOf(c.name) < 0 ? it.eaters.push(c.name) - 1 : it.eaters.indexOf(c.name), sd = sides[k % 4]
      front = new T.Vector3(tc.x + sd[0], tb.min.y, tc.z + sd[1]); tableYaw = (Math.atan2(tc.x - front.x, tc.z - front.z) * 180) / Math.PI
      if (it.chairs?.[c.name]) it.chair = it.chairs[c.name]; else it.chair = null }
    if (seated) { if (it.chair && it.chair.getWorldPosition(new T.Vector3()).setY(front.y).distanceTo(front) > 1.6) it.chair = null   /* the piece's own seat is somewhere else (a bench on the far side): nobody sits on the air, they get a chair where they sit */
      if (!it.chair) { const ch = new T.Group(); const seat = new T.Mesh(new T.BoxGeometry(2.4, 0.3, 2.4), new T.MeshStandardMaterial({ color: '#22242c' })); seat.position.y = 1.9; ch.add(seat); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new T.Mesh(new T.BoxGeometry(0.25, 1.9, 0.25), seat.material); l.position.set(x, 0.95, z); ch.add(l) } const bk = new T.Mesh(new T.BoxGeometry(2.4, 2.6, 0.3), seat.material); bk.position.set(0, 3.2, 1.1); ch.add(bk); const par = root.parent ?? root; par.updateWorldMatrix(true, false); ch.position.copy(par.worldToLocal(front.clone())); ch.rotation.y = tableYaw != null ? (tableYaw * Math.PI) / 180 + Math.PI : yaw; ch.userData.carried = true; par.add(ch); it.chair = ch; if (tableYaw != null) (it.chairs ??= {})[c.name] = ch }   /* placed in its parent's own frame (the town sits 4000 studs off: a world position put the chair out in the void) */
      sitOn(d, c, { x: front.x, z: front.z, seatY: seatTop(it.chair) ?? front.y + 2.05, yaw: tableYaw ?? deg + 180, face: o.face ?? (act === 'eat' ? 'happy' : act === 'work' ? 'bored' : 'determined'), chair: it.chair, table: ob })   // the seating rules: on the real seat, knees under the top
      if (act === 'work' || act === 'study') c.pose({ armL: [78 + 5 * sin(t * 26), 8], armR: [78 + 5 * sin(t * 26 + 2), 8], head: [8, 0, 0] })
      else if (act === 'eat') { const k = Math.max(0, sin(t * 3)); c.pose({ armL: [60, 6], armR: [60 + 80 * k, 18 - 10 * k], head: [6 - 6 * k, 0, 0] }) }
      else c.pose({ armL: [62 + 3 * sin(t * 23), 12], armR: [62 + 3 * sin(t * 19 + 1), 12] })
      c.still = true; return it }
    d.show(c, front.x, front.y, front.z, deg + 180, o.face ?? (act === 'cook' ? 'happy' : 'neutral'))
    if (act === 'fridge') {   // v3.8: the door swings open on its hinge (0.4 s, eased) and cold light spills out over their face
      const D = (it.door ??= (() => { const fb = core, w = fb.max.x - fb.min.x, h = fb.max.y - fb.min.y, dz = Math.min(0.25, depth * 0.08), hinge = new T.Group(), door = new T.Mesh(new T.BoxGeometry(Math.abs(fx) > 0.5 ? fb.max.z - fb.min.z : w, h * 0.94, dz), new T.MeshStandardMaterial({ color: '#eef2f4', roughness: 0.35 }))
        const wid = door.geometry.parameters.width; door.position.set(wid / 2, h * 0.47, dz / 2); hinge.add(door); const handle = new T.Mesh(new T.BoxGeometry(0.12, h * 0.25, 0.14), new T.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.3, metalness: 0.4 })); handle.position.set(wid - 0.25, h * 0.55, dz + 0.07); hinge.add(handle)
        const glow = new T.PointLight('#cfe8ff', 0, 7, 1.6); glow.position.set(wid / 2, h * 0.55, -0.4); hinge.parent; const lightG = new T.Group(); lightG.add(glow)
        const p0 = W(-wid / 2, 0, depth + 0.02); hinge.position.copy(p0); hinge.rotation.y = yaw; root.parent ? root.parent.add(hinge) : root.add(hinge); lightG.position.copy(W(0, 0, depth - 0.3)); lightG.rotation.y = yaw; (root.parent ?? root).add(lightG)
        hinge.userData.carried = true; return { hinge, glow } })())
      { const wid0 = Math.abs(fx) > 0.5 ? core.max.z - core.min.z : core.max.x - core.min.x, side = W(wid0 / 2 + 1.6 * s, 0, depth + 1.2 * s); d.show(c, side.x, side.y, side.z, deg - 55, o.face ?? "smirk") }   // beside the door, turned three-quarters to the room: his face and the open door both read
      const k = Math.min(1, t / 0.4), e = k * k * (3 - 2 * k); D.hinge.rotation.y = yaw - e * 1.9; D.glow.intensity = 9 * e; D.hinge.visible = true
      c.pose({ armR: [70, 30 - 20 * e], armL: [10, 8], head: [-6, 0, 0] }); it.obj.userData.inUse = (it.obj.parent?.parent ?? root).userData.frameNo }
    if (act === 'cook') c.pose({ armR: [70 + 12 * sin(t * 6), 20 + 18 * Math.cos(t * 6)], armL: [40, 8] })
    else if (act === 'brush' || act === 'wash') c.pose({ armR: [118, -40 + 8 * sin(t * 20)], head: [-4, 0, 0] })
    c.touching = true; c.still = true; return it }
  // set dressing: decor that would sit inside the person while they use a piece is moved out of the way (hidden), like on a TV set
  const useCore = B.use
  B.use = (d, c, room, act, o) => { let it = useCore(d, c, room, act, o), R = byName(room)
    if (!it && R) { const near = rooms.filter((x) => x !== R).sort((x, y) => (x.floor !== R.floor) - (y.floor !== R.floor) || Math.hypot(x.center[0] - R.center[0], x.center[2] - R.center[2]) - Math.hypot(y.center[0] - R.center[0], y.center[2] - R.center[2]))
      for (const x of near) { it = useCore(d, c, x.name, act, o); if (it) { R = x; break } } }   // the room has no toilet / bed / stove: the nearest room in the building that has one
    if (!it || !R) return it
    { let sc = root; while (sc.parent) sc = sc.parent; it.obj.userData.inUse = (sc.userData.frameNo ?? 0) + 1 }   // the piece being used stays in the shot
    if (['work', 'study', 'cook', 'brush', 'wash', 'eat', 'fridge'].includes(act) || !['sleep', 'nap', 'sit', 'watch', 'game', 'poop', 'shower', 'bath'].includes(act)) c.facingItem = true
    c.root.updateMatrixWorld(true); const pb = new T.Box3().setFromObject(c.root).expandByScalar(0.3)
    for (const x of R.items ?? []) { if (x === it || !['plant', 'lamp', 'trash', 'cabinet', 'armchair', 'wetsign', 'balloons', 'speaker', 'waitchair', 'wheelchair', 'medcabinet', 'crashcart'].includes(x.name)) continue; x.obj.visible = !new T.Box3().setFromObject(x.obj).intersectsBox(pb) }
    return it }
  /** the door nearest a point (to open on a line like "she opened the door") */
  B.doorNear = (p) => doors.reduce((best, D) => (!best || Math.hypot(D.pos[0] - p[0], D.pos[2] - p[2]) < Math.hypot(best.pos[0] - p[0], best.pos[2] - p[2]) ? D : best), null)
  dressOutside(g, P, r, openings, top, type, facadeFrom, facadeTo)   // every building's outside: materials, base, trim, bays, frames, entrance, roof
  addVolumes(g, P, r, top, type)   // its own silhouette: a wing or garage, a taller block, a roof terrace
  if (ground) surround(g, P, r, outL, type)   // standing on its own: a real street round it (road, neighbours, trees, horizon, sky), never a lawn in a void
  texturize(root)   // wood and tile floors get their grain; painted walls stay flat ('none')
  root.userData.building = B; root.userData.world = true
  ;(globalThis.FK_PLACES ??= []).push({ build: `building:${type}`, theme: null, seed, models: [] })
  return B
}

/**
 * The neighbourhood round a building that stands on its own (building.js, ground: true): the road in front with
 * sidewalks, kerbs, lane marks and streetlights, a path from the front door, neighbour houses beside it and across the
 * road, trees and hedges between the lots, a fir line and hills on the horizon, and the game's gradient sky. Seeded, so
 * every building's street differs. Everything is marked backdrop (w.clear-able) and sits outside the building's walls,
 * so every window and every outside shot shows a place, not an empty plane.
 */
// what a building of each kind has parked out front when it stands on its own (the town street does its own: city.js CONTEXT)
const OUT_FRONT = { 'high school': ['bus', 'bus'], cinema: ['taxi', 'sedan'], hospital: ['ambulance', 'ambulance'], 'police station': ['police', 'police'], 'fire station': ['firetruck', 'firetruck'], school: ['bus'], university: ['bus'], museum: ['bus'], store: ['van'], mall: ['taxi', 'sedan'], gym: ['suv'], 'town hall': ['sedan'], office: ['sedan', 'suv'], tower: ['sedan', 'taxi'], church: ['sedan'], house: ['sedan'], apartment: ['hatch', 'sedan'] }
function surround(g, P, r, door, type) {
  const TH = CITY_THEMES.sunny, env = new T.Group(); env.userData.surround = true; g.add(env)
  const mk = (o) => { o.userData.backdrop = true; o.traverse?.((q) => { q.userData.backdrop = true }); env.add(o); return o }
  const slab = (w, h, d, c, x, y, z, tex) => { const m = box(env, w, h, d, c, x, y, z, tex); m.castShadow = false; m.receiveShadow = true; m.userData.backdrop = true; return m }
  const front = P.D / 2, yard = 16 + Math.round(r() * 6), SW = 7, RD = 22, zr = front + yard + SW + RD / 2, L = 900
  slab(L, 0.3, L, pick(r, ['#6fae4f', '#7fbf6a', '#68a84c']), 0, -0.6, 0, 'grass')
  slab(P.W + 8, 0.12, P.D + 8, '#cfd4dc', 0, -0.39, 0, 'concrete')
  slab(L, 0.1, RD, TH.road ?? '#a3a8b0', 0, -0.38, zr, 'asphalt')
  for (const sz of [-1, 1]) { slab(L, 0.3, SW, '#cfd4dc', 0, -0.3, zr + sz * (RD / 2 + SW / 2), 'concrete'); slab(L, 0.34, 0.6, '#9aa3ad', 0, -0.28, zr + sz * RD / 2, 'concrete') }
  for (let x = -L / 2; x < L / 2; x += 9) slab(4.5, 0.02, 0.4, '#f4f1e8', x, -0.32, zr)
  slab(4, 0.14, yard + 0.5, '#d9d4c8', door[0], -0.36, front + yard / 2 + 0.2, 'concrete')   // the path from the front door to the sidewalk
  // its own vehicles in bays either side of the path, nose to the road (an ambulance at the hospital, fire engines at the
  // fire station, a bus at the school...): parked, so the camera lens rule and the frame check treat them like street cars
  { const kinds = OUT_FRONT[type] ?? [], lim = P.W / 2 + 6; let side = r() < 0.5 ? -1 : 1, used = [0, 0], kerbX = 0
    for (const kind of kinds) { const v = vehicle(kind, kind === 'sedan' || kind === 'suv' || kind === 'hatch' ? pick(r, ['#d8433b', '#2f7de8', '#f4f4f4', '#3a3d42', '#2e9c6a']) : '#f4f4f4'); v.updateMatrixWorld(true); const b = new T.Box3().setFromObject(v), w = b.max.x - b.min.x, len = b.max.z - b.min.z
      if (len > yard + 2) { v.rotation.y = Math.PI / 2; const kx = door[0] + 10 + kerbX + len / 2; v.position.set(kx, -0.15, zr - RD / 2 + w / 2 + 0.6); kerbX += len + 4; v.userData.parked = true; env.add(v); continue }   // too long for a bay (a bus): along the kerb out front
      const k = side < 0 ? 0 : 1, x = door[0] + side * (5 + used[k] + w / 2 + 1); if (Math.abs(x) + w / 2 > lim) { side = -side; continue }
      used[k] += w + 3; slab(w + 2.4, 0.14, yard + 0.5, '#bfc4cc', x, -0.37, front + yard / 2 + 0.2, 'concrete'); v.position.set(x, -0.15, front + yard / 2 + 0.6); v.userData.parked = true; env.add(v); side = -side } }
  // streetlights both sides of the road
  for (let x = -200; x <= 200; x += 36) for (const sz of [-1, 1]) { const zz = zr + sz * (RD / 2 + 1.4); slab(0.4, 13, 0.4, '#3a3d42', x, 6.2, zz).castShadow = true; slab(2.8, 0.3, 0.4, '#3a3d42', x, 12.6, zz - sz * 1.2)
    const lamp = new T.Mesh(new T.BoxGeometry(1.1, 0.4, 0.9), new T.MeshStandardMaterial({ color: '#fff8d8', emissive: '#fff2b0', emissiveIntensity: 0.6 })); lamp.position.set(x, 12.4, zz - sz * 2.4); mk(lamp) }
  // neighbour houses: two each side on this side of the road, a row across the road facing back
  const HS = 2.6, pal = ['#e8d9c0', '#cfd4dc', '#f4f1e8', '#d8c2a2', '#bcd7f2', '#f2e6b8', '#d9695f', '#9fc4e8']
  const neighbour = (x, z, turn) => { const h = home(r, TH, { wall: pick(r, pal) }); h.scale.setScalar(HS); h.position.set(x, -0.3, z); h.rotation.y = turn; mk(h); return h }
  // a school stands in its campus: its grounds beside it (playground, pitch, track and stands, quad), the neighbours past them
  let cs = 0, cyW = 0; if (SCHOOLY.has(type)) { const cy = campusYard(type, r); cy.g.position.set((r() - 0.5) * Math.max(0, P.W - cy.w), -0.35, -P.D / 2 - 10 - cy.d / 2);   /* behind the building, where its fields are */ cy.g.userData.campus = true; env.add(cy.g) }
  for (const side of [-1, 1]) { let x = side * (P.W / 2 + 30 + (side === cs ? cyW + 10 : 0)); for (let k = 0; k < 3; k++) { const w = (14 + r() * 3) * HS; x += side * w / 2; neighbour(x, front - 13 * HS / 2 + r() * 6, 0); x += side * (w / 2 + 12 + r() * 8)
      const tx = x - side * (6 + r() * 3); mk((globalThis.FK_TREES && photoTree('island_tree_01', tx, front - 4 - r() * 20, 16 + r() * 5)) || (r() < 0.5 ? pine(tx, front - 4 - r() * 20, 1.5 + r() * 0.8) : tree(tx, front - 4 - r() * 20, 1.6 + r() * 0.8, pick(r, ['#3f8f3a', '#4fa046', '#57a84a'])))) } }
  const zAcross = zr + RD / 2 + SW + 14 + 13 * HS / 2; for (let x = -230 + r() * 20; x < 230; x += 16 * HS + 12 + r() * 10) neighbour(x, zAcross, Math.PI)
  // trees along the sidewalks and a hedge round this lot
  for (let x = -220; x < 220; x += 26 + r() * 14) for (const sz of [-1, 1]) if (r() < 0.6) { const z = zr + sz * (RD / 2 + SW - 1.4); if (sz < 0 && Math.abs(x - door[0]) < 8) continue; mk((globalThis.FK_TREES && photoTree('island_tree_01', x, z, 15 + r() * 5)) || tree(x, z, 1.4 + r() * 0.6, pick(r, ['#3f8f3a', '#4fa046', '#57a84a']))) }
  for (const sx of [-1, 1]) if (sx !== cs) slab(1.6, 2.4, P.D + yard * 2, '#3f7d38', sx * (P.W / 2 + 8), 1, front - (P.D + yard * 2) / 2 + yard, 'none')
  if (!SCHOOLY.has(type)) for (let k = 0; k < 6; k++) mk(r() < 0.5 ? pine((r() - 0.5) * (P.W + 40), -front - 12 - r() * 30, 1.6 + r()) : tree((r() - 0.5) * (P.W + 40), -front - 12 - r() * 30, 1.8 + r(), '#4fa046'))   // back gardens
  // horizon (fir rows and hills, centred on this building) and the sky dome
  const ring = new T.Group(); ring.position.set(-10, 0, 50); backdrop(ring, r, TH, Math.max(P.W, P.D) / 2 + 200); mk(ring)
  const tmp = new T.Group(); daylight(tmp, TH); if (tmp.userData.photoSky) g.userData.photoSky = true; for (const o of [...tmp.children]) if (o.isMesh) { o.scale.multiplyScalar(0.58); o.position.multiplyScalar(0.58); mk(o) }   /* inside the camera's 600-stud reach */
  return env
}

// ---------- the outside, dressed like a real building (every type, seeded) ----------
const WALL_TEX = { 'high school': ['brick'], cinema: ['concrete'], house: ['planks', 'brick', 'none'], apartment: ['brick'], school: ['brick'], university: ['stone'], office: ['concrete'], tower: ['concrete'], hospital: ['concrete'], 'police station': ['brick'], 'fire station': ['brick'], 'town hall': ['stone'], church: ['stone'], mall: ['concrete'], store: ['brick', 'concrete'], cafe: ['brick', 'planks'], diner: ['none'], gym: ['concrete'], museum: ['stone'], club: ['concrete'], 'party hall': ['planks'], library: ['brick'], gallery: ['concrete'] }
const HOMEY = new Set(['house', 'apartment', 'cafe', 'party hall']), SHOPPY = new Set(['store', 'cafe', 'diner', 'mall', 'gym', 'club', 'party hall'])
const TRIM = '#fffaf0', SHUT = ['#2f5aa8', '#2e9c6a', '#22242c', '#8a3a2c', '#5d381a'], AWN = ['#e8574c', '#2f7de8', '#2e9c6a', '#f2a33a', '#9b6ad8']
/** a flat board with words on it (w x h studs), facing +z */
function plate(text, w, h, bg, fg) { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.fillStyle = fg; let fs = c.height * 0.62; do { x.font = `700 ${fs}px Montserrat, sans-serif`; fs -= 4 } while (x.measureText(text).width > c.width * 0.9 && fs > 8); x.textAlign = 'center'; x.textBaseline = 'middle'
  const lines = String(text).split('\n'); lines.forEach((ln, i) => x.fillText(ln, c.width / 2, c.height * (i + 0.5) / lines.length + 2)); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t })); m.userData.tex = 'none'; return m }
const SCHOOLY = new Set(['school', 'high school', 'university'])
const MASCOTS = ['TIGERS', 'EAGLES', 'BEARS', 'SHARKS', 'WOLVES', 'LIONS', 'HAWKS', 'PANTHERS']
function dressOutside(g, P, r, openings, top, type, f0, f1) {
  const cut = (m) => { m.userData.cut = true; return m }, B = (w, h, d, c, x, y, z, tex) => cut(box(g, w, h, d, c, x, y, z, tex)), out = WT * 2 + 0.05
  // walls: a real material for the building's type
  const wt = pick(r, WALL_TEX[type] ?? ['concrete']); for (let i = f0; i < f1; i++) { const m = g.children[i]; if (m?.isMesh && m.userData.tex === 'none') m.userData.tex = wt }
  // a stone base, corner trim, a cornice under the roof, a band between storeys
  const W = P.W + 2 * out, D = P.D + 2 * out
  for (const [w, d, x, z] of [[W + 0.4, 0.5, 0, D / 2], [W + 0.4, 0.5, 0, -D / 2], [0.5, D + 0.4, W / 2, 0], [0.5, D + 0.4, -W / 2, 0]]) { B(w, 1.4, d, '#9a948a', x, 0.7, z, 'stone'); B(w, 0.8, d, TRIM, x, top - 0.4, z) ; for (let f = 1; f < P.floors.length; f++) B(w, 0.35, d, TRIM, x, f * H, z) }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.9, top, 0.9, TRIM, sx * W / 2, top / 2, sz * D / 2)
  // long walls read as bays, like real buildings: a pilaster about every 16 studs (never across a door or a window)
  const clear = (axis, at, c) => !openings.some((o) => o.axis === axis && Math.abs(Math.abs(o.at) - Math.abs(at)) < 0.1 && Math.abs(o.c - c) < o.w / 2 + 1)
  for (const sz of [-1, 1]) { const n = Math.floor(P.W / 16); for (let i = 1; i < n; i++) { const x = -P.W / 2 + (i * P.W) / n; if (clear('x', sz * P.D / 2, x)) B(0.8, top, 0.6, TRIM, x, top / 2, sz * (D / 2 + 0.2)) } }
  for (const sx of [-1, 1]) { const n = Math.floor(P.D / 16); for (let i = 1; i < n; i++) { const z = -P.D / 2 + (i * P.D) / n; if (clear('z', sx * P.W / 2, z)) B(0.6, top, 0.8, TRIM, sx * (W / 2 + 0.2), top / 2, z) } }
  // windows: frames and sills; shutters and flower boxes on homes and cafes
  const shut = pick(r, SHUT); for (const o of openings) { if (o.kind !== 'window') continue; const sg = Math.sign(o.at) || 1, outer = o.axis === 'x' ? Math.abs(Math.abs(o.at) - P.D / 2) < 0.05 : Math.abs(Math.abs(o.at) - P.W / 2) < 0.05; if (!outer) continue
    const y = o.floor * H, fz = o.at + sg * (out + 0.1), along = (w, h, c, yy, dd = 0.3) => o.axis === 'x' ? B(w, h, dd, TRIM, c, yy, fz) : B(dd, h, w, TRIM, fz, yy, c)
    along(o.w + 0.8, 0.4, o.c, y + o.y1 + 0.2); along(0.4, o.y1 - o.y0, o.c - o.w / 2 - 0.2, y + (o.y0 + o.y1) / 2); along(0.4, o.y1 - o.y0, o.c + o.w / 2 + 0.2, y + (o.y0 + o.y1) / 2)
    if (HOMEY.has(type)) { for (const s of [-1, 1]) { const c = o.c + s * (o.w / 2 + 1.3); o.axis === 'x' ? B(1.8, o.y1 - o.y0, 0.25, shut, c, y + (o.y0 + o.y1) / 2, fz) : B(0.25, o.y1 - o.y0, 1.8, shut, fz, y + (o.y0 + o.y1) / 2, c) }
      const fb = o.axis === 'x' ? B(o.w, 0.7, 1, '#8a5a3a', o.c, y + o.y0 - 0.6, fz + sg * 0.4) : B(1, 0.7, o.w, '#8a5a3a', fz + sg * 0.4, y + o.y0 - 0.6, o.c)
      for (let k = 0; k < 4; k++) { const bl = new T.Mesh(new T.SphereGeometry(0.4, 10, 8), mat(pick(r, ['#ff6b8a', '#ffd23f', '#ff9f43', '#f7f1ff', '#c56cf0']))); const u = o.c - o.w / 2 + (k + 0.5) * (o.w / 4); o.axis === 'x' ? bl.position.set(u, y + o.y0, fz + sg * 0.4) : bl.position.set(fz + sg * 0.4, y + o.y0, u); cut(bl); g.add(bl) } } }
  // the entrance: steps, a canopy and two lamps (a porch with posts on a house, a striped awning on a shop, a red cross on a hospital)
  const fd = openings.find((o) => o.front); if (fd) { const z0 = P.D / 2 + out, cx = fd.c
    B(fd.w + 3, 0.5, 3, '#cfc8bc', cx, 0.25, z0 + 1.5, 'stone')
    if (type === 'house') { B(fd.w + 9, 0.6, 7, '#c9a878', cx, 0.3, z0 + 3.5, 'planks'); for (const s of [-1, 1]) B(0.7, 9, 0.7, TRIM, cx + s * (fd.w / 2 + 4), 4.5, z0 + 6.6); B(fd.w + 10, 0.5, 8, pick(r, ROOF), cx, 9.3, z0 + 3.6, 'shingle') }
    else if (SHOPPY.has(type)) { const aw = new T.Group(), n = 10, ww = Math.min(P.W - 6, fd.w + 24), c = pick(r, AWN); for (let i = 0; i < n; i++) cut(box(aw, ww / n, 0.18, 3.6, i % 2 ? '#ffffff' : c, -ww / 2 + (i + 0.5) * ww / n, 0, 0)); aw.position.set(cx, 9.6, z0 + 1.8); aw.rotation.x = 0.35; g.add(aw) }
    else if (!SCHOOLY.has(type)) B(fd.w + 6, 0.5, 4.5, '#5a6b7d', cx, 9, z0 + 2.2)   // just over the door (8.6), under the sign
    for (const s of [-1, 1]) { const lp = new T.Mesh(new T.BoxGeometry(0.6, 1, 0.6), mat('#fff8d8', { emissive: '#fff2b0', emissiveIntensity: 0.7 })); lp.position.set(cx + s * (fd.w / 2 + 1.2), 7.6, z0 + 0.4); cut(lp); g.add(lp) }
    if (type === 'cinema') {   // a movie theatre: a marquee with NOW SHOWING in bulbs, a tall CINEMA blade sign, lit film posters, a red carpet with brass posts
      const bulb = new T.MeshStandardMaterial({ color: '#fff2b0', emissive: '#ffd84a', emissiveIntensity: 1.3 }), gold = new T.MeshStandardMaterial({ color: '#c9a23a', roughness: 0.35, metalness: 0.7 })
      const mw = Math.min(P.W - 4, fd.w + 22); B(mw, 3.6, 5, '#1c1c22', cx, 10.6, z0 + 2.4); const ns = plate('NOW SHOWING', mw - 2, 2.4, '#fffaf0', '#c8392f'); ns.position.set(cx, 10.6, z0 + 4.95); cut(ns); g.add(ns)
      for (const y of [8.85, 12.35]) for (let i = 0; i <= 30; i++) { const bl = new T.Mesh(new T.SphereGeometry(0.2, 8, 6), bulb); bl.position.set(cx - mw / 2 + i * mw / 30, y, z0 + 4.95); cut(bl); g.add(bl) }
      { const sx = cx + (cx > 0 ? -1 : 1) * Math.min(P.W / 2 - 3, mw / 2 + 4), bh = Math.max(14, top - 2), blade = new T.Group(); box(blade, 1.2, bh, 4.4, '#c8392f', 0, bh / 2, 0); const tx = plate('C\nI\nN\nE\nM\nA', 3.2, bh - 2, '#c8392f', '#fff6c8'); for (const sd of [-1, 1]) { const t2 = tx.clone(); t2.position.set(sd * 0.62, bh / 2, 0); t2.rotation.y = sd * Math.PI / 2; blade.add(t2) }
        for (let i = 0; i <= 18; i++) for (const sz of [-2.25, 2.25]) { const bl = new T.Mesh(new T.SphereGeometry(0.18, 8, 6), bulb); bl.position.set(0, 0.6 + i * (bh - 1.2) / 18, sz); blade.add(bl) } blade.position.set(sx, 11.5, z0 + 2.6); blade.traverse((m) => { m.userData.cut = true }); g.add(blade) }
      const films = [['SPACE\nQUEST', '#1c1a4a', '#ffb02e'], ['OCEAN\nHEART', '#1f6fb8', '#ffffff'], ['ROBO\nCOP 3', '#3a3d42', '#f2c230'], ['DINO\nPARK', '#2e6a3a', '#ffe36a'], ['GHOST\nHOUSE', '#2a1a3a', '#ff7fb0']]
      for (const sd of [-1, 1]) { const px = cx + sd * (fd.w / 2 + 10), f = pick(r, films); B(5, 7.4, 0.4, gold, px, 4.6, z0 + 0.25); const pst = plate(f[0], 4.2, 6.6, f[1], f[2]); pst.material = new T.MeshStandardMaterial({ map: pst.material.map, emissive: '#ffffff', emissiveMap: pst.material.map, emissiveIntensity: 0.45 }); pst.position.set(px, 4.6, z0 + 0.48); cut(pst); g.add(pst) }
      B(fd.w + 12, 0.04, 12, '#b5222c', cx, 0.075, z0 + 6.2, 'fabric'); for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const pz = z0 + 2 + k * 4, post = new T.Mesh(new T.CylinderGeometry(0.15, 0.25, 2.6, 10), gold); post.position.set(cx + sd * (fd.w / 2 + 7), 1.8, pz);   /* wide apart: two people stand on the carpet between the ropes */ cut(post); g.add(post); if (k < 2) { const rope = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 4, 8), mat('#8a1c24', 0.6)); rope.rotation.x = Math.PI / 2; rope.position.set(cx + sd * (fd.w / 2 + 7), 2.6, pz + 2); cut(rope); g.add(rope) } } }
    if (SCHOOLY.has(type)) {   // a school looks like a school: a columned entrance with a pediment, a clock cupola, a flag, a sign on the lawn
      const pw = fd.w + 14, pz = z0 + 4.6, col = '#f4f1e8'; B(pw + 2, 0.6, 9, '#cfc8bc', cx, 0.3, z0 + 4.2, 'stone'); B(pw, 0.5, 7, '#cfc8bc', cx, 0.85, z0 + 3.6, 'stone')
      for (let i = 0; i < 4; i++) { const c0 = new T.Mesh(new T.CylinderGeometry(0.7, 0.8, 8.4, 16), mat(col, 0.6)); c0.position.set(cx - pw / 2 + 1.2 + i * (pw - 2.4) / 3, 5.3, pz + 2.4); c0.castShadow = true; c0.userData.tex = 'stone'; cut(c0); g.add(c0) }
      B(pw + 1, 1.8, 6, col, cx, 10.4, pz, 'stone'); const sh = new T.Shape([new T.Vector2(-pw / 2 - 0.5, 0), new T.Vector2(pw / 2 + 0.5, 0), new T.Vector2(0, 4)]); const pd = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 6, bevelEnabled: false }), mat(col, 0.7)); pd.position.set(cx, 11.3, pz - 3); pd.castShadow = true; pd.userData.tex = 'stone'; cut(pd); g.add(pd)
      const nm = plate(type === 'university' ? 'UNIVERSITY' : type === 'high school' ? 'HIGH SCHOOL' : 'SCHOOL', pw - 2, 1.5, '#f4f1e8', '#22242c'); nm.position.set(cx, 10.4, pz + 3.02); cut(nm); g.add(nm)
      const roofY = top + (P.roof === 'flat' ? 1 : 6), cu = new T.Group(); box(cu, 7, 5, 7, '#b5553a', 0, 2.5, 0, 'brick'); box(cu, 7.6, 0.6, 7.6, '#f4f1e8', 0, 5.3, 0); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; box(cu, 0.4, 3.2, 0.4, '#f4f1e8', Math.cos(a) * 2.6, 7.2, Math.sin(a) * 2.6) } const dm = new T.Mesh(new T.SphereGeometry(3.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(pick(r, ['#2e7a5a', '#3a5a8a', '#c9a23a']), 0.5)); dm.position.y = 8.8; cu.add(dm); box(cu, 0.2, 2.4, 0.2, '#c9a23a', 0, 13, 0)
      for (const [fx, fz, ry] of [[0, 3.52, 0], [0, -3.52, Math.PI], [3.52, 0, Math.PI / 2], [-3.52, 0, -Math.PI / 2]]) { const fc = new T.Mesh(new T.CircleGeometry(1.8, 28), mat('#fffaf0', 0.5)); fc.position.set(fx, 2.6, fz); fc.rotation.y = ry; fc.userData.tex = 'none'; cu.add(fc); for (const [len, ang] of [[1.4, 0.7], [1, 2.9]]) { const hd = new T.Mesh(new T.BoxGeometry(0.18, len, 0.06), mat('#22242c')); hd.geometry.translate(0, len / 2, 0); hd.position.set(fx * 1.01, 2.6, fz * 1.01); hd.rotation.set(0, ry, ang); cu.add(hd) } }
      cu.position.set(cx, roofY, 0); cu.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.cut = true } }); g.add(cu)
      const fp = new T.Group(); box(fp, 0.4, 18, 0.4, '#cfd4dc', 0, 9, 0); const fl = box(fp, 5, 3, 0.1, pick(r, ['#c8392f', '#2f5aa8', '#2e9c6a']), 2.7, 16, 0); fl.userData.tex = 'fabric'; box(fp, 2, 0.6, 2, '#a9adb5', 0, 0.3, 0, 'stone'); fp.position.set(cx + pw / 2 + 14, 0, z0 + 7)   /* beside the steps, behind anyone standing out front: never between them and the camera */; cut(fp); g.add(fp)
      const sgn = new T.Group(); box(sgn, 12, 1.6, 1.4, '#b5553a', 0, 0.8, 0, 'brick'); box(sgn, 11, 4, 0.8, '#22242c', 0, 3.8, 0); const tx = plate(`HOME OF THE\n${pick(r, MASCOTS)}`, 10.4, 3.4, '#fffaf0', pick(r, ['#c8392f', '#2f5aa8', '#2e7a3a'])); tx.position.set(0, 3.8, 0.42); sgn.add(tx); sgn.position.set(cx - pw / 2 - 14, 0, z0 + 7); sgn.traverse((o) => { if (o.isMesh) o.userData.cut = true }); g.add(sgn) }
    if (type === 'fire station') {   // big red bay doors with windows, a hose-drying tower
      for (let x = -P.W / 2 + 8; x < P.W / 2 - 6; x += 13) { if (Math.abs(x - cx) < fd.w / 2 + 7.5) continue; B(11.6, 10.6, 0.5, '#c8392f', x, 5.3, z0 + 0.2); B(10, 9.4, 0.55, '#f4f4f4', x, 4.7, z0 + 0.25); for (let y = 1.6; y < 9; y += 1.6) B(10, 0.12, 0.6, '#cfd4dc', x, y, z0 + 0.28); for (let k = 0; k < 4; k++) B(1.8, 1, 0.62, '#3a5a7a', x - 3.6 + k * 2.4, 6.6, z0 + 0.3) }
      const tw = new T.Group(), th = top + 14; box(tw, 7, th, 7, P.facade, 0, th / 2, 0, 'brick'); for (let y = 6; y < th - 2; y += 6) box(tw, 2, 3, 0.2, '#3a5a7a', 0, y, 3.55); box(tw, 8, 1, 8, '#e8e4dc', 0, th + 0.5, 0); tw.position.set(P.W / 2 - 4, 0, -P.D / 2 + 4); tw.traverse((o) => { if (o.isMesh) o.userData.cut = true }); g.add(tw)
      const fs = plate('STATION ' + (1 + Math.floor(r() * 30)), 8, 1.6, '#22242c', '#f2c230'); fs.position.set(cx, 8.3, z0 + 0.4); cut(fs); g.add(fs) }
    if (type === 'police station') { B(P.W + 0.8, 1.4, 0.4, '#1c2a5a', 0, top - 2.2, z0 + 0.05); for (const sd of [-1, 1]) { const bl = new T.Mesh(new T.SphereGeometry(0.6, 12, 8), new T.MeshStandardMaterial({ color: '#4a8aff', emissive: '#2f6aff', emissiveIntensity: 1.6 })); bl.position.set(cx + sd * (fd.w / 2 + 2.6), 9.6, z0 + 0.6); cut(bl); g.add(bl) } }
    if (type === 'hospital') { const ex = Math.min(P.W / 2 - 9, cx + fd.w / 2 + 22); B(14, 0.6, 11, '#cfd4dc', ex, 9.4, z0 + 5.5); for (const [sx, sz] of [[-6, 10.5], [6, 10.5]]) B(0.6, 9.4, 0.6, '#9aa3ad', ex + sx, 4.7, z0 + sz); const em = plate('EMERGENCY', 12, 1.6, '#c8392f', '#ffffff'); em.position.set(ex, 10.6, z0 + 11.05); cut(em); g.add(em)
      if (P.roof === 'flat') { const hp = new T.Mesh(new T.CylinderGeometry(Math.min(P.W, P.D) * 0.2, Math.min(P.W, P.D) * 0.2, 0.3, 40), mat('#3a3d42')); hp.position.set(-P.W * 0.2, top + 1.3, 0); hp.userData.tex = 'concrete'; cut(hp); g.add(hp); const hl = plate('H', 6, 6, '#3a3d42', '#ffffff'); hl.rotation.x = -Math.PI / 2; hl.position.set(-P.W * 0.2, top + 1.47, 0); cut(hl); g.add(hl) } }
    if (type === 'hospital') { B(5, 5, 0.3, '#ffffff', cx + fd.w / 2 + 9, top - 4, z0 + 0.1); B(3.4, 1, 0.35, '#e8382c', cx + fd.w / 2 + 9, top - 4, z0 + 0.2); B(1, 3.4, 0.35, '#e8382c', cx + fd.w / 2 + 9, top - 4, z0 + 0.2) } }
  // roofs: shingles with a fascia board and a chimney on a pitched roof; a parapet and rooftop units on a flat one
  if (P.roof === 'gable') { g.traverse((m) => { if (m.isMesh && m.userData.cut && m.rotation.x !== 0 && Math.abs(m.position.y - (top + 4.5)) < 0.6) m.userData.tex = 'shingle' }); for (const s of [-1, 1]) B(P.W + 4.4, 0.6, 0.4, TRIM, 0, top + 0.1, s * (P.D / 2 + 2)); if (HOMEY.has(type)) B(3, 9, 3, '#a8503a', P.W * 0.28, top + 5, -P.D * 0.15, 'brick') }
  else if (P.roof === 'flat') { for (const [w, d, x, z] of [[P.W + 1.6, 0.6, 0, -P.D / 2 - 0.5], [0.6, P.D + 1.6, P.W / 2 + 0.5, 0], [0.6, P.D + 1.6, -P.W / 2 - 0.5, 0]]) B(w, 1.6, d, P.facade, x, top + 1.3, z, wt)
    for (let k = 0; k < 2 + Math.floor(r() * 3); k++) { const x = (r() - 0.5) * (P.W - 10), z = (r() - 0.5) * (P.D - 10); B(4, 2.4, 3, '#b8bec6', x, top + 2.2, z, 'concrete'); B(3.2, 0.2, 2.2, '#5a5d63', x, top + 3.5, z) } }
}

/** The outside volumes of a building's shape (shapeOf): a garage or a lower side wing, a taller block on part of a big
 * building, a terrace on a flat roof. Outside shells only (the rooms stay as planned), dressed like the main body. */
function addVolumes(g, P, r, top, type) {
  const SH = P.shape ?? {}, cut = (m) => { m.userData.cut = true; return m }, B = (w, h, d, c, x, y, z, tex) => cut(box(g, w, h, d, c, x, y, z, tex)), out = WT * 2 + 0.05
  const wt = (WALL_TEX[type] ?? ['concrete'])[0], glass = new T.MeshStandardMaterial({ color: '#2c4a66', roughness: 0.1, metalness: 0.3, emissive: '#16263a', emissiveIntensity: 0.3 })
  if (SH.annex) { const A = SH.annex, d = Math.round(P.D * A.dk), x = A.side * (P.W / 2 + out + A.w / 2), z = P.D / 2 - d / 2
    B(A.w, A.h, d, P.facade, x, A.h / 2, z, wt); B(A.w + 0.6, 0.8, d + 0.6, '#fffaf0', x, A.h + 0.4, z); if (A.kind !== 'garage') B(A.w - 0.6, 0.3, d - 0.6, '#6f747c', x, A.h + 0.95, z, 'concrete'); B(A.w + 0.4, 1.4, d + 0.4, '#9a948a', x, 0.7, z, 'stone')
    if (A.kind === 'garage') { B(A.w - 5, 7.5, 0.3, '#f4f1e8', x, 3.75, P.D / 2 + 0.2); for (let k = 1; k < 5; k++) B(A.w - 5, 0.15, 0.35, '#cfc8bc', x, k * 1.5, P.D / 2 + 0.25); B(A.w - 4, 0.15, 5, '#cfc8bc', x, 0.05, P.D / 2 + 2.6, 'concrete')
      const rc = pick(r, ROOF), m = B(A.w + 2, 0.7, d + 2, rc, x, A.h + 1.2, z, 'shingle') }
    else { for (let k = 0; k < Math.floor(A.w / 7); k++) { const wx = x - A.w / 2 + 3.5 + k * 7; cut(box(g, 4, 4.5, 0.2, glass, wx, A.h * 0.55, P.D / 2 + 0.15)); B(4.6, 0.35, 0.4, '#fffaf0', wx, A.h * 0.55 + 2.4, P.D / 2 + 0.2) } } }
  if (SH.tower) { const Tw = SH.tower, w = Math.round(P.W * Tw.wk), d = Math.round(P.D * Tw.dk), h = Tw.floors * H, x = Tw.side * (P.W / 2 - w / 2 - 1), z = -P.D / 2 + d / 2 + 1, y0 = top + (P.roof === 'flat' ? 1 : 0)
    B(w, h, d, P.facade, x, y0 + h / 2, z, wt); B(w + 0.8, 0.8, d + 0.8, '#fffaf0', x, y0 + h + 0.4, z); B(w - 0.6, 0.3, d - 0.6, '#6f747c', x, y0 + h + 0.95, z, 'concrete')   // a gravel top, never a bare pale slab in the sun
    for (let f = 0; f < Tw.floors; f++) for (const side of [1, -1]) { const zz = z + side * (d / 2 + 0.12); cut(box(g, w - 3, 3.6, 0.2, glass, x, y0 + f * H + 6, zz)); B(w - 2.4, 0.35, 0.4, '#fffaf0', x, y0 + f * H + 8.1, zz) }
    for (let k = 0; k < 2; k++) B(3.5, 2.2, 3, '#b8bec6', x - w / 4 + k * w / 2, y0 + h + 1.9, z, 'concrete') }
  if (P.terrace) { const tz = P.D / 2 - 7; B(P.W - 4, 0.25, 12, '#c9a878', 0, top + 1.15, tz, 'planks'); for (let x = -P.W / 2 + 3; x < P.W / 2 - 3; x += 2) B(0.25, 2.2, 0.25, '#fffaf0', x, top + 2.2, P.D / 2 - 0.6); B(P.W - 6, 0.25, 0.3, '#fffaf0', 0, top + 3.2, P.D / 2 - 0.6)
    for (let k = 0; k < 4; k++) { const px = -P.W / 2 + 6 + k * (P.W - 12) / 3; B(2.2, 1.4, 2.2, '#a0704c', px, top + 1.9, tz - 3, 'planks'); const bl = new T.Mesh(new T.SphereGeometry(1.3, 12, 10), new T.MeshStandardMaterial({ color: '#4fa046', roughness: 0.9 })); bl.position.set(px, top + 3.3, tz - 3); cut(bl); g.add(bl) }
    const um = new T.Mesh(new T.ConeGeometry(3.2, 1.4, 8, 1, true), new T.MeshStandardMaterial({ color: pick(r, ['#e8574c', '#2f7de8', '#f2a33a']), side: T.DoubleSide, roughness: 0.8 })); um.position.set(P.W / 4, top + 5.4, tz); cut(um); g.add(um); B(0.2, 4.2, 0.2, '#9aa3ad', P.W / 4, top + 3.2, tz) }
}
