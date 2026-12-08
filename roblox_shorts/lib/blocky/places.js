// More kinds of places, so no two videos share a world. See api.md "Places".
//   world({ kind: 'city' | 'downtown' | 'oldtown' | 'market' | 'suburb' | 'meadow' | 'plaza' | 'forest' | 'hills' | 'beach' | 'sports', theme, seed })  ->  { root, fog, mood(name, at), kind }
//   indoor({ kind: 'living' | 'classroom' | 'diner' | 'library' | 'bedroom', at: [x, y, z], seed })  ->  a room (T.Group)
// Units are studs, people stand at y = 0 and face +z. Themes are the same five as the city's.
import { KIT_ROOM } from './kits.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { T } from './core.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { M } from './materials.js'
import { sky, tree, house, city, CITY_THEMES } from './world.js'
import { model, modelInfo, STUDS_PER_M } from './models.js'
import { planTown, streetRects, overlaps, ROAD, PAVE, HALF } from './town.js'
import { forest, hills, beach, sports, park, space, campus, clockTower, gazebo, statue, waterTower, PARK_IDS } from './worlds2.js'
let OPTS = {} // world()'s houses / cars: Polyfork models the story picked

const mat = (color, rough = 0.85) => new T.MeshStandardMaterial({ color, roughness: rough })
function box(parent, w, h, d, color, x, y, z, kind) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof color === 'string' ? mat(color) : color); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (kind) m.userData.tex = kind; parent.add(m); return m }
// ---------------------------------------------------------------- surface texture
// Flat colour reads as a toy. Every surface gets the kit's grain: a soft two-tone noise by default, or a pattern
// (grass, asphalt, brick, siding, shingle, planks, tiles, fabric) named in mesh.userData.tex. One repeat = SCALE studs.
const NATURAL = new Set(['grass', 'leafygrass', 'sand', 'ground', 'mud', 'snow', 'glacier', 'rock', 'slate', 'noise'])   // matte; everything else gets the game's faint plastic sheen
const SCALE = { noise: 6, grass: 7, asphalt: 6, fabric: 4, brick: 5, siding: 5, shingle: 5, planks: 5, tiles: 5, cobble: 5, stone: 6, snow: 7, concrete: 5, wood: 5, sand: 6, rock: 9, slate: 8, ground: 6, mud: 6, leafygrass: 7, glacier: 9 }   // studs per texture repeat, near Roblox's 4 (bricks, planks and tiles at their real size)
const AMT = { noise: 0.11, grass: 0.12, asphalt: 0.2, fabric: 0.24 }
// Photo textures (textures/*.jpg, public domain, see textures/LICENSE.txt): loaded once by loadSurfaces(), which
// loadFonts() calls. Each is grey, so the part's own colour shows through, like a painted game material.
const PHOTO = {}, PHOTO_KINDS = ['grass', 'brick', 'cobble', 'stone', 'planks', 'shingle', 'asphalt', 'snow', 'tiles', 'concrete', 'wood', 'fabric', 'sand', 'rock', 'slate', 'ground', 'mud', 'leafygrass', 'glacier']   // the last six: Roblox's terrain materials, for hills, mountains and banks
let surfacesReady = null
export function loadSurfaces(base = '/textures/') {
  const img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src })
  return (surfacesReady ??= Promise.all([loadNature(base), ...PHOTO_KINDS.map(async (kind) => {
    try {
      const [a, n] = await Promise.all([img(base + kind + '.jpg'), img(base + kind + '_n.jpg')]), c = document.createElement('canvas'); c.width = c.height = 512
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a, 0, 0, 512, 512); const im = g.getImageData(0, 0, 512, 512), d = im.data; let sum = 0
      for (let i = 0; i < d.length; i += 4) sum += d[i]
      const mean = sum / (d.length / 4), k = ({ tiles: 0.42, cobble: 0.5, asphalt: 0.7 })[kind] ?? 0.95 // these are the game's own materials: keep their contrast, bring every texture to the same brightness; ground under a gliding low camera is softened (dark paving joints sliding half a tile a frame strobe like flicker)
      for (let i = 0; i < d.length; i += 4) { const v = Math.max(40, Math.min(255, 204 + (d[i] - mean) * k * (204 / Math.max(60, mean)))); d[i] = d[i + 1] = d[i + 2] = v }
      g.putImageData(im, 0, 0)
      const map = new T.CanvasTexture(c); map.wrapS = map.wrapT = T.RepeatWrapping; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8
      const nor = new T.Texture(n); nor.wrapS = nor.wrapT = T.RepeatWrapping; nor.anisotropy = 8; nor.needsUpdate = true
      PHOTO[kind] = { map, nor }; globalThis.FK_SURF = PHOTO // world.js bakes these into building fronts
    } catch { /* the built-in pattern is used instead */ }
  })]))
}
// ---------------------------------------------------------------- real sky and photo trees
// The viral shorts are filmed in detailed game maps: a real cloudy sky and real trees. A hand-made gradient and green
// balls read as a kid's cartoon. textures/sky/day.hdr is a photo sky (Poly Haven, CC0): it is the daytime background
// and its light fills the shadows. textures/trees/*.png are Poly Haven trees (CC0) baked into cut-outs from 3 angles.
async function loadNature(base) {
  try { const meta = await (await fetch(base + 'trees/trees.json')).json(), L = new T.TextureLoader(), out = {}
    await Promise.all(Object.entries(meta).map(async ([k, m]) => { out[k] = { ...m, maps: await Promise.all([...Array(m.views)].map((_, i) => L.loadAsync(`${base}trees/${k}-${i}.png`).then((t) => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }))) } }))
    if (globalThis.FK_TREE_STYLE !== 'lowpoly') globalThis.FK_TREES = out }   /* real-looking photo trees by default (the shorts' detailed maps); FK_TREE_STYLE = 'lowpoly' for the chunky ones */ catch { /* the drawn trees are used instead */ }   /* trees: the game's chunky low-poly ones by default (the reference channel); FK_TREE_STYLE = 'photo' for the photo cut-outs */
  { const K = {}, L = new GLTFLoader(), dir = base.replace(/textures\/$/, '') + 'vehicles/kenney/'   // Kenney's Car Kit (CC0): the bigger vehicles
    await Promise.all(Object.values(KENNEY).map(async ({ file }) => { try { K[file] = prepKenney((await L.loadAsync(dir + file + '.glb')).scene) } catch { /* the box-built one is used instead */ } }))
    globalThis.FK_KENNEY = K }
  try { globalThis.FK_CAR = prepCar((await new GLTFLoader().loadAsync(base.replace(/textures\/$/, '') + 'vehicles/car.glb')).scene) } catch { /* the box-built cars are used instead */ }
  try { const t = await new HDRLoader().loadAsync(base + 'sky/day.hdr'); t.mapping = T.EquirectangularReflectionMapping; globalThis.FK_SKY = t; globalThis.FK_PHOTO_BACKGROUND ??= true   /* the photo lights the scene; the game's clean gradient sky with streak clouds is what you see (the photo showed grey storm clouds one way and flat blue straight up) */ } catch { /* the gradient sky is used instead */ }   /* a real cloudy sky is the background by day (FK_PHOTO_BACKGROUND = false: the plain gradient) */
}
/**
 * A photo tree: kind 'fir_a' | 'fir_b' | 'fir_c' (tall firs) | 'island_tree_01' (a leafy tree), `height` studs tall,
 * standing at x, z. Three crossed cut-outs, so it looks full from any side. tint dims it for night or dusk.
 */
export function photoTree(kind, x, z, height = 18, tint = '#ffffff', turn = 0) {
  const P = globalThis.FK_TREES?.[kind]; if (!P) return null
  const g = new T.Group(), k = height / P.size[1], w = P.half * 2 * k, cy = (P.center[1] - P.base) * k
  P.maps.forEach((map, i) => {
    const m = new T.MeshBasicMaterial({ map, color: tint, alphaTest: 0.45, side: T.DoubleSide, fog: true })
    const q = new T.Mesh(new T.PlaneGeometry(w, w), m); q.position.y = cy; q.rotation.y = turn + (i * Math.PI) / P.maps.length; q.castShadow = true
    q.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map, alphaTest: 0.45 }); q.userData.tex = 'none'; g.add(q)
  })
  g.position.set(x, 0, z); g.userData.photoTree = kind; return g
}
globalThis.FK_PHOTO_TREE = photoTree
const FIRS = ['fir_a', 'fir_b', 'fir_c']
const rp = (t, rx, ry) => { const c = t.clone(); c.repeat.set(Math.max(0.05, rx), Math.max(0.05, ry)); c.needsUpdate = true; return c }
const mapOf = (kind, rx, ry) => PHOTO[kind] ? rp(PHOTO[kind].map, rx, ry) : M([200, 200, 200], { tex: kind === 'snow' ? 'noise' : kind, amt: AMT[kind] ?? null, rep: [Math.max(0.05, rx), Math.max(0.05, ry)] }).map
/**
 * Give every plain-coloured surface under root its texture. Call it once after building props or a set from boxes:
 * texturize(group). To choose a pattern for one mesh, set mesh.userData.tex = 'brick' (etc.) before calling.
 */
/** Real materials for a fetched model made of painted colours: each triangle is sorted by its colour and slope into glass
 * (glossy, reflective), roof (shingles on slopes), brick, wood, metal (a sheen) or plaster/concrete, then each kind becomes its
 * own mesh with its texture and bump (texturize). The painted colours stay; the surfaces become materials. */
export function dressModel(root) {
  root.updateMatrixWorld(true); const todo = []
  root.traverse((o) => { if (o.isMesh && o.geometry.attributes.color && !o.userData.dressed && !o.material?.transparent) todo.push(o) })
  const srgb = (v) => Math.pow(Math.max(0, v), 1 / 2.2)
  for (const o of todo) { const g0 = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, pos = g0.attributes.position, col = g0.attributes.color; if (!g0.attributes.normal) g0.computeVertexNormals(); const nor = g0.attributes.normal
    const nm = new T.Matrix3().getNormalMatrix(o.matrixWorld), n3 = new T.Vector3(), tris = {}
    for (let t = 0; t < pos.count / 3; t++) { let r = 0, gg = 0, b = 0; for (let k = 0; k < 3; k++) { const i = t * 3 + k; r += srgb(col.getX(i)); gg += srgb(col.getY(i)); b += srgb(col.getZ(i)) } r /= 3; gg /= 3; b /= 3
      n3.set(nor.getX(t * 3), nor.getY(t * 3), nor.getZ(t * 3)).applyMatrix3(nm).normalize(); const lum = 0.3 * r + 0.59 * gg + 0.11 * b, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx - mn
      const kind = (b > r + 0.07 && b >= gg - 0.05 && (lum < 0.5 || (b > 0.6 && r < 0.78))) ? 'glass' : (n3.y > 0.3 && n3.y < 0.97) ? 'shingle' : (r - gg > 0.12 && gg - b < 0.12 && lum < 0.62) ? 'brick' : (r > gg && gg > b && gg - b > 0.06 && lum < 0.6) ? 'wood' : (sat < 0.08 && lum < 0.3) ? 'metal' : 'concrete'
      ;(tris[kind] ??= []).push(t) }
    const parent = o.parent, kinds = Object.keys(tris); if (kinds.length < 2 && kinds[0] === 'concrete') { o.userData.dressed = true; continue }
    for (const kind of kinds) { const ts = tris[kind], P = new Float32Array(ts.length * 9), N = new Float32Array(ts.length * 9), C = new Float32Array(ts.length * 9)
      ts.forEach((t, j) => { for (let k = 0; k < 9; k++) { P[j * 9 + k] = pos.array[t * 9 + k]; N[j * 9 + k] = nor.array[t * 9 + k]; C[j * 9 + k] = col.array[t * 9 + k] } })
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3))
      const m = o.material.clone(); if (kind === 'glass') { m.roughness = 0.06; m.metalness = 0.35; m.envMapIntensity = 1.2; m.emissive = new T.Color('#16263a'); m.emissiveIntensity = 0.35 } else if (kind === 'metal') { m.roughness = 0.32; m.metalness = 0.6 } else m.roughness = kind === 'wood' ? 0.7 : 0.78
      const mesh = new T.Mesh(g, m); mesh.position.copy(o.position); mesh.quaternion.copy(o.quaternion); mesh.scale.copy(o.scale); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.dressed = true; mesh.userData.tex = kind === 'glass' || kind === 'metal' ? 'none' : kind === 'concrete' ? 'concrete' : kind; parent.add(mesh) }
    parent.remove(o) }
  return root
}
/** Give a fetched model (no texture coordinates of its own) a surface: texture coordinates projected from the nearest
 * side, in studs, and a surface kind for texturize() (grain and relief on its painted colours, never a different colour). */
export function surfaceModel(root, kind = 'concrete') {
  root.updateMatrixWorld(true)
  root.traverse((o) => { if (!o.isMesh || o.userData.uvStuds || o.material?.transparent) return; const g = o.geometry, pos = g.attributes.position; if (!pos) return
    if (!g.attributes.normal) g.computeVertexNormals(); const nor = g.attributes.normal, k = new T.Vector3().setFromMatrixScale(o.matrixWorld), uv = new Float32Array(pos.count * 2)
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) * k.x, y = pos.getY(i) * k.y, z = pos.getZ(i) * k.z, ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i))
      if (ay >= ax && ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z } else if (ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y } else { uv[i * 2] = x; uv[i * 2 + 1] = y } }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2)); o.userData.uvStuds = true; if (!o.userData.dressed) o.userData.tex = kind })   /* a dressed surface keeps its own kind (brick, wood, shingle, glass...) */
  return texturize(root)
}
export function texturize(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.userData.tx || o.userData.tex === 'none') return
    o.userData.tx = true
    const g = o.geometry, p = g.parameters ?? {}, kind = o.userData.tex ?? (g.type === 'PlaneGeometry' && p.width > 200 ? 'grass' : 'noise'), sc = SCALE[kind] ?? 9
    const fix = (m, rx, ry) => { if (!m?.isMeshStandardMaterial || m.map || m.transparent || m.emissive.getHex() !== 0) return m; const c = m.clone(); if (!NATURAL.has(kind)) c.roughness = Math.min(c.roughness, 0.62); c.map = mapOf(kind, rx / sc, ry / sc); if (PHOTO[kind]) { c.normalMap = rp(PHOTO[kind].nor, rx / sc, ry / sc); c.normalScale.set(0.8, 0.8) } c.color.multiplyScalar(kind === 'noise' ? 1.08 : 1.2); return c }
    if (g.type === 'BoxGeometry') {
      const { width: w, height: h, depth: d } = p; if (Math.max(w, h, d) < 1.3 && !o.userData.tex) return
      const src = Array.isArray(o.material) ? o.material : Array(6).fill(o.material), dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
      o.material = src.map((m, i) => fix(m, dims[i][0], dims[i][1]))
    } else if (g.type === 'PlaneGeometry') o.material = fix(o.material, p.width, p.height)
    else if (g.type === 'ExtrudeGeometry' || o.userData.uvStuds) o.material = fix(o.material, 1, 1) // its UVs are already in studs
    else { if (!g.boundingSphere) g.computeBoundingSphere(); const r = g.boundingSphere.radius; if (r < 0.7 && !o.userData.tex) return; const f = (m) => fix(m, Math.max(sc, 5 * r), Math.max(sc, 2.6 * r)); o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material) }
  })
  return root
}
const rng = (seed) => { let s = 1 + ((seed * 7919) % 2147483646); return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
const pick = (r, a) => a[Math.floor(r() * a.length)]
function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
function words(text, w, h, bg, fg, size = 120) { // a flat sign; the text shrinks until it fits
  const lines = String(text).split('\n'), t = tex(1024, Math.round((1024 * h) / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); const fits = () => { g.font = `700 ${size}px Montserrat, sans-serif`; return lines.every((l) => g.measureText(l).width <= W * 0.9) && lines.length * size * 1.2 <= H * 0.92 }; while (!fits() && size > 12) size -= 4; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.2)) })
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t }))
}
const CAR_COLORS = ['#d8433b', '#2f7de8', '#f4f1e8', '#2e9c6a', '#f2c230', '#22242c', '#8d93a3', '#7d5bd6', '#e39a2b', '#19b6a6']
/** How much bigger than modelled every vehicle is (people fit inside at this size). */
export const VEHICLE_SCALE = 1.7
export const VEHICLES = ['sedan', 'hatch', 'pickup', 'van', 'bus', 'taxi', 'police', 'icecream', 'truck', 'suv']   // also by name: ambulance, firetruck, garbage, tractor
// ---- the modelled car (vehicles/car.glb, Sketchbook, MIT): a hollow cabin with seats and a steering wheel, four doors
// on their own hinges, four wheels. One grey shaded texture, so each part takes any colour: at load its triangles are
// sorted into paint / interior (body, doors) and tyre / hub (wheels).
const CAR_K = 4.6   // studs per model unit: about as tall as a grown-up, 11.5 studs long
function split(mesh, isSecond) {   // two material groups by a test on each triangle (centroid c, normal n)
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(), P = g.attributes.position, N = g.attributes.normal, a = [], b = [], c = new T.Vector3(), n = new T.Vector3()
  for (let i = 0; i < P.count; i += 3) { c.set((P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3); n.set(N.getX(i), N.getY(i), N.getZ(i)); (isSecond(c, n) ? b : a).push(i, i + 1, i + 2) }
  g.setIndex([...a, ...b]); g.clearGroups(); g.addGroup(0, a.length, 0); g.addGroup(a.length, b.length, 1); mesh.geometry = g
}
function prepCar(scene) {
  const kill = []; scene.traverse((o) => { if (o.userData?.data === 'collision' || o.name === 'Empty') kill.push(o) }); for (const o of kill) o.parent.remove(o)
  scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.userData.tex = 'none'
    if (o.userData?.data === 'wheel') split(o, (c) => Math.hypot(c.y, c.z) < 0.165)                                  // the hub inside the tyre
    else if (/^door_/.test(o.name)) { const sx = Math.sign(o.position.x); split(o, (c, n) => n.x * sx < -0.3 && c.y < 0.22) }      // a door's inner face, below the window (the window frame stays paint)
    else if (o.name === 'body') split(o, (c, n) => Math.abs(c.x) < 0.57 && c.y > -0.16 && c.y < 0.36 && c.z > -0.95 && c.z < 0.62)   // seats, floor, dashboard: below the window line (pillars, frames and roof stay paint)
    else if (o.name === 'Steering_wheel') o.userData.dark = true })
  return scene
}
function modelCar(kind, color) {
  const c = kind === 'taxi' ? '#f2c230' : kind === 'police' ? '#f4f4f4' : color, src = globalThis.FK_CAR, car = src.clone(true), P = {}
  const maps = {}; src.traverse((o) => { if (o.isMesh) maps[o.userData?.data === 'wheel' ? 'wheel' : 'car'] ??= [].concat(o.material)[0].map })
  const base = (col, rough = 0.5, which = 'car') => new T.MeshPhysicalMaterial({ map: maps[which] ?? null, color: col, roughness: rough, metalness: 0 })
  const paint = base(c, 0.3); paint.clearcoat = 1; paint.clearcoatRoughness = 0.15; const inside = base('#9aa0ac', 0.8), tyre = base('#3a3d46', 0.85, 'wheel'), hub = base('#e8eaee', 0.35, 'wheel'), dark = base('#3a3d46', 0.6)
  car.traverse((o) => { P[o.name] = o; if (!o.isMesh) return; o.material = o.userData?.data === 'wheel' ? [tyre, hub] : o.userData.dark ? dark : [paint, inside] })
  const out = new T.Group(), g = new T.Group(); g.add(car); g.scale.setScalar(CAR_K); out.add(g)
  const bb = new T.Box3().setFromObject(g); g.position.y = -bb.min.y   // wheels on y 0
  const wheels = []; for (const nm of ['wheel_fl', 'wheel_fr', 'Cylinder001', 'wheel']) { const w = P[nm]; if (!w) continue; const pv = new T.Group(); pv.position.copy(w.position); pv.rotation.order = 'YXZ'; pv.userData = { wheel: true, rr: 0.23, front: w.position.z > 0 }; w.parent.add(pv); w.position.set(0, 0, 0); pv.add(w); wheels.push(pv) }
  if (kind === 'taxi') { const sg = new T.Mesh(new T.BoxGeometry(0.34, 0.1, 0.14), new T.MeshStandardMaterial({ color: '#22242c' })); sg.position.set(0, 0.95, -0.1); sg.userData.tex = 'none'; P.body.add(sg) }
  if (kind === 'police') for (const [x, col] of [[-0.12, '#d8322c'], [0.12, '#2f7de8']]) { const lb = new T.Mesh(new T.BoxGeometry(0.2, 0.08, 0.14), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5 })); lb.position.set(x, 0.94, -0.1); lb.userData.tex = 'none'; P.body.add(lb) }
  const seat = P.seat_1?.position ?? new T.Vector3(0.25, 0.06, 0.09), door = P.door_1
  out.userData = { vehicle: kind, kind, body: P.body, wheels, scale: CAR_K, wheelbase: 1.65, halfW: 0.61 * CAR_K, side: 1,   // the driver sits on the car's left (+x) and gets in from that side
    seatAt: [Math.min(seat.x * CAR_K, 0.61 * CAR_K - 2.2), (seat.z - 0.06) * CAR_K],   /* a little inward: a block person's arm stays inside the door */ seatY: 0.02 * CAR_K - bb.min.y,
    door: (k) => { const e = k <= 0 ? 0 : k >= 1 ? 1 : 1 - (1 - k) ** 3; if (door) door.rotation.y = -1.05 * e * (1 + 0.06 * Math.sin(Math.PI * Math.min(1, k * 1.4))) } }
  return out
}
// ---- Kenney's Car Kit (CC0, vehicles/kenney): van, pickup, delivery truck, SUV, ambulance, fire truck, garbage truck,
// tractor. One shared colour-palette texture; the body's main colour is found at load and becomes its own material, so
// a van or a pickup takes any paint. Closed cabins (dark glass): a rider is hidden once inside.
const KENNEY = { van: { file: 'van', len: 13.5 }, pickup: { file: 'truck', len: 13.5 }, truck: { file: 'delivery', len: 16.5 }, suv: { file: 'suv', len: 12.5 },   // they keep the kit's own colours (its palette texture doesn't split cleanly into paint and trim)
  ambulance: { file: 'ambulance', len: 15 }, firetruck: { file: 'firetruck', len: 19 }, garbage: { file: 'garbage-truck', len: 18 }, tractor: { file: 'tractor', len: 10 } }
function prepKenney(scene) {
  scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.userData.tex = 'none'
    if (o.name !== 'body') return
    // sort the body's triangles by the palette colour they use; the most used strong colour is the paint
    const img = o.material.map?.image; if (!img) return
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), UV = g.attributes.uv, P = g.attributes.position, key = [], area = {}, flip = o.material.map.flipY
    for (let i = 0; i < UV.count; i += 3) { const u = (UV.getX(i) + UV.getX(i + 1) + UV.getX(i + 2)) / 3, v0 = (UV.getY(i) + UV.getY(i + 1) + UV.getY(i + 2)) / 3, v = flip ? 1 - v0 : v0
      const xx = Math.min(cv.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * cv.width))), yy = Math.min(cv.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * cv.height))), q = (yy * cv.width + xx) * 4, k = `${px[q] >> 3},${px[q + 1] >> 3},${px[q + 2] >> 3}`
      const a = new T.Vector3().fromBufferAttribute(P, i), b = new T.Vector3().fromBufferAttribute(P, i + 1), c = new T.Vector3().fromBufferAttribute(P, i + 2), ar = b.sub(a).cross(c.sub(a)).length()
      const mx = Math.max(px[q], px[q + 1], px[q + 2]), mn = Math.min(px[q], px[q + 1], px[q + 2]); key.push(k); area[k] = (area[k] ?? 0) + ar * (mx - mn > 50 ? 1 : 0.02) }   // strong colours count; greys, glass and black barely
    const main = Object.entries(area).sort((p, q) => q[1] - p[1])[0]?.[0], A = [], B = []
    for (let i = 0; i < key.length; i++) (key[i] === main ? B : A).push(i * 3, i * 3 + 1, i * 3 + 2)
    g.setIndex([...A, ...B]); g.clearGroups(); g.addGroup(0, A.length, 0); g.addGroup(A.length, B.length, 1); o.geometry = g; o.userData.split = true })
  return scene
}
function kenneyCar(kind, color) {
  const spec = KENNEY[kind], car = globalThis.FK_KENNEY[spec.file].clone(true), P = {}, paint = new T.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 })
  car.traverse((o) => { P[o.name] = o; if (o.isMesh && o.userData.split) o.material = spec.paint ? [o.material, paint] : [o.material, o.material] })
  const front = P['wheel-front-left'] ?? P['wheel-front-right'], g = new T.Group(); g.add(car); if (front && front.position.z < 0) car.rotation.y = Math.PI   // front toward +z
  const b0 = new T.Box3().setFromObject(g), k = spec.len / (b0.max.z - b0.min.z); g.scale.setScalar(k)
  const out = new T.Group(); out.add(g); const bb = new T.Box3().setFromObject(g); g.position.y = -bb.min.y
  const wheels = []; for (const [nm, w] of Object.entries(P)) { if (!/^wheel/.test(nm) || !w.isObject3D) continue; const wb = new T.Box3().setFromObject(w), pv = new T.Group(); pv.position.copy(w.position); pv.rotation.order = 'YXZ'; pv.userData = { wheel: true, rr: (wb.max.y - wb.min.y) / 2 / k, front: /front/.test(nm) }; w.parent.add(pv); w.position.set(0, 0, 0); pv.add(w); wheels.push(pv) }
  const zs = wheels.map((w) => w.position.z)
  out.userData = { vehicle: kind, kind, body: P.body, wheels, scale: k, wheelbase: zs.length ? Math.max(...zs) - Math.min(...zs) : 2.5, halfW: (bb.max.x - bb.min.x) / 2, side: 1, closed: true, seatY: 2.2 }
  return out
}
/** A vehicle, front toward +z, wheels on y 0. kind: one of VEHICLES; color: the body colour (taxi, police, bus and icecream have their own). */
/** Real modelled vehicles (Polyfork, free, fetched per story): used whenever downloaded, the block version otherwise. */
export const VEHICLE_MODELS = { bus: 'sk-yellow-school-bus', citybus: 'city-bus-49fd97', truck: 'sk-low-poly-delivery-van', icecream: 'sk-pastel-ice-cream-truck', foodtruck: 'food-truck-3c4e0e', tow: 'sk-low-poly-tow-truck',   // Shuriken Studio's town vehicles (fetched per story); the cars people get into (sedan, hatch, taxi, police) stay the rigged car with doors
  suv: 'sk-family-suv', pickup: 'sk-blue-pickup-truck', van: 'sk-low-poly-delivery-van', minivan: 'sk-pearl-white-minivan', sports: 'sk-red-wedge-sports-car', convertible: 'sk-baby-blue-convertible', limo: 'sk-stretch-limousine', camper: 'sk-low-poly-camper-rv',
  garbage: 'sk-low-poly-garbage-truck', ev: 'sk-pastel-mini-ev', ambulance: 'sk-low-poly-ambulance', policesuv: 'sk-low-poly-police-suv' }
/** v3.8 (engine rule): where a driver sits in this vehicle, in its own frame (built facing +z or -z, not yet turned), or
 * null when nobody can be seen inside (no glass, or dark glass). The rigged car keeps its tuned seat. A downloaded model is
 * measured: the front is the headlights' end, the driver's head sits mid-way up the window band, just behind the windshield,
 * on the driver's side (the left). Clear glass that was drawn solid is made see-through so the driver shows. */
/** v3.8: each road vehicle's own driver rule, measured from the model and checked on screen (studs, the model's own frame,
 * front = +z). seat [x, z], headY = the head's middle, arms 'wheel' (only where the cabin has room) or 'lap'. none: nobody
 * is drawn (a solid body with painted windows, or no glass); tint: its windows become dark glossy glass. */
export const DRIVERS = {
  bus: { seat: [2.86, 13.36], headY: 7.6, arms: 'wheel' }, citybus: { none: true },
  truck: { seat: [1.0, 4.94], headY: 8.3, arms: 'lap' }, van: { seat: [1.0, 4.94], headY: 8.3, arms: 'lap' },
  tow: { seat: [-2.09, 1.43], headY: 8.14, arms: 'lap' }, policesuv: { seat: [1.28, 2.35], headY: 6.92, arms: 'lap' },
  pickup: { seat: [1.15, 1.8], headY: 6.09, arms: 'wheel' }, minivan: { seat: [1.36, 5.1], headY: 6.33, arms: 'wheel' },
  convertible: { seat: [1.1, 0.99], headY: 4.78, arms: 'wheel' }, limo: { seat: [-1.76, 7.48], headY: 4.87, arms: 'wheel' },
  sports: { seat: [1.0, 1.06], headY: 4.14, arms: 'lap' }, ev: { seat: [0.7, 1.24], headY: 5.42, arms: 'lap' },
  suv: { none: true, tint: true }, icecream: { none: true, tint: true }, ambulance: { none: true, tint: true },
  camper: { none: true, tint: true }, garbage: { none: true, tint: true }, foodtruck: { none: true, tint: true },
}
export function driverSeat(v) {
  const U = v.userData
  if (U.seatAt) return U.closed ? null : { x: Math.sign(U.seatAt[0] || 1) * Math.min(Math.abs(U.seatAt[0]), 0.15), z: U.seatAt[1], seatY: U.seatY ?? 0.9, deg: 0, want: 'lap', arms: 'lap' }   // the rigged car: its tuned seat; on the road, hands low (a wheel grip poked out of its window)
  // a loaded model keeps its node names (Cabin_Glass, Door_FL_Window, Bumper_Front, Wheel_RL, DriverSeat...) and its glass stays
  // see-through; material names do not survive loading
  const isGlass = (o, ms) => !/mirror|frame|trim|sill|bracket/i.test(o.name ?? '') && (/glass|window|windshield|windscreen/i.test(o.name ?? '') || ms.some((m) => m?.transparent && (m.opacity ?? 1) < 0.8 && !m.map))
  v.updateMatrixWorld(true); const inv = v.matrixWorld.clone().invert(), all = new T.Box3(), b = new T.Box3(), panes = [], F = [], R = [], at = (o) => o.getWorldPosition(new T.Vector3()).applyMatrix4(inv); let seat = null
  v.traverse((o) => { const nm = o.name ?? ''
    if (/driver.?seat/i.test(nm)) { const q = at(o); if (Math.abs(q.x) + Math.abs(q.z) > 0.2) seat = q }   // a marker left at the vehicle's origin was never placed: ignore it
    else if (/head.?light|bumper.?f|grille|grill|hood|bonnet|wheel.?f[lr]?\b|_f[lr]\b|front/i.test(nm)) F.push(at(o))
    else if (/tail.?light|bumper.?r|wheel.?r[lr]?\b|_r[lr]\b|rear/i.test(nm)) R.push(at(o))
    if (!o.isMesh) return; b.setFromObject(o).applyMatrix4(inv); all.union(b); const ms = [].concat(o.material)
    if (isGlass(o, ms)) panes.push([o, b.clone()]) })
  if (all.isEmpty()) return null
  const H = all.max.y - all.min.y, glass = new T.Box3()
  const kept = []
  for (const [o, gb] of panes) { if (gb.getCenter(new T.Vector3()).y < all.min.y + 0.25 * H || gb.max.y - gb.min.y < 0.5) continue;   /* lights and reflectors sit low and small: windows sit high */ kept.push([o, gb]); glass.union(gb) }
  if (glass.isEmpty()) return null   // nothing to see in through: nobody drawn
  // is there a cabin behind the glass? Many low-poly models are a solid block with windows painted on its sides: a driver
  // put "inside" is buried in the body (only an arm poked out). A ray in through the biggest side window must find room.
  const c0 = all.getCenter(new T.Vector3()), area = (gb) => (gb.max.z - gb.min.z) * (gb.max.y - gb.min.y)
  const side = kept.filter(([, gb]) => gb.max.x - gb.min.x < 0.6 * (gb.max.z - gb.min.z) && Math.abs(gb.getCenter(new T.Vector3()).x - c0.x) > 0.25 * (all.max.x - all.min.x)).sort((p1, p2) => area(p2[1]) - area(p1[1]))[0]
  let hollow = true
  if (side) { const gc = side[1].getCenter(new T.Vector3()), n = Math.sign(gc.x - c0.x) || 1, gW = gc.clone().applyMatrix4(v.matrixWorld), dir = new T.Vector3(-n, 0, 0).transformDirection(v.matrixWorld), from = gW.clone().addScaledVector(dir, -3)
    const solids = []; v.traverse((o) => { if (o.isMesh && !kept.some(([k]) => k === o) && !/mirror/i.test(o.name ?? '')) solids.push(o) })
    const hit = new T.Raycaster(from, dir, 0, 50).intersectObjects(solids, false)[0]
    hollow = !hit || hit.distance > 3 + 0.8 }   // the first solid behind the glass must be at least a cabin's depth inside
  const rule = DRIVERS[U.kind]; if (rule) hollow = !rule.tint   // the car's own written rule wins over the measurement
  for (const [o] of kept) { const f = hollow ? clearGlass : tintGlass; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material) }
  if (rule) return rule.none ? null : { x: rule.seat[0], z: rule.seat[1], headY: rule.headY, deg: rule.deg ?? 0, want: rule.arms, body: all.clone() }
  if (!hollow) return null   // a solid body: dark tinted windows, nobody drawn (nobody could sit there)
  const c = all.getCenter(new T.Vector3()), mz = (a) => a.reduce((s2, p) => s2 + p.z, 0) / a.length
  const fz = F.length && R.length ? mz(F) - mz(R) : F.length ? mz(F) - c.z : R.length ? c.z - mz(R) : seat ? seat.z - c.z : 1, fwd = Math.sign(fz) || 1
  const halfW = (all.max.x - all.min.x) / 2, len = glass.max.z - glass.min.z, zf = fwd > 0 ? glass.max.z : glass.min.z
  const back = Math.min(2.6, Math.max(1.5, 0.22 * len)), sz0 = seat ? seat.z : zf - fwd * back
  // the driver's head sits mid-way up the windows beside the seat (a bus's or a food truck's other windows sit elsewhere)
  const near = new T.Box3(); for (const [, gb] of panes) if (gb.getCenter(new T.Vector3()).y >= all.min.y + 0.28 * H && gb.min.z - 1 <= sz0 && gb.max.z + 1 >= sz0) near.union(gb)
  const band = near.isEmpty() ? glass : near, headY = band.min.y + 0.5 * (band.max.y - band.min.y)
  if (seat && Math.hypot(seat.x - c.x, seat.z - c.z) < 0.05) seat = null   // a marker left at the model's centre means nothing
  if (seat) return { x: seat.x, z: seat.z, headY, deg: fwd > 0 ? 0 : 180, want: 'lap', body: all.clone() }   // the model's own driver seat
  return { x: c.x + fwd * Math.max(0, Math.min(0.24 * halfW, halfW - 2.2)), z: zf - fwd * back, headY, deg: fwd > 0 ? 0 : 180, want: 'lap', body: all.clone() }   // inward: a block person's arm stays inside the door
}
const GLASS = new Map(), TINT = new Map()
/** dark, glossy tinted glass for a model whose windows are painted on a solid body (flat light-blue panels looked odd) */
function tintGlass(m) { if (!m) return m; if (!TINT.has(m.uuid)) { const g = m.clone(); g.transparent = false; g.opacity = 1; g.depthWrite = true; g.color?.set('#1f2a36'); g.roughness = 0.08; g.metalness = 0.35; TINT.set(m.uuid, g) } return TINT.get(m.uuid) }
function clearGlass(m) { if (!m || (m.transparent && m.opacity <= 0.3)) return m
  if (!GLASS.has(m.uuid)) { const g = m.clone(); g.transparent = true; g.opacity = 0.3; g.depthWrite = false; GLASS.set(m.uuid, g) } return GLASS.get(m.uuid) }
export function vehicle(kind = 'sedan', color = '#d8433b') {
  if (VEHICLE_MODELS[kind] && globalThis.FK_REAL_VEHICLES !== false) { try { const m = model(VEHICLE_MODELS[kind]); const bb = new T.Box3().setFromObject(m); const out = new T.Group(); out.add(m); out.userData = { kind, real: VEHICLE_MODELS[kind], halfW: (bb.max.x - bb.min.x) / 2, vehicle: kind }; return out } catch { /* not downloaded: the block one below */ } }
  if (globalThis.FK_CAR && ['sedan', 'hatch', 'taxi', 'police'].includes(kind)) return modelCar(kind, color)
  if (KENNEY[kind] && globalThis.FK_KENNEY?.[KENNEY[kind].file]) return kenneyCar(kind, color)
  const g = new T.Group()
  const c = kind === 'taxi' ? '#f2c230' : kind === 'police' ? '#f4f4f4' : kind === 'bus' ? '#f2b233' : kind === 'icecream' ? '#f4f1e8' : color
  const paint = new T.MeshPhysicalMaterial({ color: c, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 }), glassM = new T.MeshPhysicalMaterial({ color: '#5d7f99', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.32, depthWrite: false }), trimM = mat('#22242c', 0.6), chrome = new T.MeshStandardMaterial({ color: '#d6dbe2', roughness: 0.25, metalness: 0.8 })
  /** A window you can read: sky reflection fading down, a bright diagonal glint, a dark rubber frame. axis 'x' = on a side
   * (normal along x, sx = side), 'z' = front/back (sz = which end). Sits just proud of the body so it never flickers. */
  const pane = (w, h, x, y, z, axis, sgn) => { const t = (globalThis.FK_PANE_TEX ??= (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const q = cv.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#d9f0ff'); gr.addColorStop(0.45, '#7fb6dc'); gr.addColorStop(1, '#2f4f6e'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); q.fillStyle = 'rgba(255,255,255,0.55)'; q.beginPath(); q.moveTo(8, 64); q.lineTo(24, 64); q.lineTo(52, 0); q.lineTo(36, 0); q.fill(); q.strokeStyle = '#1c1f24'; q.lineWidth = 6; q.strokeRect(0, 0, 64, 64); const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; return tx })())
    const m = new T.Mesh(new T.PlaneGeometry(axis === 'x' ? w : w, h), new T.MeshStandardMaterial({ map: t, roughness: 0.15, metalness: 0.1 })); m.material.userData.pane = true; m.position.set(x, y, z); m.rotation.y = axis === 'x' ? (sgn > 0 ? Math.PI / 2 : -Math.PI / 2) : (sgn > 0 ? 0 : Math.PI); m.userData.tex = 'none'; m.castShadow = false; g.add(m); return m }
  /** A side profile (points from the back, [front-back, height]) pushed out to a width, rounded at the edges. */
  const side = (pts, w, m, bevel = 0.16) => { const sh = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y))); const geo = new T.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 2 }); geo.translate(0, 0, -(w - bevel * 2) / 2); const mesh = new T.Mesh(geo, m); mesh.rotation.y = -Math.PI / 2; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.tex = 'none'; g.add(mesh); return mesh }
  const wheels = []
  const wheel = (x, z, rr = 0.72) => { const wg = new T.Group(); wg.position.set(x, rr, z); wg.rotation.order = 'YXZ'; wg.userData = { wheel: true, rr, front: z > 0 }; const t = new T.Mesh(new T.CylinderGeometry(rr, rr, 0.62, 22), trimM); t.rotation.z = Math.PI / 2; t.castShadow = true; t.userData.tex = 'none'; const rim = new T.Mesh(new T.CylinderGeometry(rr * 0.58, rr * 0.58, 0.66, 16), chrome); rim.rotation.z = Math.PI / 2; rim.userData.tex = 'none'; const spoke = new T.Mesh(new T.BoxGeometry(0.68, rr * 0.9, 0.16), trimM); spoke.userData.tex = 'none'; wg.add(t, rim, spoke); wheels.push(wg); g.add(wg) }   // a group per wheel: spins about the axle, the front ones steer (a spoke shows the spin)
  const lampsAt = (w, y, zf, zb) => { for (const sx of [-1, 1]) { const hl = new T.Mesh(new T.BoxGeometry(0.7, 0.28, 0.12), new T.MeshStandardMaterial({ color: '#fff8dc', emissive: '#fff2c0', emissiveIntensity: 0.6 })); hl.position.set(sx * (w / 2 - 0.55), y, zf); const tl = new T.Mesh(new T.BoxGeometry(0.7, 0.24, 0.12), new T.MeshStandardMaterial({ color: '#d8322c', emissive: '#a01010', emissiveIntensity: 0.4 })); tl.position.set(sx * (w / 2 - 0.55), y, zb); hl.userData.tex = tl.userData.tex = 'none'; g.add(hl, tl) } }
  const bumpers = (w, zf, zb) => { for (const z of [zf, zb]) { const bp = new T.Mesh(new RoundedBoxGeometry(w + 0.1, 0.36, 0.34, 2, 0.12), trimM); bp.position.set(0, 0.62, z); bp.userData.tex = 'none'; g.add(bp) } }
  /** A cabin in body colour with real windows: side glass inset in a paint frame, windscreen and rear glass on the slopes. cab: [[x, y], ...] from the back. */
  /** A hollow cabin, like the game's cars: a see-through glass shell (windscreen, rear and side windows), a solid roof,
   * A/B/C pillars in body paint, and an inside you can see into: seats, a dashboard, a steering wheel (driver on the left,
   * -x). cab: [[x, y], ...] from the front-bottom: [front-belt, front-top, back-top, back-belt]. */
  const cabin = (cab, W) => {
    const [p0, p1, p2, p3] = cab, belt = Math.min(p0[1], p3[1])
    side(cab.map(([x, y]) => [x, y]), W - 0.34, glassM, 0.02).castShadow = false   // the glass shell
    side([[p1[0] + 0.06, p1[1] - 0.16], [p1[0] + 0.06, p1[1] + 0.04], [p2[0] - 0.06, p2[1] + 0.04], [p2[0] - 0.06, p2[1] - 0.16]], W - 0.26, paint, 0.06)   // the roof
    const strip = (a, b, w0, k) => [[a[0], a[1]], [b[0], b[1]], [b[0] + k, b[1]], [a[0] + k, a[1]]]
    for (const sx of [-1, 1]) for (const pts of [strip(p0, p1, 0.2, -0.32), strip(p3, p2, 0.2, 0.36), [[(p1[0] + p2[0]) / 2 - 0.14, belt], [(p1[0] + p2[0]) / 2 + 0.14, belt], [(p1[0] + p2[0]) / 2 + 0.14, (p1[1] + p2[1]) / 2], [(p1[0] + p2[0]) / 2 - 0.14, (p1[1] + p2[1]) / 2]]]) { const m = side(pts, 0.16, paint, 0.03); m.position.x = sx * (W / 2 - 0.2) }   // A, C and B pillars
    const inside = mat('#2b2f38', 0.8), seatM = mat('#8a8f9c', 0.85), seat = (x, z) => { const s1 = new T.Mesh(new RoundedBoxGeometry(0.95, 0.3, 0.9, 2, 0.08), seatM); s1.position.set(x, belt - 0.82, z); const s2 = new T.Mesh(new RoundedBoxGeometry(0.9, 0.95, 0.2, 2, 0.08), seatM); s2.position.set(x, belt - 0.32, z - 0.45); s2.rotation.x = -0.12; const s3 = new T.Mesh(new RoundedBoxGeometry(0.5, 0.3, 0.16, 2, 0.06), seatM); s3.position.set(x, belt + 0.36, z - 0.53); for (const m of [s1, s2, s3]) { m.userData.tex = 'none'; g.add(m) } }   /* grey seats with a small headrest: they read as seats through the glass */
    const zf = Math.min(p0[0], p1[0]) - 1.05, zr = Math.max(p2[0], p3[0]) + 0.9
    seat(-0.22, zf - 0.2); seat(0.8, zf - 0.2); if (zr < zf - 1.6) { seat(-0.65, zr); seat(0.65, zr) }
    const dash = new T.Mesh(new T.BoxGeometry(W - 0.5, 0.36, 0.6), inside); dash.position.set(0, belt - 0.12, p0[0] - 0.35); dash.userData.tex = 'none'; g.add(dash)
    const wheelM = new T.Mesh(new T.TorusGeometry(0.26, 0.05, 8, 20), trimM); wheelM.position.set(-0.22, belt + 0.12, p0[0] - 0.75); wheelM.rotation.x = -0.5; wheelM.userData.tex = 'none'; g.add(wheelM)
    g.userData.seat = { x: -0.22, z: zf - 0.2, y: belt - 0.66 }   /* a grown-up's face sits mid-window, hair under the roof */   // the driver's seat (model units), for d.getIn
  }
  if (['sedan', 'taxi', 'police', 'hatch'].includes(kind)) {
    const hatch = kind === 'hatch', back = hatch ? -2.9 : -3.7, W = 3.3
    side([[back, 0.42], [3.7, 0.42], [3.72, 1.2], [3.5, 1.55], [1.5, 1.78], [back + (hatch ? 0.3 : 1.3), 1.84], [back + 0.06, hatch ? 1.9 : 1.72], [back, 1.25]], W, paint)
    cabin([[1.55, 1.72], [0.45, 3.14], [hatch ? back + 0.55 : -1.35, 3.18], [hatch ? back + 0.2 : -2.5, 1.78]], W)   /* a tall cabin: a seated grown-up's head stays under the roof */
    for (const sx of [-1, 1]) { const ln = new T.Mesh(new T.BoxGeometry(0.02, 0.9, 0.04), trimM); ln.position.set(sx * (W / 2 + 0.005), 1.0, hatch ? -0.5 : -0.4); ln.userData.tex = 'none'; g.add(ln); const hd = new T.Mesh(new T.BoxGeometry(0.06, 0.08, 0.36), chrome); hd.position.set(sx * (W / 2 + 0.03), 1.45, hatch ? 0.2 : 0.4); hd.userData.tex = 'none'; g.add(hd); if (sx < 0) g.userData.handleL = hd } // a door line and a handle
    bumpers(W, 3.74, back - 0.04); lampsAt(W, 1.3, 3.76, back - 0.06); for (const sx of [-1.5, 1.5]) for (const z of [2.35, back + 1.25]) wheel(sx, z)
    if (kind === 'taxi') { box(g, 1.2, 0.36, 0.5, '#22242c', 0, 3.38, -0.4); const sg = words('TAXI', 1.1, 0.3, '#22242c', '#f2c230'); sg.position.set(0, 3.38, -0.14); g.add(sg); for (const sx of [-1, 1]) for (let i = -4; i <= 4; i++) { const ck = new T.Mesh(new T.BoxGeometry(0.02, 0.18, 0.36), i % 2 ? trimM : new T.MeshBasicMaterial({ color: '#f4f4f4' })); ck.position.set(sx * (W / 2 + 0.01), 1.28, i * 0.36 - 0.4); ck.userData.tex = 'none'; g.add(ck) } }
    if (kind === 'police') { const blue = new T.MeshPhysicalMaterial({ color: '#1c2a4a', roughness: 0.3, clearcoat: 1 }); for (const sx of [-1, 1]) { const st = new T.Mesh(new T.BoxGeometry(0.04, 0.5, 4.6), blue); st.position.set(sx * 1.67, 1.15, 0.3); g.add(st) } box(g, 0.55, 0.26, 0.5, '#d8322c', -0.32, 3.34, -0.45); box(g, 0.55, 0.26, 0.5, '#2f7de8', 0.32, 3.34, -0.45) }
    /** A door that opens: g.userData.door(k), k 0 shut to 1 open (the front left door, toward the pavement when parked facing +z on the near lane). */
    // hinged at the front pillar; the panel covers the real door (from the pillar back to the seam line) and, once open,
    // a dark doorway shows where it was
    const seamZ = hatch ? -0.5 : -0.4, hingeZ = 1.5, DL = hingeZ - seamZ
    const dg = new T.Group(); dg.position.set(-W / 2 - 0.03, 0, hingeZ); g.add(dg)
    const dp = new T.Mesh(new T.BoxGeometry(0.08, 1.24, DL), paint); dp.position.set(0, 1.08, -DL / 2); dg.add(dp); const dwn = new T.Mesh(new T.BoxGeometry(0.05, 1.26, DL - 0.5), glassM); dwn.position.set(0.02, 2.36, -DL / 2 - 0.1); dg.add(dwn)
    const dtop = new T.Mesh(new T.BoxGeometry(0.08, 0.1, DL - 0.4), paint); dtop.position.set(0.02, 3.02, -DL / 2 - 0.1); dg.add(dtop)
    const hole = new T.Group(); hole.position.set(-W / 2 - 0.012, 1.08, hingeZ - DL / 2); g.add(hole)
    { const dark = new T.Mesh(new T.BoxGeometry(0.03, 1.2, DL - 0.12), mat('#3a3f4a', 0.9)), cush = new T.Mesh(new T.BoxGeometry(0.04, 0.34, DL * 0.5), mat('#8a8f9c', 0.85)), backr = new T.Mesh(new T.BoxGeometry(0.04, 0.8, 0.26), mat('#8a8f9c', 0.85)), sill = new T.Mesh(new T.BoxGeometry(0.05, 0.1, DL - 0.12), paint)
      cush.position.set(-0.005, -0.3, -0.1); backr.position.set(-0.005, 0.2, -DL * 0.3); sill.position.set(-0.008, -0.58, 0); for (const m of [dark, cush, backr, sill]) { m.userData.tex = 'none'; hole.add(m) } }   // the inside you see through the open door: floor shadow, the seat, the sill
    const dh = new T.Mesh(new T.BoxGeometry(0.06, 0.08, 0.36), chrome); dh.position.set(-0.05, 1.45, (hatch ? 0.2 : 0.4) - hingeZ); dh.userData.tex = 'none'; dg.add(dh)
    dp.userData.tex = dwn.userData.tex = dtop.userData.tex = 'none'; dg.visible = hole.visible = false
    g.userData.door = (k) => { const e = k <= 0 ? 0 : k >= 1 ? 1 : 1 - (1 - k) ** 3; dg.visible = hole.visible = e > 0.001; if (g.userData.handleL) g.userData.handleL.visible = e <= 0.001; dg.rotation.y = 1.2 * e * (1 + 0.06 * Math.sin(Math.PI * Math.min(1, k * 1.4))) } // eases open with a small swing past, then settles
  } else if (kind === 'pickup') {
    const W = 3.5
    side([[-4, 0.5], [4, 0.5], [4.02, 1.4], [3.8, 1.75], [1.8, 1.95], [1.7, 1.95], [-0.2, 1.95], [-4, 1.95], [-4, 1.3]], W, paint)
    cabin([[1.8, 1.9], [1.0, 3.02], [-0.25, 3.05], [-0.3, 1.9]], W)
    const bed = new T.Mesh(new T.BoxGeometry(W - 0.5, 0.2, 3.5), trimM); bed.position.set(0, 1.97, -2.2); g.add(bed)
    bumpers(W, 4.04, -4.04); lampsAt(W, 1.5, 4.06, -4.06); for (const sx of [-1.6, 1.6]) for (const z of [2.6, -2.6]) wheel(sx, z, 0.82)
  } else if (kind === 'van' || kind === 'icecream') {
    const W = 3.6
    side([[-4, 0.5], [4.4, 0.5], [4.45, 1.5], [4.1, 2.0], [3.0, 3.4], [2.7, 3.9], [-4, 3.9], [-4, 1]], W, paint, 0.22)
    side([[4.05, 2.05], [3.0, 3.38], [2.6, 3.38], [2.6, 2.05]], W + 0.04, glassM, 0.02); for (const sx of [-1, 1]) { pane(1.2, 1.1, sx * (W / 2 + 0.03), 2.75, 3.15, 'x', sx); if (kind === 'van') for (const z of [0.6, -2]) pane(2.2, 1.1, sx * (W / 2 + 0.03), 2.9, z, 'x', sx) } pane(2.6, 1.1, 0, 2.9, -4.25, 'z', -1)
    if (kind === 'icecream') { const hz = 0, sw = 3.4; pane(sw, 1.4, W / 2 + 0.03, 2.75, hz, 'x', 1); const aw = new T.Mesh(new T.BoxGeometry(1, 0.12, sw + 0.4), new T.MeshStandardMaterial({ color: '#ff8fc8' })); aw.position.set(W / 2 + 0.5, 3.6, hz); aw.rotation.z = -0.25; g.add(aw); const sill = new T.Mesh(new T.BoxGeometry(0.6, 0.12, sw), mat('#f4f1e8')); sill.position.set(W / 2 + 0.3, 2.0, hz); g.add(sill); pane(1.2, 1, -(W / 2 + 0.03), 2.9, -1.5, 'x', -1) }
    bumpers(W, 4.5, -4.04); lampsAt(W, 1.5, 4.52, -4.06); for (const sx of [-1.6, 1.6]) for (const z of [2.8, -2.6]) wheel(sx, z)
    if (kind === 'icecream') { const st = new T.Mesh(new T.BoxGeometry(3.64, 0.5, 8.5), new T.MeshPhysicalMaterial({ color: '#ff8fc8', roughness: 0.3, clearcoat: 1 })); st.position.set(0, 1.0, 0.2); g.add(st); const cone = new T.Mesh(new T.ConeGeometry(0.5, 1.2, 12), mat('#e0b27a')); cone.rotation.x = Math.PI; cone.position.set(0, 4.6, -1); const sc = new T.Mesh(new T.SphereGeometry(0.62, 14, 10), mat('#ff8fc8')); sc.position.set(0, 5.4, -1); g.add(cone, sc) }
  } else if (kind === 'bus') {
    const W = 3.9
    side([[-6.6, 0.6], [6.6, 0.6], [6.7, 3.6], [6.4, 4.3], [-6.6, 4.3], [-6.7, 1]], W, paint, 0.25)
    for (const sx of [-1, 1]) { for (let i = 0; i < 8; i++) pane(1.25, 1.2, sx * (W / 2 + 0.03), 3.25, -5.6 + i * 1.45, 'x', sx); const st = new T.Mesh(new T.BoxGeometry(0.04, 0.24, 13), trimM); st.position.set(sx * 1.97, 1.6, 0); g.add(st); const st2 = new T.Mesh(new T.BoxGeometry(0.04, 0.16, 13), trimM); st2.position.set(sx * 1.97, 2.45, 0); g.add(st2) }   // a row of real windows, not a painted band
    pane(1.1, 2.9, W / 2 + 0.04, 2.15, 5.8, 'x', 1)   // the door, glass top to bottom
    pane(3.3, 1.6, 0, 2.75, 6.99, 'z', 1); pane(3.0, 1.2, 0, 3.3, -6.99, 'z', -1);   // past the rounded edge (the body's bevel sticks out 0.25) bumpers(W, 6.96, -6.96); lampsAt(W, 1.4, 6.98, -6.98); for (const sx of [-1.75, 1.75]) for (const z of [4.4, -4.2]) wheel(sx, z, 0.85)
  } else { // truck: a cab and a box
    const W = 3.6
    side([[1.8, 0.6], [5.4, 0.6], [5.45, 2], [5.2, 3.6], [1.8, 3.6]], W, paint, 0.2); const ws = new T.Mesh(new T.BoxGeometry(3.1, 1.1, 0.04), glassM); ws.position.set(0, 2.9, 5.38); ws.rotation.x = -0.08; g.add(ws); for (const sx of [-1, 1]) pane(1.6, 1.0, sx * (W / 2 + 0.03), 2.8, 4.0, 'x', sx)
    const bx = new T.Mesh(new RoundedBoxGeometry(3.8, 3.9, 8.2, 2, 0.12), mat('#f4f1e8')); bx.position.set(0, 2.9, -2.4); bx.castShadow = true; g.add(bx); const ch = new T.Mesh(new T.BoxGeometry(3.4, 0.5, 11), trimM); ch.position.set(0, 0.85, 0.2); g.add(ch)
    bumpers(W, 5.46, -6.5); lampsAt(W, 1.4, 5.48, -6.52); for (const sx of [-1.7, 1.7]) for (const z of [4, -2.6, -4.6]) wheel(sx, z, 0.85)
  }
  g.userData.vehicle = kind // the frame check finds vehicles by this
  // everything but the wheels rides on a body group (it leans and bounces while the wheels stay on the road), and the
  // whole car is VEHICLE_SCALE (1.7x) the size it was modelled at: real proportions next to people (a seated driver fits under the roof)
  const body = new T.Group(); for (const o of [...g.children]) if (!o.userData.wheel) body.add(o); g.add(body)
  const out = new T.Group(); g.scale.setScalar(VEHICLE_SCALE); out.add(g)
  const bb = new T.Box3().setFromObject(body)
  const inner = g.userData; g.userData = {}   // only the outer group is 'the vehicle' (else the check sees each car twice, inside itself)
  out.userData = { ...inner, body, wheels, kind, scale: VEHICLE_SCALE, halfW: ((bb.max.x - bb.min.x) / 2) * VEHICLE_SCALE, seatY: (inner.seat?.y ?? 0.62) * VEHICLE_SCALE, seatAt: inner.seat ? [inner.seat.x * VEHICLE_SCALE, inner.seat.z * VEHICLE_SCALE] : null, wheelbase: Math.max(...wheels.map((w) => w.position.z)) - Math.min(...wheels.map((w) => w.position.z)) }
  return out
}
/** Park seeded vehicles: n of them, each a random kind and colour, at the given [x, z, turn] spots (shuffled). */
function traffic(root, r, spots, n, kinds = VEHICLES) { const sp = spots.slice().sort(() => r() - 0.5).slice(0, n); for (const [x, z, ry] of sp) { const v = OPTS.cars?.length ? model(pick(r, OPTS.cars)) : vehicle(pick(r, kinds), pick(r, CAR_COLORS)); v.position.set(x, -0.2, z); v.rotation.y = ry; root.add(v) } }
function clouds(root, r, n = 7) {
  if (root.userData.clouded) return; root.userData.clouded = true
  if (globalThis.FK_SKY && globalThis.FK_PHOTO_BACKGROUND) return // the photo sky has real clouds // soft wispy clouds: blurred white puffs on flat cards, high and far
  const t = tex(512, 256, (g, W, H) => { g.filter = 'blur(14px)'; for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(255,255,255,${0.45 + r() * 0.4})`; g.beginPath(); g.ellipse(130 + r() * 250, 118 + r() * 20, 50 + r() * 70, 9 + r() * 12, 0, 0, Math.PI * 2); g.fill() } }) // thin streaks, like the game's sky // puffs stay well inside the card, so the blur never meets its edge
  const m = new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false })
  for (let i = 0; i < Math.round(n * 2.6); i++) { const p = new T.Mesh(new T.PlaneGeometry(160 + r() * 140, 34 + r() * 16), m); const a = r() * Math.PI * 2; p.position.set(Math.sin(a) * 320, 42 + r() * 60, -Math.cos(a) * 320); p.lookAt(0, p.position.y * 0.6, 0); p.userData.tex = 'none'; root.add(p) } }
/**
 * Real grass: thousands of little blades plus flowers, the thing that makes a lawn look like the game and not a green
 * floor. area = [x0, x1, z0, z1]; skip(x, z) returns true where nothing should grow (paths, ponds, floors).
 */
export function grassField(root, r, color, area, skip = () => false, per = 1.5) {
  const [x0, x1, z0, z1] = area, n = Math.min(64000, Math.round((x1 - x0) * (z1 - z0) * per * 2.6)), base = new T.Color(color)
  // one tuft = 6 thin flat blades leaning outward; dark at the root, light yellow-green at the tip (vertex colours)
  const P = [], C = [], N = [], tip = new T.Color('#ffffff'), root0 = new T.Color('#a9d6a2')
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + r(), d = 0.08 + r() * 0.34, cx = Math.cos(a) * d, cz = Math.sin(a) * d, w = 0.07 + r() * 0.05, h = 0.6 + r() * 0.4, lean = 0.1 + r() * 0.3, px = -Math.sin(a) * w, pz = Math.cos(a) * w
    P.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean)
    for (const c of [root0, root0, tip]) C.push(c.r, c.g, c.b); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0) }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(C, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3))
  const blades = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ roughness: 0.85, side: T.DoubleSide, vertexColors: true }), n), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3(), c = new T.Color()
  const bright = base.clone().lerp(new T.Color('#a8e08c'), 0.55) // the tips: lighter and a little yellow
  let k = 0
  for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (skip(x, z)) continue; const h = 0.34 + r() * 0.36, wd = 0.9 + r() * 0.5; e.set(0, r() * 6.28, 0); q.setFromEuler(e); m.compose(v.set(x, -0.02, z), q, sc.set(wd, h, wd)); blades.setMatrixAt(k, m); blades.setColorAt(k, c.copy(bright).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.1)); k++ }
  blades.count = k; blades.receiveShadow = true; blades.userData.tex = 'none'; blades.frustumCulled = false; root.add(blades)
  const fn = Math.round(n / 120), fl = new T.InstancedMesh(new T.BoxGeometry(0.2, 0.2, 0.2), new T.MeshStandardMaterial({ roughness: 0.6 }), fn), cols = ['#f6b7d6', '#f3dc8a', '#ffffff', '#f2c79a', '#d9c2f5', '#ffffff']
  let j = 0
  for (let i = 0; i < fn; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (skip(x, z)) continue; e.set(r(), r() * 6, r()); q.setFromEuler(e); m.compose(v.set(x, 0.3 + r() * 0.25, z), q, sc.set(1, 1, 1)); fl.setMatrixAt(j, m); fl.setColorAt(j, c.set(cols[Math.floor(r() * cols.length)])); j++ }
  fl.count = j; fl.userData.tex = 'none'; fl.frustumCulled = false; root.add(fl)
  return blades
}
/** A pine: a trunk and three stacked cones. snow: true dusts it white. */
export function pine(x, z, s = 1, snow = false) {
  if (!snow && globalThis.FK_TREES) { const k = Math.abs(Math.round(x * 7 + z * 13)) % 3, p = photoTree(FIRS[k], x, z, 15 * s * (0.85 + (k % 2) * 0.3), '#ffffff', x + z); if (p) return p }
  const g = new T.Group(); box(g, 0.9 * s, 3 * s, 0.9 * s, '#6b4a34', 0, 1.5 * s, 0)
  for (let i = 0; i < 3; i++) { const c = new T.Mesh(new T.ConeGeometry((3.4 - i * 0.8) * s, 3.6 * s, 7), new T.MeshStandardMaterial({ color: snow ? ['#3f8f62', '#7fb79a', '#f2f7fb'][i] : ['#25904f', '#2ea85c', '#38bd68'][i], roughness: 0.85, flatShading: true }));   /* faceted low-poly cones, like the game's pines */ c.position.y = (3.6 + i * 2.2) * s; c.castShadow = true; g.add(c) }
  g.position.set(x, 0, z); return g
}
/** Fill the horizon so no frame ends in a bare line: a ring of hills, tree lines and far roofs. inner = how far out it starts. */
export function backdrop(root, r, TH, inner = 70, snowy = false) {
  const mark = (o) => { o.userData.backdrop = true; return o }
  // the snowy mountain ring behind every town; seeded from where the town's things already stand, so it differs per seed
  // without drawing from r (the town's own layout, traffic and clouds stay exactly as before)
  const hills = () => { if (globalThis.FK_MOUNTAINS === false) return; let h = 7; for (const o of root.children.slice(0, 60)) h += o.position.x * 13.1 + o.position.z * 7.7 + o.position.y * 3.3; mountains(root, rng(Math.abs(Math.floor(h * 1000)) % 2147483 + 1), TH, inner, snowy) }
  if (globalThis.FK_TREES && !snowy) { // the shorts' horizon: a dense wall of real firs (several rows), no cartoon hills or pastel houses
    for (let row = 0; row < 3; row++) { const n = Math.round((70 + row * 30) * Math.max(1, inner / 62)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.08, dist = inner + row * 16 + r() * 10, x = 10 + Math.sin(a) * dist, z = -50 + Math.cos(a) * dist; if (z > 10 && Math.abs(x - 10) < 40) continue; const t = photoTree(FIRS[Math.floor(r() * 3)], x, z, 26 + r() * 16 + row * 4, row ? '#d4dccf' : '#ffffff', r() * 6); if (t) root.add(mark(t)) } }
    hills(); return
  }
  { // the game's horizon: rows of chunky low-poly pines all round (merged into a few meshes: hundreds of trees, cheap)
    const SEC = 32, parts = {}, add = (k, a, g) => { const key = `${k}:${Math.floor(((a % (Math.PI * 2)) / (Math.PI * 2)) * SEC)}`; (parts[key] ??= []).push(g) }, cone = (rad, h, y, x, z, ry) => { const g = new T.ConeGeometry(rad, h, 7); g.rotateY(ry); g.translate(x, y, z); return g.toNonIndexed() }
    for (let row = 0; row < 3; row++) { const n = Math.round((60 + row * 24) * Math.max(1, inner / 62)); for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.06, dist = inner + row * 14 + r() * 9, x = 10 + Math.sin(a) * dist, z = -50 + Math.cos(a) * dist, sc = 2.3 + r() * 1.3 + row * 0.35, ry = r() * 3
      const tb = new T.BoxGeometry(0.9 * sc, 3 * sc, 0.9 * sc); tb.translate(x, 1.5 * sc, z); add('trunk', a, tb.toNonIndexed())
      for (let k = 0; k < 3; k++) add('c' + k, a, cone((3.4 - k * 0.8) * sc, 3.6 * sc, (3.6 + k * 2.2) * sc, x, z, ry)) } }
    const cols = { trunk: '#6b4a34', c0: snowy ? '#3f8f62' : '#24894b', c1: snowy ? '#7fb79a' : '#2c9f57', c2: snowy ? '#f2f7fb' : '#35b462' }
    const mats = {}; for (const [key, list] of Object.entries(parts)) { const k = key.split(':')[0], m = new T.Mesh(mergeGeometries(list), mats[k] ??= new T.MeshStandardMaterial({ color: cols[k], roughness: 0.85, flatShading: true }));   /* merged per slice of the ring (32 slices): cheap, and the camera rule can lift out just the slice in front of the lens */ m.castShadow = false; m.receiveShadow = true; m.userData.tex = 'none'; m.userData.backdrop = true; root.add(m) }
  }
  if (!globalThis.FK_TREES) { hills(); return }
  const shade = (k) => { const c = new T.Color(TH.grass); c.multiplyScalar(k); return '#' + c.getHexString() }
  const nh = 12 + Math.floor(r() * 6); for (let i = 0; i < nh; i++) { const a = (i / nh) * Math.PI * 2 + r() * 0.4, dist = inner + 40 + r() * 70, rad = 34 + r() * 40, hh = 16 + r() * 34; const m = new T.Mesh(new T.SphereGeometry(rad, 28, 14), mat(shade(0.78 + r() * 0.3), 0.95)); m.scale.y = hh / rad; m.position.set(10 + Math.sin(a) * dist, -2, -50 + Math.cos(a) * dist); m.userData.tex = snowy ? 'snow' : 'grass'; root.add(mark(m)) }
  const nt = 46 + Math.floor(r() * 30), pines = r(); for (let i = 0; i < nt; i++) { const a = r() * Math.PI * 2, dist = inner + r() * 46, x = 10 + Math.sin(a) * dist, z = -50 + Math.cos(a) * dist; if (z > -4) continue; root.add(mark(snowy || r() < pines ? pine(x, z, 1.3 + r() * 1.2, snowy) : tree(x, z, 1 + r() * 1.3, r() < 0.5 ? TH.leaf : shade(0.8)))) }
  const pastel = [['#f3f0c8', '#9fd6a0'], ['#ffffff', '#bfe3ff'], ['#ffd9a8', '#ff9c5a'], ['#cfe9ff', '#7fb6ff'], ['#f6c9d8', '#e88aa8']]
  for (let i = 0; i < 12; i++) { const a = r() * Math.PI * 2, dist = inner + 6 + r() * 30, [wall, roof] = pick(r, pastel); if (-50 + Math.cos(a) * dist > -4) continue; root.add(mark(house(10 + Math.sin(a) * dist, -50 + Math.cos(a) * dist, { wall, roof, w: 12 + r() * 6, h: 8 + r() * 5, turn: a + Math.PI }))) }
  hills()
}
/**
 * A ring of big faceted mountains far behind the set, like a Roblox smooth-terrain map: leafy grass at the foot, rock on
 * the slopes, snow caps (all snow in a snowy theme), chunky pines up the lower slopes. Baked once into three meshes
 * (one per surface) with flat shading. The playable ground stays flat: the peaks start well outside `inner`.
 * Peak shape from City Atlas (github.com/CatsJuice/random-city, used with the author's permission): h·(1 − d²/r²)².
 */
export function mountains(root, r, TH, inner = 70, snowy = false, cx = 10, cz = -50) {
  const peaks = [], n = 5 + Math.floor(r() * 5)
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.7, d = inner + 105 + r() * 110; peaks.push({ x: cx + Math.sin(a) * d, z: cz + Math.cos(a) * d, h: 80 + r() * 75, rad: 60 + r() * 50 }) }
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = inner + 100 + r() * 70; peaks.push({ x: cx + Math.sin(a) * d, z: cz + Math.cos(a) * d, h: 14 + r() * 18, rad: 30 + r() * 20 }) }   // foothills
  peaks.push({ x: cx + (r() - 0.5) * 70, z: cz - (inner + 250 + r() * 40), h: 135 + r() * 25, rad: 120 })   // a hero peak at the end of the street: rises above the tree line in the usual shot
  const ph = r() * 9, H = (x, z) => { let h = 0; for (const p of peaks) { const q = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.rad * p.rad); if (q < 1) h += p.h * (1 - q) ** 2 }
    if (h > 0.5) h += Math.min(1, h / 20) * (5.5 * Math.sin(x * 0.071 + ph) * Math.cos(z * 0.083 - ph) + 2.6 * Math.sin(x * 0.19 + z * 0.13) + 1.4 * Math.sin(x * 0.41 - z * 0.37 + ph))   // crags and ridges
    return h > 0.3 ? h - 0.8 : -0.8 }
  const R = inner + 360, N = 210, step = (2 * R) / N, snowLine = snowy ? 6 : 62, rockLine = snowy ? 1e9 : 13
  const buckets = { leafygrass: [], rock: [], snow: [] }, cols = { leafygrass: [], rock: [], snow: [] }, uvs = { leafygrass: [], rock: [], snow: [] }
  const tone = { leafygrass: new T.Color(TH.grass).lerp(new T.Color('#4f8f3a'), 0.4), rock: new T.Color('#8e8f94'), snow: new T.Color('#f4f8ff') }
  const P = (i, k) => { const x = cx - R + i * step, z = cz - R + k * step; return [x, H(x, z), z] }
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
    const a = P(i, k), b = P(i + 1, k), c = P(i, k + 1), e = P(i + 1, k + 1)
    for (const tri of [[a, c, b], [b, c, e]]) { const top = Math.max(tri[0][1], tri[1][1], tri[2][1]); if (top < 0.2) continue   // flat ground: the town's own ground covers it
      const avg = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, steep = Math.abs(tri[0][1] - tri[1][1]) + Math.abs(tri[1][1] - tri[2][1]) > step * 2.2
      const cxm = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, czm = (tri[0][2] + tri[1][2] + tri[2][2]) / 3, line = snowLine + (snowy ? 0 : 9 * Math.sin(cxm * 0.043 + ph) + 6 * Math.sin(czm * 0.061 - ph * 2) + 4 * Math.sin((cxm + czm) * 0.13))   // an uneven snow line
      const kind = avg > line && !(steep && !snowy && avg < line + 14) ? 'snow' : avg > rockLine || (steep && avg > 4) ? 'rock' : 'leafygrass'
      const jit = 0.92 + ((i * 7 + k * 13) % 9) * 0.02   // a slightly different shade per facet, like the game's terrain
      const ux = tri[1][0] - tri[0][0], uy = tri[1][1] - tri[0][1], uz = tri[1][2] - tri[0][2], vx = tri[2][0] - tri[0][0], vy = tri[2][1] - tri[0][1], vz = tri[2][2] - tri[0][2]
      const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx)   // project the texture along the face's main axis: no smears on cliffs
      for (const v of tri) { buckets[kind].push(...v); cols[kind].push(tone[kind].r * jit, tone[kind].g * jit, tone[kind].b * jit); uvs[kind].push(...(ny >= nx && ny >= nz ? [v[0], v[2]] : nx >= nz ? [v[2], v[1]] : [v[0], v[1]])) } }
  }
  for (const kind of Object.keys(buckets)) { if (!buckets[kind].length) continue
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(buckets[kind], 3)); g.setAttribute('color', new T.Float32BufferAttribute(cols[kind], 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs[kind], 2)); g.computeVertexNormals()
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })); m.userData.tex = kind; m.userData.uvStuds = true; m.userData.backdrop = true; m.userData.carried = true; root.add(m) }
  for (let i = 0; i < 160; i++) { const a = r() * Math.PI * 2, d = inner + 90 + r() * 220, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d, h = H(x, z); if (h < 2 || h > (snowy ? 30 : snowLine - 4)) continue
    const t = pine(x, z, 2.2 + r() * 1.6, snowy || h > snowLine - 14); t.position.y += h; t.userData.backdrop = true; root.add(t) }   // pines up the lower slopes
  root.userData.heightAt = H
}
/** The sky, the two lights, the fog and mood(name, at), shared by every outdoor world. */
export function daylight(root, TH) {
  const top = new T.Color(TH.sky[0]), hor = new T.Color(TH.sky[1]).lerp(new T.Color('#ffffff'), 0.5)
  // the game's sky: deep azure straight up, a long smooth fade, a bright almost-white band at the horizon
  const dome = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512), mid = top.clone().lerp(hor, 0.45)
    gr.addColorStop(0, '#' + top.clone().multiplyScalar(0.86).getHexString()); gr.addColorStop(0.42, '#' + top.getHexString()); gr.addColorStop(0.7, '#' + mid.getHexString()); gr.addColorStop(0.86, '#' + hor.getHexString()); gr.addColorStop(1, '#' + hor.getHexString()); g.fillStyle = gr; g.fillRect(0, 0, 4, 512)
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const photo = globalThis.FK_SKY && !TH.lit; const m = new T.Mesh(new T.SphereGeometry(820, 48, 32), new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false })); if (photo) { m.userData.skyDome = true; root.userData.photoSky = true } m.userData.sky = true; m.position.y = -60; m.userData.tex = 'none'; return m })(); root.add(dome)
  const glow = new T.Mesh(new T.CircleGeometry(60, 32), new T.MeshBasicMaterial({ map: tex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,252,235,0.95)'); gr.addColorStop(0.12, 'rgba(255,250,230,0.6)'); gr.addColorStop(1, 'rgba(255,250,230,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128) }), transparent: true, depthWrite: false, fog: false })); glow.position.set(-230, 270, 160); glow.lookAt(0, 60, 0); glow.userData.tex = 'none'; dome.add(glow) // the sun's glow
  const hemi = new T.HemisphereLight('#cfe3ff', '#b8b0a0', TH.hemi[1] * 1.0); root.add(hemi) // cool sky light: shadows lean blue, like the game
  const sun = new T.DirectionalLight(new T.Color(TH.sun[0]).lerp(new T.Color('#ffe2b8'), globalThis.FK_NATURAL ? 0.35 : 0), TH.sun[1] * 1.8); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 3; sun.shadow.blurSamples = 8; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); root.add(sun, sun.target)
  const fog = new T.Fog('#' + new T.Color(TH.sky[1]).lerp(new T.Color('#ffffff'), 0.25).getHexString(), 320, 1300) // crisp backgrounds like the game: only the far mountains fade a little
  // v3.8 time of day per line (story "time"): morning | day | evening (dusk) | night. Set every frame, so a frame depends
  // only on its time. Night: blue moonlight outside, a dark sky; the room the action is in gets a warm ceiling lamp.
  const lamp = new T.PointLight('#ffc98a', 0, 34, 1.4); lamp.castShadow = false; lamp.userData.nightLamp = true; root.add(lamp)
  const mood = (name, at = [0, 0, 0]) => {
    const tod = globalThis.FK_STYLE?.time, night = name === 'night', dusk = name === 'dusk' || name === 'evening' || (name === 'day' && tod === 'golden'), morn = name === 'morning' || (name === 'day' && tod === 'morning'), sk = globalThis.FK_STYLE?.sun ?? 1
    hemi.intensity = (night ? 0.28 : dusk ? 0.85 : 1) * TH.hemi[1] * 0.75; hemi.color.set(night ? '#6f86c8' : dusk ? '#ffe6cf' : '#c4d6ff'); sun.color.set(night ? '#9fb4ff' : dusk ? '#ffb37a' : '#fff1dc'); sun.intensity = TH.sun[1] * (night ? 0.35 : dusk ? 2.4 : 2.2) * sk; if (morn) sun.color.set('#fff0d8')
    const o = night ? [-24, 30, -18] : dusk ? [-40, 16, 20] : morn ? [34, 20, 18] : [-30, 28, 22]; sun.position.set(at[0] + o[0], at[1] + o[1], at[2] + o[2]); sun.target.position.set(...at); sun.target.updateMatrixWorld()
    fog.color.set(night ? '#1b2440' : dusk ? '#f4c9a4' : '#' + hor.getHexString()); dome.material.color.set(night ? '#1c2748' : dusk ? '#f6d2c4' : '#ffffff')
    lamp.intensity = night ? 55 : dusk ? 30 : 0; lamp.position.set(at[0], at[1] + 9, at[2] + 2)   // the room's own light at night (a ceiling lamp over the action)
    globalThis.FK_TOD = night ? 'night' : dusk ? 'evening' : morn ? 'morning' : 'day'
  }
  mood('day')
  if (!TH.lit) { let cs = 9173; clouds(root, () => ((cs = (cs * 16807) % 2147483647) / 2147483647)) }   // every outdoor day gets the thin streak clouds (the park, the beach and the town street had none)
  return { sun, hemi, fog, mood }
}

// ---------------------------------------------------------------- a family home (front faces +z)
/**
 * A family home (front faces +z), modelled like the houses in the game's showcase maps: siding or brick walls on a
 * stone base, real windows (white frames, sills, a cross bar, glass with blinds or dark panes), a panelled door under a
 * frame, porch steps, white corner boards, a roof with overhang, fascia and gutters, a downspout, a chimney and maybe a
 * garage. o: { w, h, wall, roof, tex: 'siding' | 'brick' | 'stone' }. Call texturize(home) after adding it yourself.
 */
export function home(r, TH, o = {}) {
  const w = o.w ?? 13 + Math.floor(r() * 4), h = o.h ?? 7 + Math.floor(r() * 2) * 1.5, d = 10, wall = o.wall ?? pick(r, TH.walls), roofC = o.roof ?? pick(r, ['#4a4f58', '#5a4a48', '#6b3a32', '#3f4f66', '#4f5a4a', '#2f3440']), doorC = pick(r, ['#b8322c', '#2f5f9e', '#2e7a55', '#f4f1e8', '#5a3d28', '#22242c'])
  const g = new T.Group(), trim = '#f4f2ec', F = d / 2, wk = o.tex ?? pick(r, ['siding', 'siding', 'siding', 'brick', 'stone'])
  const glassM = new T.MeshStandardMaterial({ color: TH.lit ? '#ffcf7a' : '#2c3a48', emissive: TH.lit ? '#ffb85a' : '#000000', emissiveIntensity: TH.lit ? 1.6 : 0, roughness: 0.12, metalness: 0 })
  const blindsM = new T.MeshStandardMaterial({ color: TH.lit ? '#ffe2a8' : '#e9e6de', emissive: TH.lit ? '#ffc070' : '#000000', emissiveIntensity: TH.lit ? 1.2 : 0, roughness: 0.9 })
  const b = (pw, ph, pd, c, x, y, z, k) => box(g, pw, ph, pd, c, x, y, z, k)
  const body = b(w, h, d, wall, 0, h / 2, 0, wk)
  b(w + 0.24, 1.1, d + 0.24, pick(r, ['#9a948a', '#8a8278', '#a8a29a']), 0, 0.55, 0, 'stone') // the stone base
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b(0.34, h - 1.1, 0.34, trim, sx * (w / 2 + 0.02), (h + 1.1) / 2, sz * (F + 0.02)) // corner boards
  b(w + 0.3, 0.3, d + 0.3, trim, 0, h - 0.15, 0) // the frieze board under the eaves
  /** A window on the front: frame, sill, glass, a cross bar, and blinds pulled down part way (or not). */
  const win = (x, y, ww, hh) => {
    const fz = F + 0.08, t = 0.22
    b(ww + 2 * t, t, 0.2, trim, x, y + hh / 2 + t / 2, fz); b(ww + 2 * t, t, 0.2, trim, x, y - hh / 2 - t / 2, fz)
    b(t, hh, 0.2, trim, x - ww / 2 - t / 2, y, fz); b(t, hh, 0.2, trim, x + ww / 2 + t / 2, y, fz)
    b(ww + 0.9, 0.18, 0.5, trim, x, y - hh / 2 - t - 0.06, F + 0.25) // sill
    const gl = new T.Mesh(new T.PlaneGeometry(ww, hh), glassM); gl.position.set(x, y, F + 0.06); gl.userData.tex = 'none'; g.add(gl)
    const down = r() < 0.6 ? 0.35 + r() * 0.5 : 0; if (down) { const bl = new T.Mesh(new T.PlaneGeometry(ww, hh * down), blindsM); bl.position.set(x, y + hh / 2 - (hh * down) / 2, F + 0.14); bl.userData.tex = 'none'; g.add(bl) }
    b(0.12, hh, 0.1, trim, x, y, F + 0.24); b(ww, 0.12, 0.1, trim, x, y + (r() < 0.5 ? 0 : hh * 0.18), F + 0.24) // the bars (wall, glass, blinds and bars each 8+ cm apart: from far away 1 cm layers striped)
    if (r() < 0.35) for (const sx of [-1, 1]) b(0.7, hh + 0.3, 0.1, pick(r, ['#2f3440', '#3f5a7a', '#5a3d28', '#2e5a44']), x + sx * (ww / 2 + t + 0.4), y, F + 0.06) // shutters
  }
  const dx = (r() - 0.5) * (w - 7) * 0.6
  // the door: frame, a panelled door, a knob, a light beside it, and two steps
  b(3.0, 5.3, 0.22, trim, dx, 2.65 + 0.4, F + 0.08); const door = b(2.3, 4.7, 0.16, doorC, dx, 2.35 + 0.4, F + 0.16)
  for (const yy of [1.6, 3.6]) b(1.6, 1.3, 0.06, new T.Color(doorC).multiplyScalar(0.82).getStyle(), dx, yy + 0.4, F + 0.25)
  b(0.2, 0.2, 0.2, '#d9b54a', dx + 0.8, 2.6, F + 0.3)
  const lamp = new T.Mesh(new T.BoxGeometry(0.4, 0.6, 0.3), new T.MeshStandardMaterial({ color: '#fff4d6', emissive: '#ffd890', emissiveIntensity: TH.lit ? 2.2 : 0.2 })); lamp.position.set(dx + 2.1, 4.3, F + 0.25); lamp.userData.tex = 'none'; g.add(lamp)
  b(4.2, 0.4, 1.4, '#c9c4ba', dx, 0.2, F + 0.7, 'concrete'); b(4.2, 0.4, 0.9, '#c9c4ba', dx, 0.6, F + 0.45, 'concrete')
  for (const x of [-w / 2 + 2.6, w / 2 - 2.6]) if (Math.abs(x - dx) > 3.6) win(x, 3.2, 2.6, 2.6)
  if (h > 8) for (let x = -w / 2 + 2.4; x <= w / 2 - 2.4; x += Math.max(3.6, (w - 4.8) / Math.max(1, Math.round((w - 4.8) / 4)))) win(x, h - 2.6, 2.2, 2.2)
  // the roof: overhang, fascia boards and a gutter along the front, a downspout at the corner
  const side = r() < 0.6, rh = 2.6 + r() * 1.6, ov = 0.9, roofM = mat(roofC, 0.9)
  if (side) { // ridge along the street: the slope faces the camera
    const sh = new T.Shape([new T.Vector2(-F - ov, 0), new T.Vector2(F + ov, 0), new T.Vector2(0, rh)])
    const roof = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: w + 2 * ov, bevelEnabled: false }), roofM); roof.rotation.y = Math.PI / 2; roof.position.set(-w / 2 - ov, h, 0); roof.castShadow = true; roof.userData.tex = 'shingle'; g.add(roof)
    b(w + 2 * ov, 0.4, 0.16, trim, 0, h - 0.05, F + ov); b(w + 2 * ov, 0.32, 0.34, trim, 0, h - 0.34, F + ov + 0.2) // fascia + gutter
    for (const sx of [-1, 1]) { const gb = new T.Shape([new T.Vector2(-F - ov, 0), new T.Vector2(F + ov, 0), new T.Vector2(0, rh)]); const end = new T.Mesh(new T.ShapeGeometry(gb), mat(wall)); end.rotation.y = Math.PI / 2; end.position.set(sx * (w / 2), h, 0); end.scale.set(0.98, 0.98, 1); end.userData.tex = wk; g.add(end) }
  } else { // gable facing the street
    const sh = new T.Shape([new T.Vector2(-w / 2 - ov, 0), new T.Vector2(w / 2 + ov, 0), new T.Vector2(0, rh)])
    const roof = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: d + 2 * ov, bevelEnabled: false }), roofM); roof.position.set(0, h, -F - ov); roof.castShadow = true; roof.userData.tex = 'shingle'; g.add(roof)
    const gable = new T.Mesh(new T.ShapeGeometry(new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, rh * (w / 2) / (w / 2 + ov))])), mat(wall)); gable.position.set(0, h, F + 0.01); gable.userData.tex = wk; g.add(gable)
    const ang = Math.atan2(rh, w / 2 + ov), len = Math.hypot(rh, w / 2 + ov)
    for (const sx of [-1, 1]) { const fb = b(len, 0.4, 0.2, trim, sx * (w / 2 + ov) / 2, h + rh / 2, F + ov + 0.05); fb.rotation.z = -sx * ang }
    if (r() < 0.6) win(0, h + rh * 0.32, 1.6, 1.6)
  }
  const ds = b(0.3, h, 0.3, trim, (r() < 0.5 ? -1 : 1) * (w / 2 + 0.25), h / 2, F + 0.3); ds.castShadow = false // downspout
  b(1.4, 3.2, 1.4, pick(r, ['#8a5a48', '#7a6e66', '#9a4a3a']), w * 0.28, h + rh * 0.6, -1.2, 'brick') // chimney
  if (!o.noGarage && r() < 0.55) { const gx = (r() < 0.5 ? -1 : 1) * (w / 2 + 3.3); b(6.6, 5.2, 8, wall, gx, 2.6, -1, wk); b(7.4, 0.4, 8.8, roofC, gx, 5.3, -1, 'shingle'); b(5.4, 4, 0.2, trim, gx, 2.1, 3.06); for (let y = 0.6; y < 4; y += 0.8) b(5.4, 0.08, 0.26, '#d8d5cc', gx, y, 3.12); b(5.6, 0.3, 4, '#bdb8ae', gx, 0.05, 5, 'concrete') } // a garage + driveway
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) { const bs = new T.Mesh(new T.SphereGeometry(0.7 + r() * 0.5, 12, 10), mat(pick(r, ['#3f7a3a', '#4f8a3f', '#2f6a35']), 0.95)); bs.scale.y = 0.75; bs.position.set(-w / 2 + 1 + r() * (w - 2), 0.6, F + 1.2); if (Math.abs(bs.position.x - dx) < 2.8) continue; bs.castShadow = true; bs.userData.tex = 'grass'; g.add(bs) } // shrubs along the front
  return g
}

// ---------------------------------------------------------------- bits for varied streets
/** A small corner shop (front faces +z): brick, a big window, a striped awning, a sign board. */
function cornerShop(r, TH) {
  const g = new T.Group(), w = 16, h = 8, wall = pick(r, ['#b5543c', '#c9a46a', '#7a8f9c', '#e8d6b0']), aw = pick(r, ['#d8322c', '#2e9c6a', '#2f7de8', '#f2b233'])
  box(g, w, h, 12, wall, 0, h / 2, 0, 'brick'); box(g, w + 0.6, 0.6, 12.6, '#e8e4dc', 0, h + 0.3, 0, 'concrete')
  const gl = new T.Mesh(new T.PlaneGeometry(w - 6, 3.6), new T.MeshStandardMaterial({ color: '#bfe3ff', roughness: 0.1 })); gl.position.set(-1.5, 2.8, 6.02); gl.userData.tex = 'none'; g.add(gl)
  box(g, 2.4, 4.4, 0.2, '#2b2f38', w / 2 - 2.6, 2.2, 6.05)
  for (let i = 0; i < 8; i++) box(g, w / 8, 0.25, 2.4, i % 2 ? '#f4f4f4' : aw, -w / 2 + w / 16 + (i * w) / 8, 5.3, 7, 'fabric').rotation.x = -0.35
  box(g, w - 4, 1.6, 0.3, '#f4f4f4', 0, 6.9, 6.1); box(g, w - 4.6, 1.1, 0.32, aw, 0, 6.9, 6.12)
  return g
}
/** A pocket park on an empty lot: a lawn, a path, trees, a bench, flower beds. */
function pocketPark(r, TH, snowy) {
  const g = new T.Group(); box(g, 22, 0.08, 20, '#c9b48a', 0, 0.04, 0, 'sand').castShadow = false
  for (let i = 0; i < 3 + Math.floor(r() * 3); i++) { const a = r() * Math.PI * 2, d = 6 + r() * 3; g.add(snowy || r() < 0.3 ? pine(Math.sin(a) * d, Math.cos(a) * d, 0.9 + r() * 0.5, snowy) : tree(Math.sin(a) * d, Math.cos(a) * d, 0.7 + r() * 0.5, TH.leaf)) }
  const bench = new T.Group(); box(bench, 4, 0.3, 1.2, '#a07c56', 0, 1.2, 0, 'planks'); box(bench, 4, 1.2, 0.25, '#a07c56', 0, 1.9, -0.5, 'planks'); for (const x of [-1.6, 1.6]) box(bench, 0.25, 1.2, 1, '#3a3a40', x, 0.6, 0); bench.position.set(0, 0, 3); g.add(bench)
  for (const x of [-6, 6]) box(g, 3, 0.5, 3, '#7a4f2a', x, 0.25, -6, 'wood'); for (let i = 0; i < 10; i++) { const f = new T.Mesh(new T.SphereGeometry(0.28, 8, 6), mat(pick(r, ['#ff5fb0', '#ffd21f', '#ff7a3a', '#b06bff']))); f.position.set((i < 5 ? -6 : 6) + (r() - 0.5) * 2.2, 0.7, -6 + (r() - 0.5) * 2.2); g.add(f) }
  return g
}
/** A small playground: a red swing set and a yellow slide on bark. */
function playground(r) {
  const g = new T.Group(); box(g, 22, 0.1, 18, '#a8784a', 0, 0.05, 0, 'ground').castShadow = false
  for (const x of [-2.4, 2.4]) { box(g, 0.25, 6, 0.25, '#d8322c', x - 4, 3, 0.8).rotation.x = 0.26; box(g, 0.25, 6, 0.25, '#d8322c', x - 4, 3, -0.8).rotation.x = -0.26 } box(g, 5.2, 0.25, 0.25, '#d8322c', -4, 5.8, 0)
  for (const x of [-5.2, -2.8]) { box(g, 0.05, 4, 0.05, '#3a3a40', x, 3.8, 0); box(g, 1.1, 0.16, 0.6, '#2b2f38', x, 1.8, 0) }
  box(g, 2.4, 3.4, 2.4, '#2f7de8', 5, 1.7, -2); const sl = box(g, 1.8, 0.2, 6, '#f2b233', 5, 1.9, 2.4); sl.rotation.x = 0.5
  return g
}

// ---------------------------------------------------------------- town: a whole neighbourhood from a road plan
// City Atlas's method (town.js): a road network on a jittered grid, blocks between the roads, 1-3 whole blocks as
// parks, shops around busy junctions, houses on lots along every road facing it (dropped where they'd hit a road, a park
// or another lot, and sometimes left as an empty yard), trees over the rest. The main street is x 10.5 (road x 3.5..17.5,
// pavements x 0 and 21, the same heights as before: road top -0.2, pavement and lawns 0), and no cross street runs
// between z +46 and -32, so the shooting area at the start of the main street is the plain street scenes expect.
export function town(TH, seed, plan = {}) {
  const root = new T.Group(), r = rng(seed), P = planTown(seed, plan), snowy = TH === CITY_THEMES.snow, pines = r() < 0.35, gtex = snowy ? 'snow' : 'grass'
  const grass = new T.Mesh(new T.PlaneGeometry(1400, 1400), mat(TH.grass, 0.95)); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.42; grass.receiveShadow = true; grass.userData.tex = gtex; root.add(grass)
  const { nodes, edges } = P, H = HALF, Q = ROAD / 2, Y_ROAD = -0.2, Y_PAVE = 0
  // ---- the road geometry: every edge is a curve (straight, or bowed by the plan), sampled every 2 studs
  const curve = (e) => { const A = nodes[e.a], B = nodes[e.b], dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len, cx = (A.x + B.x) / 2 + nx * (e.bow ?? 0), cz = (A.z + B.z) / 2 + nz * (e.bow ?? 0)
    const at = (t) => [(1 - t) ** 2 * A.x + 2 * (1 - t) * t * cx + t * t * B.x, (1 - t) ** 2 * A.z + 2 * (1 - t) * t * cz + t * t * B.z]
    const n = Math.max(2, Math.ceil(len * 1.15 / 2)), pts = []; for (let i = 0; i <= n; i++) pts.push(at(i / n))
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    return { pts, cum, total: cum[cum.length - 1] } }
  const sample = (c, s) => { s = Math.max(0, Math.min(c.total, s)); let i = 1; while (i < c.cum.length - 1 && c.cum[i] < s) i++; const k = (s - c.cum[i - 1]) / Math.max(1e-6, c.cum[i] - c.cum[i - 1]), [x0, z0] = c.pts[i - 1], [x1, z1] = c.pts[i], tx = x1 - x0, tz = z1 - z0, tl = Math.hypot(tx, tz) || 1
    return { x: x0 + tx * k, z: z0 + tz * k, tx: tx / tl, tz: tz / tl, nx: -tz / tl, nz: tx / tl } }   // n: the left side of the direction A→B
  // plan.skip(x, z, radius, kind): where a street placed in this town (city.js) has its own things, nothing of the town goes
  // (kind 'road' for roads, else lots, parks, lamps, cars); plan.skipMain: that street is the main street (its line is not
  // drawn here, the cross streets stop at plan.mainHalf from it); plan.bare: no sky, horizon or main-street cars of its own
  const skip = plan.skip ?? (() => false), skipMain = !!plan.skipMain, onMain = (n) => Math.abs(n.x - P.main) < 0.01
  const blocked = (e) => { const c = curve(e); for (let i = 0; i < c.pts.length; i += 3) if (skip(c.pts[i][0], c.pts[i][1], Q, 'road')) return true; return false }
  const kept = edges.filter((e) => !(skipMain && e.main) && !blocked(e))
  const deg = nodes.map(() => 0); for (const e of kept) { deg[e.a]++; deg[e.b]++ }
  const inset = (id) => skipMain && onMain(nodes[id]) ? plan.mainHalf : deg[id] >= 2 ? Math.sqrt(H * H - Q * Q) + 0.01 : 0.01   // where a road's own strip starts: the junction polygon fills the rest
  const uvs = (g, kerb) => { const p = g.attributes.position, U = []; for (let i = 0; i < p.count; i++) kerb ? U.push(p.getX(i) + p.getZ(i), p.getY(i)) : U.push(p.getX(i), p.getZ(i)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); return g }   // world-projected texture coordinates for the built strips
  const C = kept.map((e) => ({ e, c: curve(e), s0: inset(e.a), s1: 0 })); for (const k of C) k.s1 = k.c.total - inset(k.e.b)
  // a flat strip along a curve from s0 to s1, between lateral offsets o0..o1, at height y (+ an optional vertical lip down to y - lip at o1)
  const strip = (k, o0, o1, y, color, tex, lip = 0) => { const Pp = [], I = []; let n = 0
    for (let s = k.s0; ; s = Math.min(k.s1, s + 2)) { const q = sample(k.c, s); for (const o of [o0, o1]) Pp.push(q.x + q.nx * o, y, q.z + q.nz * o); if (lip) Pp.push(q.x + q.nx * o1, y - lip, q.z + q.nz * o1); const w = lip ? 3 : 2
      if (n) { const a = (n - 1) * w, b = n * w; I.push(a, b, a + 1, a + 1, b, b + 1); if (lip) I.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2) } n++; if (s >= k.s1) break }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(Pp, 3)); g.setIndex(I); g.computeVertexNormals(); uvs(g); const m = new T.Mesh(g, mat(color, 0.9)); m.material.side = T.DoubleSide; m.receiveShadow = true; m.userData.tex = tex; m.userData.uvStuds = true; root.add(m); return m }
  for (const k of C) { if (k.s1 - k.s0 < 1) continue
    strip(k, -Q, Q, Y_ROAD, TH.road, 'asphalt')
    for (const sd of [-1, 1]) strip(k, sd * Q, sd * H, Y_PAVE, TH.pave, 'tiles', 0.42)   // pavements: the kerb face toward the road is drawn by the lip of the outer edge on the far side
    for (const sd of [-1, 1]) { const Pp = [], I = []; let n = 0; for (let s = k.s0; ; s = Math.min(k.s1, s + 2)) { const q = sample(k.c, s); Pp.push(q.x + q.nx * sd * Q, Y_PAVE, q.z + q.nz * sd * Q, q.x + q.nx * sd * Q, Y_ROAD, q.z + q.nz * sd * Q); if (n) I.push((n - 1) * 2, n * 2, (n - 1) * 2 + 1, (n - 1) * 2 + 1, n * 2, n * 2 + 1); n++; if (s >= k.s1) break } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(Pp, 3)); g.setIndex(I); g.computeVertexNormals(); uvs(g, true); const m = new T.Mesh(g, mat('#b8bec6', 0.8)); m.material.side = T.DoubleSide; m.userData.tex = 'concrete'; m.userData.uvStuds = true; root.add(m) }   // the kerb
    for (let s = k.s0 + 6; s < k.s1 - 4; s += 9) { const q = sample(k.c, s), d = box(root, 0.3, 0.04, 4, '#f4f4f0', q.x, Y_ROAD + 0.02, q.z); d.rotation.y = Math.atan2(q.tx, q.tz); d.castShadow = false } }   // centre dashes
  // junctions: the asphalt between the ends of the roads meeting there (no overlaps), pavement corners between them, zebras
  const ends = nodes.map(() => []); for (const k of C) { const qa = sample(k.c, k.s0), qb = sample(k.c, k.s1); ends[k.e.a].push({ q: qa, out: [qa.tx, qa.tz], k }); ends[k.e.b].push({ q: qb, out: [-qb.tx, -qb.tz], k }) }
  const poly = (pts, y, color, tex) => { if (pts.length < 3) return; const Pp = [], I = [], cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length; Pp.push(cx, y, cz); for (const p of pts) Pp.push(p[0], y, p[1]); for (let i = 0; i < pts.length; i++) I.push(0, 1 + i, 1 + ((i + 1) % pts.length)); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(Pp, 3)); g.setIndex(I); g.computeVertexNormals(); uvs(g); const m = new T.Mesh(g, mat(color, 0.9)); m.material.side = T.DoubleSide; m.receiveShadow = true; m.userData.tex = tex; m.userData.uvStuds = true; root.add(m) }
  nodes.forEach((n, id) => { const E = ends[id]; if (!E.length || (skipMain && onMain(n))) return
    const side = (en, o) => { const [ox, oz] = en.out, lx = -oz, lz = ox; return [en.q.x + lx * o, en.q.z + lz * o] }   // left of the outward direction
    E.sort((a, b) => Math.atan2(a.out[1], a.out[0]) - Math.atan2(b.out[1], b.out[0]))
    if (E.length === 1) { const en = E[0], a0 = Math.atan2(-en.out[1], -en.out[0]), arc = []; for (let i = 0; i <= 10; i++) { const a = a0 - Math.PI / 2 + (i / 10) * Math.PI; arc.push([en.q.x + Math.cos(a) * Q, en.q.z + Math.sin(a) * Q]) } poly([side(en, -Q), ...arc.reverse(), side(en, Q)], Y_ROAD, TH.road, 'asphalt'); return }   // a dead end: a round turning head
    const pts = []; for (const en of E) { pts.push(side(en, -Q), side(en, Q)) } poly(pts, Y_ROAD, TH.road, 'asphalt')
    for (let i = 0; i < E.length; i++) { const a = E[i], b = E[(i + 1) % E.length]; poly([side(a, Q), side(a, H), side(b, -H), side(b, -Q)], Y_PAVE, TH.pave, 'tiles') }   // the pavement corner between two roads
    if (E.length >= 3) for (const en of E) for (let j = -4; j <= 4; j++) { const [x, z] = side(en, j * 2.1), d = box(root, 1.4, 0.04, 4.4, '#f4f4f0', x + en.out[0] * 2.4, Y_ROAD + 0.03, z + en.out[1] * 2.4); d.rotation.y = Math.atan2(en.out[0], en.out[1]); d.castShadow = false } })
  // ---- what stands near the roads: distance from a point to the nearest road centre line
  const segs = []; for (const k of C) for (let i = 1; i < k.c.pts.length; i++) segs.push([...k.c.pts[i - 1], ...k.c.pts[i]])
  const roadDist = (x, z) => { let best = 1e9; for (const [ax, az, bx, bz] of segs) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)) : 0, d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d } return best }
  const lots = [], keep = []   // lots: [x, z, radius]
  const free = (x, z, rad, road = H + 1) => roadDist(x, z) > road + rad && !lots.some(([lx, lz, lr]) => Math.hypot(x - lx, z - lz) < rad + lr) && !keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < rad + kr)
  const districts = nodes.filter((n, id) => deg[id] >= 3 && n.z < -32).sort(() => r() - 0.5).slice(0, 1 + Math.floor(r() * 2)).map((n) => ({ x: n.x, z: n.z, rad: 40 + r() * 30 }))
  // ---- lots along every road, both sides, facing it (curved roads too)
  for (const k of C.slice().sort(() => r() - 0.5)) for (const sd of [-1, 1]) {
    for (let s = k.s0 + 4 + r() * 4; s < k.s1 - 8;) {
      const q0 = sample(k.c, s), near = k.e.main && q0.z > -32 && q0.z < 46
      const lotW = 17 + Math.floor(r() * (near ? 6 : 9)), q = sample(k.c, s + lotW / 2); s += lotW
      if (!near && r() > 0.9) continue   // an empty yard now and then (the gap fill below plants it)
      const back = near ? 11 + r() * 3 : 10 + r() * 8, off = H + back, px = q.x + q.nx * sd * off, pz = q.z + q.nz * sd * off, rad = Math.max(lotW, 15) * 0.5
      if (!free(px, pz, rad * 0.85, H + 2) || skip(px, pz, rad)) continue
      lots.push([px, pz, rad])
      const yaw = Math.atan2(-q.nx * sd, -q.nz * sd)   // the front (+z) faces the road
      const shop = !near && districts.some((d) => Math.hypot(d.x - px, d.z - pz) < d.rad)
      let b
      if (shop) b = cornerShop(r, TH)
      else { const style = near ? 'normal' : pick(r, ['normal', 'normal', 'ranch', 'tall', 'cottage', 'normal'])
        const ho = style === 'ranch' ? { h: 6.5, w: Math.min(lotW - 3, 18) } : style === 'tall' ? { h: 12.5, w: 11 } : style === 'cottage' ? { h: 7, w: 10, roof: pick(r, ['#2fb6d8', '#34c3c8', '#3fa9e0']), wall: pick(r, ['#f3f0c8', '#d9f2e6', '#ffe0ec', '#e7f0ff']) } : { h: pick(r, [7.5, 9, 11, 12]), w: Math.min(lotW - 3, 11 + Math.floor(r() * 4)) }
        b = home(r, TH, { ...ho, noGarage: lotW < 22 }) }
      const fx = Math.sin(yaw), fz = Math.cos(yaw), toward = (d) => [px + fx * d, pz + fz * d]
      const pad = box(root, lotW - 1, 0.4, back + 18, TH.grass, ...(() => { const [cx, cz] = toward(back / 2 - 9 + 0.5); return [cx, -0.22, cz] })(), gtex); pad.rotation.y = yaw; pad.castShadow = false   // the lot's own raised lawn
      b.position.set(px, 0, pz); b.rotation.y = yaw + (near || shop ? 0 : (r() - 0.5) * 0.06); root.add(b)
      if (!shop) {   // the back yard: a tree, sometimes a shed or a pool
        const [bx, bz] = toward(-14), k2 = r()
        if (k2 < 0.55) root.add(snowy || pines ? pine(bx + (r() - 0.5) * 8, bz, 1 + r() * 0.5, snowy) : tree(bx + (r() - 0.5) * 8, bz, 0.8 + r() * 0.5, TH.leaf))
        else if (k2 < 0.7) { const sh = new T.Group(); box(sh, 5, 4, 4, pick(r, ['#a07c56', '#d8d2c4', '#8aa0b0']), 0, 2, 0, 'planks'); box(sh, 5.6, 0.4, 4.6, '#5a4a48', 0, 4.2, 0, 'shingle'); sh.position.set(bx, 0, bz); sh.rotation.y = yaw; root.add(sh) }
        else if (k2 < 0.82 && !snowy) { const pool = new T.Group(); box(pool, 9, 0.3, 6, '#e8e4dc', 0, 0.15, 0, 'tiles'); const wv = new T.Mesh(new T.PlaneGeometry(7.6, 4.6), new T.MeshStandardMaterial({ color: '#3fc6e8', roughness: 0.1 })); wv.rotation.x = -Math.PI / 2; wv.position.y = 0.32; wv.userData.tex = 'none'; pool.add(wv); pool.position.set(bx, 0, bz); pool.rotation.y = yaw; root.add(pool) }
        // the walk to the door, a mailbox, a hedge or a tree in front, sometimes a driveway with the car
        { const [wx, wz] = toward((back - 4) / 2 + 4.5), w = box(root, 3.2, 0.06, back - 6, TH.pave, wx, 0.01, wz, 'cobble'); w.rotation.y = yaw; w.castShadow = false }
        const L = [Math.cos(yaw), -Math.sin(yaw)]   // along the road
        if (r() < 0.7) { const [mx, mz] = toward(back - 0.8); const mb = new T.Group(); box(mb, 0.2, 1.8, 0.2, '#6b4a34', 0, 0.9, 0); box(mb, 0.6, 0.5, 1, pick(r, ['#d8433b', '#2f7de8', '#f4f1e8']), 0, 2, 0); mb.position.set(mx + L[0] * 3, 0, mz + L[1] * 3); root.add(mb) }
        if (r() < 0.3) { const [hx, hz] = toward(back - 1.6), sg = r() < 0.5 ? -1 : 1, hd = box(root, lotW - 8, 1.6, 1.4, '#3d6b34', hx + L[0] * sg * 4, 0.8, hz + L[1] * sg * 4, 'leafygrass'); hd.rotation.y = yaw }
        if (r() < 0.6) { const d0 = (r() < 0.5 ? -1 : 1) * (lotW / 2 - 2.5), [tx, tz] = toward(back - 4); root.add(snowy || pines ? pine(tx + L[0] * d0, tz + L[1] * d0, 0.9 + r() * 0.4, snowy) : tree(tx + L[0] * d0, tz + L[1] * d0, 0.6 + r() * 0.5, TH.leaf)) }
        if (!near && lotW >= 22 && back >= 15.5 && r() < 0.45) { const d0 = (r() < 0.5 ? -1 : 1) * (lotW / 2 - 3.5), [dx0, dz0] = toward((back - 4) / 2 + 4.5), dx = dx0 + L[0] * d0, dz = dz0 + L[1] * d0
          const dw = box(root, 4.6, 0.06, back - 6, '#b9b4ac', dx, 0.02, dz, 'concrete'); dw.rotation.y = yaw; dw.castShadow = false
          const car = vehicle(pick(r, ['sedan', 'hatch', 'pickup', 'van']), pick(r, ['#d8433b', '#2f7de8', '#f2b233', '#f4f4f4', '#2b2f38', '#2e9c6a'])); car.position.set(dx - fx * ((back - 6) / 2 - 3.5), 0, dz - fz * ((back - 6) / 2 - 3.5)); car.rotation.y = yaw; root.add(car) } }
    }
  }
  // ---- no bare land: parks in the biggest empty places, then trees, gardens and little things over every other gap
  const xs = nodes.map((n) => n.x), zs = nodes.map((n) => n.z), X0 = Math.min(...xs) - H, X1 = Math.max(...xs) + H, Z0 = Math.min(...zs) - H, Z1 = Math.max(...zs) + H
  const spots = []; for (let x = X0 + 10; x < X1 - 10; x += 17) for (let z = Z0 + 10; z < Z1 - 10; z += 17) { const d = roadDist(x, z); if (d > H + 14 && free(x, z, 12) && !skip(x, z, 12)) spots.push([x, z, d]) }
  spots.sort((a, b) => b[2] - a[2]); let parks = 0
  for (const [x, z, d] of spots) { if (parks >= 2 + Math.floor(r() * 3) || d < H + 24 || !free(x, z, 14)) continue; parks++; keep.push([x, z, 16])
    const g = pick(r, ['playground', 'pond', 'park', 'playground', 'field', 'landmark', 'landmark']), yaw = r() * Math.PI * 2
    if (g === 'landmark') { const lm = pick(r, [clockTower, gazebo, statue, waterTower])(r); lm.position.set(x, 0, z); lm.rotation.y = yaw; root.add(lm); const pv = box(root, 24, 0.12, 24, TH.pave, x, -0.26, z, 'cobble'); pv.castShadow = false; continue }
    if (g === 'playground' && !snowy) { const pg = playground(r); pg.position.set(x, 0, z); pg.rotation.y = yaw; root.add(pg) }
    else if (g === 'pond') { const pond = new T.Mesh(new T.CircleGeometry(9 + r() * 4, 32), new T.MeshStandardMaterial({ color: snowy ? '#cfe8ff' : '#3fb6e8', roughness: 0.15 })); pond.rotation.x = -Math.PI / 2; pond.position.set(x, -0.3, z); pond.userData.tex = 'none'; root.add(pond); for (let i = 0; i < 4; i++) { const a = r() * 6.28; root.add(tree(x + Math.cos(a) * 15, z + Math.sin(a) * 15, 0.7 + r() * 0.4, TH.leaf)) } }
    else if (g === 'field' && !snowy) { const f = box(root, 26, 0.06, 18, '#5aa846', x, -0.38, z, 'grass'); f.rotation.y = yaw; f.castShadow = false; for (const sd of [-1, 1]) { const gl = new T.Group(); for (const gx of [-3, 3]) box(gl, 0.3, 3, 0.3, '#ffffff', gx, 1.5, 0); box(gl, 6.3, 0.3, 0.3, '#ffffff', 0, 3, 0); gl.position.set(x + Math.sin(yaw) * sd * 12, 0, z + Math.cos(yaw) * sd * 12); gl.rotation.y = yaw; root.add(gl) } }
    else { const pk = pocketPark(r, TH, snowy); pk.position.set(x, 0, z); pk.rotation.y = yaw; root.add(pk) } }
  for (const [x, z] of spots) { if (!free(x, z, 5)) continue; const k2 = r(); keep.push([x, z, 5])
    if (k2 < 0.18) continue   // some open lawn stays
    if (k2 < 0.62) root.add(snowy || pines || r() < 0.3 ? pine(x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, 1 + r() * 0.5, snowy) : tree(x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, 0.8 + r() * 0.6, TH.leaf))
    else if (k2 < 0.8) { for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.SphereGeometry(1 + r() * 0.8, 10, 8), mat(i % 2 ? TH.leaf : '#3f7d38', 0.9)); b.scale.y = 0.7; b.position.set(x + (r() - 0.5) * 7, 0.2, z + (r() - 0.5) * 7); b.castShadow = true; b.userData.tex = 'leafygrass'; root.add(b) } }
    else if (k2 < 0.9 && !snowy) { const bed = box(root, 6, 0.4, 3, '#7a4f2a', x, -0.2, z, 'wood'); bed.rotation.y = r() * 3; for (let i = 0; i < 6; i++) { const f = new T.Mesh(new T.SphereGeometry(0.35, 8, 6), mat(pick(r, ['#ff5fb0', '#ffd21f', '#ff7a3a', '#b06bff', '#f4f4f4']))); f.position.set(x + (r() - 0.5) * 4.5, 0.25, z + (r() - 0.5) * 2); root.add(f) } }
    else { const bench = new T.Group(); box(bench, 4, 0.3, 1.2, '#a07c56', 0, 1.2, 0, 'planks'); box(bench, 4, 1.2, 0.25, '#a07c56', 0, 1.9, -0.5, 'planks'); for (const bx of [-1.6, 1.6]) box(bench, 0.25, 1.2, 1, '#3a3a40', bx, 0.6, 0); bench.position.set(x, -0.4, z); bench.rotation.y = r() * 6; root.add(bench) } }
  // ---- street lamps and parked cars along the roads (cars only off the main street, which keeps its own)
  for (const k of C) { for (let s = k.s0 + 8; s < k.s1 - 4; s += 34) { const q = sample(k.c, s); if (skip(q.x + q.nx * (Q + 5.6), q.z + q.nz * (Q + 5.6), 1)) continue; const l = new T.Group(); box(l, 0.3, 8, 0.3, '#2b2f38', 0, 4, 0); box(l, 1.6, 0.2, 0.2, '#2b2f38', 0.7, 8, 0); const hd = new T.Mesh(new T.BoxGeometry(0.8, 0.26, 0.5), new T.MeshStandardMaterial({ color: '#fff4c8', emissive: '#ffe08a', emissiveIntensity: TH.lit ? 2.4 : 0.2 })); hd.position.set(1.3, 7.8, 0); hd.userData.tex = 'none'; l.add(hd)
      l.position.set(q.x + q.nx * (Q + 5.6), 0, q.z + q.nz * (Q + 5.6)); l.rotation.y = Math.atan2(q.nx, q.nz) + Math.PI / 2; root.add(l) }
    if (!k.e.main) for (let s = k.s0 + 10; s < k.s1 - 10; s += 24 + r() * 30) if (r() < 0.45) { const q = sample(k.c, s), sd = r() < 0.5 ? -1 : 1; if (skip(q.x + q.nx * sd * 6.2, q.z + q.nz * sd * 6.2, 4)) continue; const c = vehicle(pick(r, ['sedan', 'hatch', 'van', 'pickup', 'taxi']), pick(r, ['#d8433b', '#2f7de8', '#f2b233', '#f4f4f4', '#2b2f38', '#2e9c6a', '#7d5bd6']))
      c.position.set(q.x + q.nx * sd * 6.2, -0.2, q.z + q.nz * sd * 6.2); c.rotation.y = Math.atan2(q.tx, q.tz) + (sd > 0 ? Math.PI : 0); c.userData.parked = true; root.add(c) } }
  root.userData.plan = P
  if (plan.bare) return root
  traffic(root, r, [[4.3, -14 - r() * 6, 0], [16.7, -6 - r() * 6, Math.PI], [4.3, 28, 0], [16.7, 34, Math.PI]], 1 + Math.floor(r() * 3))   // parked on the main street: lanes x 4.3 and 16.7 (a driven car takes the middle, x 10.5)
  backdrop(root, r, TH, Math.max(...[[X0, Z0], [X0, Z1], [X1, Z0], [X1, Z1]].map(([x, z]) => Math.hypot(x - 10, z + 50))) + 18, snowy)   // the fir ring and the mountains sit outside the whole town
  clouds(root, r)
  return root
}

// ---------------------------------------------------------------- suburb: a quiet street of family homes with lawns
// Same layout as the city so shots carry over: the near pavement is x -3.5..3.5, the road x 3.5..17.5 (y -0.2), the
// street runs z +40..-150. Lawns start at x -3.6 (walkable, y 0) and the homes sit 10 studs back, so the sky is wide open.
function suburb(TH, seed) {
  if (globalThis.FK_TOWN !== false) return town(TH, seed)
  const root = new T.Group(), r = rng(seed), L = 200, zc = -55, snowy = TH === CITY_THEMES.snow, pines = r() < 0.35, paths = []
  // Street layout, different per seed (its own numbers): side streets crossing further down, lots of different widths and
  // setbacks, house kinds, townhouse rows, parks and playgrounds, driveways with cars, a corner shop. The shooting area
  // near the start (z +30..-15) keeps the standard street, so scenes and their coordinates still work.
  const Lr = rng(seed * 7919 + 104729), cross = []; for (let i = 0; i < 6; i++) Lr()   // warmed up: the first draws of this generator barely change between nearby seeds
  { const n = 0; let z0 = -44 - Lr() * 26; for (let i = 0; i < n; i++) { cross.push({ z: z0, side: pick(Lr, [0, 1, -1]) }); z0 -= 40 + Lr() * 26 } }
  const crossAt = (side, z, pad = 0) => cross.find((c) => (c.side === 0 || c.side === side) && Math.abs(z - c.z) < 10.5 + pad)
  const grass = new T.Mesh(new T.PlaneGeometry(900, 900), mat(TH.grass, 0.95)); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.5; grass.receiveShadow = true; grass.userData.tex = snowy ? 'snow' : 'grass'; root.add(grass)
  for (const [side, x, w] of [[1, -103.5, 200], [-1, 124.5, 200]]) {   // the lawns: slabs level with the pavement, cut where a side street runs
    let top = zc + (L + 60) / 2; const bottom = zc - (L + 60) / 2, cuts = cross.filter((c) => c.side === 0 || c.side === side).map((c) => c.z).sort((a, b) => b - a)
    for (const cz of [...cuts, null]) { const end = cz === null ? bottom : cz + 10.5; if (top - end > 0.5) box(root, w, 0.4, top - end, TH.grass, x, -0.22, (top + end) / 2, snowy ? 'snow' : 'grass').castShadow = false; if (cz !== null) top = cz - 10.5 } }
  box(root, 14, 0.2, L, TH.road, 10.5, -0.3, zc, 'asphalt').castShadow = false
  for (const x of [0, 21]) box(root, 7, 0.4, L, TH.pave, x, -0.2, zc, 'tiles').castShadow = false
  for (let z = 30; z > -150; z -= 9) box(root, 0.3, 0.04, 4, '#f4f4f0', 10.5, -0.18, z).castShadow = false
  for (const c of cross) for (const sd of c.side === 0 ? [1, -1] : [c.side]) {   // a side street: road, pavements, centre dashes, a crossing, a stop sign
    const x0 = sd === 1 ? -3.5 : 24.5, len = 170, xm = x0 - (sd * len) / 2
    box(root, len, 0.2, 14, TH.road, xm, -0.3, c.z, 'asphalt').castShadow = false
    for (const dz of [-10.5, 10.5]) box(root, len, 0.4, 7, TH.pave, xm, -0.2, c.z + dz, 'tiles').castShadow = false
    for (let k = 8; k < len; k += 9) box(root, 4, 0.04, 0.3, '#f4f4f0', x0 - sd * k, -0.18, c.z).castShadow = false
    for (let i = 0; i < 7; i++) box(root, 4.4, 0.04, 1.2, '#f4f4f0', x0 - sd * 3.4, -0.18, c.z - 5.6 + i * 1.86).castShadow = false
    const st = new T.Group(); box(st, 0.22, 5.2, 0.22, '#8d93a3', 0, 2.6, 0); const sg = new T.Mesh(new T.CylinderGeometry(0.95, 0.95, 0.14, 8), mat('#d8322c')); sg.rotation.x = Math.PI / 2; sg.rotation.y = Math.PI / 8; sg.position.y = 5.4; sg.castShadow = true; st.add(sg)
    st.position.set(x0 + sd * 1.6, 0, c.z + 8.6); st.rotation.y = sd * Math.PI / 2; root.add(st)
    paths.push([Math.min(x0, x0 - sd * len), Math.max(x0, x0 - sd * len), c.z - 14.5, c.z + 14.5])
  }
  for (const [side, x0] of [[1, -3.6], [-1, 24.6]]) {
    let z = 30 - r() * 8, shopDone = false
    while (z > -150) {
      const hid = OPTS.houses?.length ? pick(r, OPTS.houses) : null, hs = hid ? modelInfo(hid).size_m ?? { x: 10, z: 10 } : null // a Polyfork house the story picked, or our own
      const near = z > -18, kind = hid || near ? 'house' : (() => { const k = Lr(); return k < 0.1 ? 'park' : k < 0.16 && !snowy ? 'playground' : k < 0.27 ? 'row' : 'house' })()
      const lot = hid ? Math.max(17, hs.x * STUDS_PER_M + 5) : kind === 'row' ? 31 : kind === 'park' || kind === 'playground' ? 24 + Math.floor(Lr() * 6) : near ? 17 + Math.floor(r() * 6) : 15 + Math.floor(Lr() * 13), cz = z - lot / 2
      const cr = crossAt(side, cz, lot / 2)
      if (cr) {   // a side street runs here: a corner shop on the first lot past it, nothing on the street itself
        if (!shopDone && cz > cr.z) { shopDone = true; const shop = cornerShop(Lr, TH); shop.position.set(x0 - side * 9, 0, cr.z + 22); shop.rotation.y = (side * Math.PI) / 2; root.add(shop); paths.push([x0 - 18, x0 + 18, cr.z + 13, cr.z + 31]) }
        z = Math.min(z - 4, cr.z - 10.5 - 1); continue }
      if (kind === 'park' || kind === 'playground') { root.add(kind === 'park' ? pocketPark(Lr, TH, snowy) : playground(Lr)); const pk = root.children[root.children.length - 1]; pk.position.set(x0 - side * 12, 0, cz); pk.rotation.y = (side * Math.PI) / 2; paths.push([x0 - 22, x0 + 22, cz - lot / 2, cz + lot / 2]); z -= lot; continue }
      const back = hid ? hs.z * STUDS_PER_M / 2 + 7 + r() * 2 : near ? 11 + r() * 3 : 9 + Lr() * 9, hx = x0 - side * back
      if (kind === 'row') {   // townhouses: three narrow homes wall to wall, each its own colour
        for (const k of [-1, 0, 1]) { const th = home(Lr, TH, { w: 9.6, h: pick(Lr, [9, 11, 12]), noGarage: true }); th.position.set(hx, 0, cz + k * 9.8); th.rotation.y = (side * Math.PI) / 2; root.add(th) }
        paths.push([Math.min(hx, x0) - 6, Math.max(hx, x0) + 6, cz - 15, cz + 15]); z -= lot; continue }
      const style = near ? null : pick(Lr, ['normal', 'normal', 'ranch', 'tall', 'cottage'])
      const ho = style === 'ranch' ? { h: 6.5, w: Math.min(lot - 3, 18 + Math.floor(Lr() * 3)) } : style === 'tall' ? { h: 12.5, w: 11 } : style === 'cottage' ? { h: 7, w: 10, roof: pick(Lr, ['#2fb6d8', '#34c3c8', '#3fa9e0']), wall: pick(Lr, ['#f3f0c8', '#d9f2e6', '#ffe0ec', '#e7f0ff']) } : { h: pick(r, [7.5, 9, 11, 12, 12]), w: Math.min(lot - 3, 11 + Math.floor(r() * 4)) }
      const h = hid ? model(hid, { night: !!TH.lit }) : home(r, TH, ho); h.position.set(hx, 0, cz); h.rotation.y = (side * Math.PI) / 2 + (near ? 0 : (Lr() - 0.5) * 0.09); root.add(h)
      if (!near && !hid && Lr() < 0.32) {   // a driveway with the family car
        const dz = cz + (lot / 2 - 3.6) * (Lr() < 0.5 ? 1 : -1); box(root, Math.abs(hx - x0) - 4, 0.06, 4.6, '#b9b4ac', (hx + x0) / 2 + side * 2, 0.03, dz, 'concrete').castShadow = false
        const car = vehicle(pick(Lr, ['sedan', 'hatch', 'pickup', 'van']), pick(Lr, ['#d8433b', '#2f7de8', '#f2b233', '#f4f4f4', '#2b2f38', '#2e9c6a'])); car.position.set(x0 - side * 6.2, 0, dz); car.rotation.y = side * Math.PI / 2; root.add(car); paths.push([Math.min(x0, x0 - side * 10), Math.max(x0, x0 - side * 10), dz - 3, dz + 3]) }
      const pz = cz + (r() - 0.5) * 6; paths.push([Math.min(hx, x0), Math.max(hx, x0), pz - 2.2, pz + 2.2], [hx - 9, hx + 9, cz - 9, cz + 9]); box(root, Math.abs(hx - x0) - 4, 0.06, 3.2, TH.pave, (hx + x0) / 2 + side * 2, 0.03, pz, 'cobble').castShadow = false // the path to the door
      const deco = r()
      if (deco < 0.45) for (let k = 0; k < lot - 6; k += 0.9) { if (Math.abs(k - lot / 2 + 3) < 2.4) continue; box(root, 0.16, 1.5, 0.5, '#f4f1e8', x0 - side * 0.5, 0.75, z - 3 - k) } // a picket fence
      else if (deco < 0.75) box(root, 1.4, 1.6, lot - 9, globalThis.FK_TREES ? '#3d6b34' : TH.leaf, x0 - side * 1.2, 0.8, cz + 5, 'grass') // a hedge
      for (let k = 0; k < 1 + Math.floor(r() * 2); k++) { const tx = x0 - side * (4 + r() * 3), tz = z - 2 - r() * (lot - 4); if (Math.abs(tz - pz) > 3) root.add(snowy || pines ? pine(tx, tz, 0.9 + r() * 0.5, snowy) : tree(tx, tz, 0.6 + r() * 0.5, TH.leaf)) }
      if (r() < 0.6) for (let k = 0; k < 3; k++) { const bs = new T.Mesh(new T.SphereGeometry(0.9 + r() * 0.5, 12, 10), mat(TH.leaf, 0.9)); bs.scale.y = 0.75; bs.position.set(hx + side * 5.6, 0.7, cz - 3 + k * 2.4); bs.castShadow = true; root.add(bs) } // bushes under the windows
      if (r() < 0.6) { const mb = new T.Group(); box(mb, 0.2, 1.8, 0.2, '#6b4a34', 0, 0.9, 0); box(mb, 0.6, 0.5, 1, pick(r, ['#d8433b', '#2f7de8', '#f4f1e8']), 0, 2, 0); mb.position.set(x0 - side * 0.7, 0, z - lot + 4); root.add(mb) }
      z -= lot
    }
  }
  for (let z = 6; z > -140; z -= 44) { const p = new T.Group(); box(p, 0.5, 13, 0.5, '#6b4a34', 0, 6.5, 0); box(p, 3.6, 0.3, 0.3, '#6b4a34', 0, 12, 0); p.position.set(18.6, 0, z); root.add(p); const wire = box(root, 0.06, 0.06, 44, '#22242c', 17.2, 11.8, z - 22); wire.castShadow = false; const w2 = box(root, 0.06, 0.06, 44, '#22242c', 20, 11.8, z - 22); w2.castShadow = false } // power poles and wires on the far side
  for (let z = 22; z > -140; z -= 30) { const l = new T.Group(); box(l, 0.3, 8, 0.3, '#2b2f38', 0, 4, 0); box(l, 1.6, 0.2, 0.2, '#2b2f38', 0.7, 8, 0); const hd = new T.Mesh(new T.BoxGeometry(0.8, 0.26, 0.5), new T.MeshStandardMaterial({ color: '#fff4c8', emissive: '#ffd890', emissiveIntensity: TH.lit ? 2.4 : 0 })); hd.position.set(1.4, 7.84, 0); l.add(hd); l.position.set(3.1, 0, z); root.add(l) } // street lamps on the kerb
  for (const zz of [-10, -70, -120]) for (let i = 0; i < 7; i++) box(root, 1.2, 0.04, 4.4, '#f4f4f0', 4.9 + i * 1.86, -0.18, zz).castShadow = false // crossings
  if (!globalThis.FK_TREES) box(root, 60, 30, 4, pick(r, TH.walls), 10, 15, -152, 'brick'); backdrop(root, r, TH, 62, snowy)
  traffic(root, r, [[5.3, -24 - r() * 8, 0], [5.3, -52 - r() * 8, 0], [5.3, -84 - r() * 8, 0], [15.7, -20 - r() * 8, Math.PI], [15.7, -36 - r() * 8, Math.PI], [15.7, -70 - r() * 8, Math.PI], [5.3, -110 - r() * 10, 0], [5.3, -126, 0], [15.7, -100 - r() * 8, Math.PI]], 4 + Math.floor(r() * 4), ['sedan', 'sedan', 'hatch', 'pickup', 'van', 'taxi', 'police', 'icecream', 'bus'])
  // street things, different on every street: a hydrant, a bus stop, a hoop, a swing, bins
  const things = { hydrant: () => { const g = new T.Group(); box(g, 0.6, 1.2, 0.6, '#d8322c', 0, 0.6, 0); box(g, 1, 0.3, 0.3, '#d8322c', 0, 0.8, 0); box(g, 0.7, 0.2, 0.7, '#a8231c', 0, 1.3, 0); return g },
    busstop: () => { const g = new T.Group(); for (const x of [-1.6, 1.6]) box(g, 0.2, 4.6, 0.2, '#3a3a40', x, 2.3, 0); box(g, 3.8, 0.2, 1.8, '#2f7de8', 0, 4.7, 0.5); box(g, 3.4, 2.6, 0.1, '#bfe3ff', 0, 2.8, -0.1); box(g, 3, 0.2, 0.8, '#a07c56', 0, 1.3, 0.4); const sg = words('BUS', 1.4, 0.8, '#2f7de8', '#ffffff'); sg.position.set(0, 5.4, 0.5); g.add(sg); return g },
    hoop: () => { const g = new T.Group(); box(g, 0.3, 7, 0.3, '#3a3a40', 0, 3.5, 0); box(g, 2.6, 1.8, 0.14, '#f4f1e8', 0, 7.2, 0.4); const rg = new T.Mesh(new T.TorusGeometry(0.6, 0.06, 8, 20), mat('#e2574c')); rg.rotation.x = Math.PI / 2; rg.position.set(0, 6.6, 1.1); g.add(rg); return g },
    swing: () => { const g = new T.Group(); for (const x of [-2.2, 2.2]) { box(g, 0.25, 6, 0.25, '#d8322c', x, 3, 0.8).rotation.x = 0.26; box(g, 0.25, 6, 0.25, '#d8322c', x, 3, -0.8).rotation.x = -0.26 } box(g, 4.8, 0.25, 0.25, '#d8322c', 0, 5.8, 0); for (const x of [-1, 1]) { box(g, 0.06, 4, 0.06, '#3a3a40', x - 0.4, 3.8, 0); box(g, 0.06, 4, 0.06, '#3a3a40', x + 0.4, 3.8, 0); box(g, 1, 0.14, 0.5, '#2f7de8', x, 1.8, 0) } return g },
    bins: () => { const g = new T.Group(); for (const [x, c] of [[-0.7, '#2e9c6a'], [0.7, '#2f7de8']]) { box(g, 1, 1.9, 1, c, x, 0.95, 0); box(g, 1.1, 0.16, 1.1, '#22242c', x, 1.98, 0) } return g } }
  const names = Object.keys(things).sort(() => r() - 0.5).slice(0, 2 + Math.floor(r() * 3))
  names.forEach((nm, i) => { const g = things[nm](), far = nm === 'swing' || nm === 'hoop'; g.position.set(far ? -9 - r() * 4 : nm === 'busstop' ? 22.6 : -2.6, 0, 10 - i * 26 - r() * 12); if (nm === 'busstop') g.rotation.y = -Math.PI / 2; if (far) paths.push([g.position.x - 3.5, g.position.x + 3.5, g.position.z - 3, g.position.z + 3]); root.add(g) })
  if (!snowy && !globalThis.FK_TREES) { const skip = (x, z) => (x > -3.7 && x < 24.7) || paths.some(([a, b, c, d]) => x > a && x < b && z > c && z < d); grassField(root, r, TH.grass, [-34, 56, -110, 34], skip, 1.25) }
  clouds(root, r)
  return root
}

// ---------------------------------------------------------------- meadow: open green land with hills, a path, a pond
// Flat ground (y 0) for 45 studs around the origin; a dirt path runs along z at x -2..2; a pond at (17, -16);
// a wooden fence at z -30; hills and a few small houses far away.
function meadow(TH, seed) {
  const root = new T.Group(), r = rng(seed), snowy = TH === CITY_THEMES.snow, keep = [] // keep: circles [x, z, radius] where no grass grows
  const grass = new T.Mesh(new T.PlaneGeometry(900, 900), mat(TH.grass, 0.95)); grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; grass.userData.tex = snowy ? 'snow' : 'grass'; root.add(grass)
  const shade = (k) => { const c = new T.Color(TH.grass); c.multiplyScalar(k); return '#' + c.getHexString() }
  const nh = 5 + Math.floor(r() * 7); for (let i = 0; i < nh; i++) { const a = (i / nh) * Math.PI * 2 + r(), dist = 85 + r() * 70, rad = 30 + r() * 36, hh = 10 + r() * 28; const m = new T.Mesh(new T.SphereGeometry(rad, 32, 16), mat(shade(0.82 + r() * 0.3), 0.95)); m.scale.y = hh / rad; m.position.set(Math.sin(a) * dist, -1, Math.cos(a) * dist - 30); m.receiveShadow = true; m.userData.tex = snowy ? 'snow' : 'grass'; root.add(m) }
  // the path: straight, a crossing, or none (seed)
  const pathKind = pick(r, ['straight', 'straight', 'cross', 'none']), px = pathKind === 'none' ? 999 : 0, pathC = pick(r, ['#c9a878', '#b9b3aa', '#d9c9a0'])
  if (pathKind !== 'none') box(root, 4, 0.06, 240, pathC, 0, 0.02, -60, 'asphalt').castShadow = false
  const crossZ = -10 - r() * 14; if (pathKind === 'cross') box(root, 120, 0.06, 4, pathC, 0, 0.025, crossZ, 'asphalt').castShadow = false
  // water: a pond somewhere, a stream, or none
  const water = pick(r, ['pond', 'pond', 'stream', 'none']), wx = (r() < 0.5 ? -1 : 1) * (13 + r() * 8), wz = -8 - r() * 16, wr = 5 + r() * 4
  const wm = new T.MeshStandardMaterial({ color: '#4aa8e8', roughness: 0.15 })
  if (water === 'pond') { const pond = new T.Mesh(new T.CylinderGeometry(wr, wr, 0.1, 40), wm); pond.position.set(wx, 0.04, wz); pond.userData.tex = 'none'; root.add(pond); keep.push([wx, wz, wr + 0.8]); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const st = new T.Mesh(new T.SphereGeometry(0.7 + r() * 0.4, 10, 8), mat('#a9adb5')); st.scale.y = 0.6; st.position.set(wx + Math.sin(a) * (wr + 0.4), 0.2, wz + Math.cos(a) * (wr + 0.4)); st.castShadow = true; root.add(st) } }
  if (water === 'stream') { const st = new T.Mesh(new T.BoxGeometry(5, 0.1, 240), wm); st.position.set(wx * 1.3, 0.04, -60); st.userData.tex = 'none'; root.add(st); const bx = wx * 1.3; box(root, 7, 0.4, 3.4, '#a07c56', bx, 0.5, -6, 'planks'); for (const dz of [-1.6, 1.6]) box(root, 7, 0.9, 0.2, '#8a6a4a', bx, 1.1, -6 + dz) }
  const wet = (x, z) => water === 'stream' && Math.abs(x - wx * 1.3) < 3.2
  // the fence: at a seeded depth, or none
  const fz = pick(r, [-30, -24, -38, null, null]); if (fz) for (let x = -46; x <= 46; x += 4) { if (Math.abs(x - px) < 3) continue; box(root, 0.35, 2, 0.35, '#8a6a4a', x, 1, fz); if (x < 46 && Math.abs(x + 4 - px) >= 3 && Math.abs(x + 2 - px) > 2) for (const y of [0.8, 1.6]) box(root, 4, 0.2, 0.16, '#a07c56', x + 2, y, fz) }
  // one landmark that only this meadow has
  const L = { windmill: () => { const g = new T.Group(); const tw = new T.Mesh(new T.CylinderGeometry(2.4, 3.6, 13, 8), mat('#f4f1e8')); tw.position.y = 6.5; tw.castShadow = true; tw.userData.tex = 'stone'; g.add(tw); const cp = new T.Mesh(new T.ConeGeometry(3, 3, 8), mat('#a8503a')); cp.position.y = 14.5; g.add(cp); for (let i = 0; i < 4; i++) { const bl = box(g, 1.4, 9, 0.2, '#e8e2d2', 0, 11, 2.7); bl.geometry.translate(0, 4.5, 0); bl.rotation.z = (i * Math.PI) / 2 + 0.4 } box(g, 1.6, 3, 0.2, '#6b4a34', 0, 1.5, 3.5); return g },
    barn: () => { const g = new T.Group(); box(g, 16, 9, 12, '#b5433a', 0, 4.5, 0, 'planks'); const sh = new T.Shape([new T.Vector2(-8.7, 0), new T.Vector2(8.7, 0), new T.Vector2(0, 5)]); const rf = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 13.2, bevelEnabled: false }), mat('#5a4a48')); rf.userData.tex = 'shingle'; rf.position.set(0, 9, -6.6); rf.castShadow = true; g.add(rf); box(g, 5, 6, 0.3, '#f4f1e8', 0, 3, 6.1); box(g, 4.4, 5.4, 0.34, '#8a3a32', 0, 2.7, 6.12); for (let i = 0; i < 3; i++) { const hb = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 2.2, 16), mat('#e0c070')); hb.rotation.z = Math.PI / 2; hb.position.set(11 + (i % 2) * 2.4, 1.4, 2 + i * 2.6); hb.castShadow = true; g.add(hb) } return g },
    tent: () => { const g = new T.Group(); const c1 = pick(r, ['#d8433b', '#2f7de8', '#f2b233']); const t = new T.Mesh(new T.ConeGeometry(5, 6, 4), mat(c1)); t.rotation.y = Math.PI / 4; t.position.y = 3; t.castShadow = true; t.userData.tex = 'fabric'; g.add(t); box(g, 1.6, 3, 0.2, '#22242c', 0, 1.5, 3.4); for (let i = 0; i < 5; i++) { const lg = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 2.4, 10), mat('#6b4a34')); lg.rotation.z = Math.PI / 2; lg.rotation.y = i * 1.26; lg.position.set(8, 0.3, 2); g.add(lg) } const fire = new T.Mesh(new T.ConeGeometry(0.7, 1.6, 8), new T.MeshStandardMaterial({ color: '#ff8a2a', emissive: '#ff6a00', emissiveIntensity: 2 })); fire.position.set(8, 1.2, 2); fire.userData.tex = 'none'; g.add(fire); return g },
    well: () => { const g = new T.Group(); const w = new T.Mesh(new T.CylinderGeometry(2, 2, 2.2, 20), mat('#a9adb5')); w.position.y = 1.1; w.castShadow = true; w.userData.tex = 'stone'; g.add(w); for (const x of [-1.8, 1.8]) box(g, 0.3, 4, 0.3, '#6b4a34', x, 3.2, 0); const rf = new T.Mesh(new T.ConeGeometry(3, 1.8, 4), mat('#7b3b34')); rf.rotation.y = Math.PI / 4; rf.position.y = 6; rf.castShadow = true; g.add(rf); box(g, 0.7, 0.8, 0.7, '#8a6a4a', 0, 3.2, 0); return g },
    rocks: () => { const g = new T.Group(); for (let i = 0; i < 6; i++) { const s2 = 1.6 + r() * 3.4, m = new T.Mesh(new T.DodecahedronGeometry(s2, 0), mat('#8d93a3')); m.position.set(r() * 10 - 5, s2 * 0.5, r() * 6 - 3); m.rotation.set(r() * 3, r() * 3, r() * 3); m.castShadow = true; m.userData.tex = 'stone'; g.add(m) } return g },
    orchard: () => { const g = new T.Group(); for (let i = 0; i < 6; i++) { const t = tree((i % 3) * 7 - 7, Math.floor(i / 3) * 8 - 4, 0.8, TH.leaf); for (let k = 0; k < 5; k++) { const ap = new T.Mesh(new T.SphereGeometry(0.4, 8, 6), mat('#d8322c')); ap.position.set(Math.sin(k * 1.3) * 3, 5.2 + (k % 3), Math.cos(k * 1.3) * 3); t.add(ap) } g.add(t) } return g } }
  const lname = pick(r, Object.keys(L)), lm = L[lname](), lx = (r() < 0.5 ? -1 : 1) * (9 + r() * 10) * (water !== 'none' && Math.sign(wx) > 0 ? -1 : 1) * (r() < 0.5 ? 1 : 1), lz = -22 - r() * 16
  lm.position.set(water !== 'none' ? -Math.sign(wx) * Math.abs(lx) : lx, 0, lz); lm.rotation.y = (r() - 0.5) * 0.8; texturize(lm); root.add(lm); keep.push([lm.position.x, lz, 9])
  if (!snowy) grassField(root, r, TH.grass, [-58, 58, -92, 30], (x, z) => Math.abs(x - px) < 2.3 || (pathKind === 'cross' && Math.abs(z - crossZ) < 2.3) || wet(x, z) || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr), 1.6)
  for (let i = 0; i < 26; i++) { const x = r() * 100 - 50, z = r() * 90 - 70; if (Math.abs(x - px) < 4 || Math.abs(x) < 6 && z > -12 || wet(x, z) || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + 1)) continue; if (i % 3) { const bs = new T.Mesh(new T.SphereGeometry(1 + r() * 0.9, 12, 10), mat(i % 2 ? TH.leaf : shade(0.8), 0.9)); bs.scale.y = 0.7; bs.position.set(x, 0.7, z); bs.castShadow = true; root.add(bs) } else { const rk = new T.Mesh(new T.DodecahedronGeometry(0.7 + r() * 1.1, 0), mat('#9a9ea8')); rk.position.set(x, 0.4, z); rk.rotation.set(r() * 3, r() * 3, 0); rk.castShadow = true; rk.userData.tex = 'stone'; root.add(rk) } } // bushes and rocks
  const nt = 22 + Math.floor(r() * 16), pineShare = r(); for (let i = 0; i < nt; i++) { const a = r() * Math.PI * 2, dist = 13 + r() * 50, x = Math.sin(a) * dist, z = Math.cos(a) * dist - 20; if (Math.abs(x - px) < 6 || wet(x, z) || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + 4)) continue; root.add(snowy || r() < pineShare * 0.7 ? pine(x, z, 1 + r() * 0.5, snowy) : tree(x, z, 0.8 + r() * 0.9, i % 3 ? TH.leaf : shade(0.8))) }
  const pastel = [['#f3f0c8', '#9fd6a0'], ['#ffffff', '#bfe3ff'], ['#ffd9a8', '#ff9c5a'], ['#cfe9ff', '#7fb6ff'], ['#f6c9d8', '#e88aa8']]
  const nhouse = 4 + Math.floor(r() * 4); for (let i = 0; i < nhouse; i++) { const [wall, roof] = pastel[Math.floor(r() * pastel.length)], side = i % 2 ? 1 : -1; root.add(house(side * (26 + r() * 22), -36 - i * 13 + r() * 8, { wall, roof, w: 12 + r() * 5, h: 7 + r() * 3, turn: -side * (0.2 + r() * 0.5) })) }
  backdrop(root, r, TH, 66, snowy)
  clouds(root, r, 9)
  return root
}

// ---------------------------------------------------------------- plaza: the town square
// A paved square x -26..26, z -26..26 (y 0). The centrepiece is at (0, -8) and keeps a 6-stud circle; the town hall
// stands at z -40. What the centrepiece is, how the hall looks, the paving, the stalls and the parked vehicles all
// come from the seed.
function plaza(TH, seed) {
  const root = new T.Group(), r = rng(seed)
  const grass = new T.Mesh(new T.PlaneGeometry(900, 900), mat(TH.grass, 0.95)); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.3; grass.receiveShadow = true; grass.userData.tex = 'grass'; root.add(grass)
  const floor = box(root, 70, 0.4, 70, TH.pave, 0, -0.2, -4, pick(r, ['cobble', 'tiles', 'brick', 'concrete'])); floor.castShadow = false
  const stone = pick(r, ['#cfcabd', '#e8e2d2', '#a9adb5'])
  // the centrepiece
  const f = new T.Group(); f.position.set(0, 0, -8); root.add(f)
  const centre = pick(r, ['fountain', 'statue', 'tree', 'clock', 'bandstand'])
  if (centre === 'fountain') {
    const ring = new T.Mesh(new T.CylinderGeometry(4.4, 4.6, 1, 32), mat(stone)); ring.position.y = 0.5; ring.castShadow = true; f.add(ring)
    const water = new T.Mesh(new T.CylinderGeometry(3.9, 3.9, 0.1, 32), new T.MeshStandardMaterial({ color: '#4aa8e8', roughness: 0.15 })); water.position.y = 1.0; water.userData.tex = 'none'; f.add(water)
    const col = new T.Mesh(new T.CylinderGeometry(0.5, 0.7, 3.4, 16), mat(stone)); col.position.y = 2.2; col.castShadow = true; f.add(col); const bowl = new T.Mesh(new T.CylinderGeometry(1.7, 0.5, 0.6, 24), mat(stone)); bowl.position.y = 4.1; bowl.castShadow = true; f.add(bowl)
    const jet = new T.Mesh(new T.SphereGeometry(0.8, 16, 12), new T.MeshStandardMaterial({ color: '#9ad4ff', roughness: 0.2 })); jet.position.y = 4.9; jet.scale.y = 1.3; jet.userData.tex = 'none'; f.add(jet)
  } else if (centre === 'statue') {
    box(f, 4, 3, 4, stone, 0, 1.5, 0, 'stone'); box(f, 4.6, 0.5, 4.6, stone, 0, 3.25, 0); const br = pick(r, ['#8a7a3a', '#5f8f7a', '#8d93a3'])
    box(f, 0.9, 2, 0.9, br, -0.5, 4.5, 0); box(f, 0.9, 2, 0.9, br, 0.5, 4.5, 0); box(f, 2, 2, 1, br, 0, 6.5, 0); box(f, 0.9, 2, 0.9, br, -1.5, 6.4, 0); const arm = box(f, 0.9, 2, 0.9, br, 1.5, 7.4, 0); arm.rotation.z = -2.4; const hd = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 1.2, 20), mat(br)); hd.position.y = 8.1; hd.castShadow = true; f.add(hd)
  } else if (centre === 'tree') {
    const ring = new T.Mesh(new T.CylinderGeometry(4.2, 4.4, 1.1, 8), mat(stone)); ring.position.y = 0.55; ring.castShadow = true; ring.userData.tex = 'stone'; f.add(ring); const soil = new T.Mesh(new T.CylinderGeometry(3.7, 3.7, 0.1, 8), mat('#6b4a34')); soil.position.y = 1.12; f.add(soil)
    const t = tree(0, 0, 2.1, TH.leaf); t.position.y = 1; f.add(t)
  } else if (centre === 'clock') {
    box(f, 3, 1, 3, stone, 0, 0.5, 0, 'stone'); box(f, 1.6, 11, 1.6, '#22242c', 0, 6.5, 0); box(f, 3.2, 3.2, 3.2, '#22242c', 0, 13.2, 0)
    for (const [dx, dz, ry] of [[0, 1.62, 0], [1.62, 0, Math.PI / 2], [0, -1.62, Math.PI], [-1.62, 0, -Math.PI / 2]]) { const fc = new T.Mesh(new T.CircleGeometry(1.3, 30), new T.MeshBasicMaterial({ color: '#fbf8ee' })); fc.position.set(dx, 13.2, dz); fc.rotation.y = ry; f.add(fc) }
    const cp = new T.Mesh(new T.ConeGeometry(2.6, 2.4, 4), mat('#7b3b34')); cp.rotation.y = Math.PI / 4; cp.position.y = 16; f.add(cp)
  } else {
    const base = new T.Mesh(new T.CylinderGeometry(5, 5, 1, 8), mat('#a07c56')); base.position.y = 0.5; base.castShadow = true; base.userData.tex = 'planks'; f.add(base); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; box(f, 0.3, 5, 0.3, '#f4f1e8', Math.sin(a) * 4.5, 3.5, Math.cos(a) * 4.5) }
    const rf = new T.Mesh(new T.ConeGeometry(6, 3, 8), mat(pick(r, ['#7b3b34', '#3f5a7a', '#4f6a52']))); rf.position.y = 7.5; rf.castShadow = true; rf.userData.tex = 'shingle'; f.add(rf)
  }
  // the town hall: its width, columns, tower and roof come from the seed
  const hall = new T.Group(); hall.position.set(0, 0, -40); root.add(hall); const hw = pick(r, TH.walls), W2 = 28 + Math.floor(r() * 4) * 4, H2 = 13 + Math.floor(r() * 3) * 2, ncol = 4 + Math.floor(r() * 3), tower = pick(r, ['centre', 'centre', 'left', 'right', 'none', 'dome'])
  box(hall, W2, H2, 12, hw, 0, H2 / 2, 0, pick(r, ['stone', 'brick', 'concrete'])); box(hall, W2 + 2, 1, 13, '#f4f1e8', 0, H2 + 0.5, 0); box(hall, W2 - 8, 0.5, 4, '#d9d3ca', 0, 0.25, 7.5); box(hall, W2 - 12, 0.5, 2.6, '#d9d3ca', 0, 0.75, 7)
  for (let i = 0; i < ncol; i++) { const x = (i / (ncol - 1) - 0.5) * (W2 - 12); const c = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, H2 - 5, 14), mat('#f4f1e8')); c.position.set(x, (H2 - 5) / 2 + 1, 6.6); c.castShadow = true; hall.add(c) }
  box(hall, 4, 6.4, 0.3, '#6b4a34', 0, 4.2, 6.1)
  const tx = tower === 'left' ? -W2 / 2 + 5 : tower === 'right' ? W2 / 2 - 5 : 0
  if (tower === 'dome') { const dm = new T.Mesh(new T.SphereGeometry(6, 28, 14, 0, 6.283, 0, 1.571), mat(pick(r, ['#5f8f7a', '#7b3b34', '#3f5a7a']))); dm.position.y = H2 + 1; dm.castShadow = true; hall.add(dm) }
  else if (tower !== 'none') { const th2 = 9 + Math.floor(r() * 3) * 3; box(hall, 8, th2, 8, hw, tx, H2 + th2 / 2, 0, 'stone'); const cap = new T.Mesh(new T.ConeGeometry(6.6, 6, 4), mat(pick(r, ['#7b3b34', '#3f5a7a', '#4f6a52']))); cap.rotation.y = Math.PI / 4; cap.position.set(tx, H2 + th2 + 3, 0); cap.castShadow = true; cap.userData.tex = 'shingle'; hall.add(cap)
    const face = new T.Mesh(new T.CircleGeometry(2.6, 36), new T.MeshBasicMaterial({ color: '#fbf8ee' })); face.position.set(tx, H2 + th2 / 2 + 1, 4.06); hall.add(face); box(hall, 0.25, 2, 0.1, '#222', tx, H2 + th2 / 2 + 1.9, 4.14); box(hall, 1.5, 0.25, 0.1, '#222', tx + 0.7, H2 + th2 / 2 + 1, 4.14) }
  const th = words(pick(r, ['TOWN HALL', 'TOWN HALL', 'CITY HALL', 'LIBRARY', 'MUSEUM', 'COURT HOUSE']), 12, 1.6, '#f4f1e8', '#22242c', 150); th.position.set(0, H2 - 1.6, 6.06); hall.add(th)
  // shop fronts around the edge
  const shops = ['BAKERY', 'TOYS', 'BOOKS', 'CAFE', 'PETS', 'FLOWERS', 'HATS', 'PIZZA', 'MUSIC', 'BIKES', 'CANDY', 'BANK', 'POST'].sort(() => r() - 0.5)
  let si = 0
  for (const sx of [-1, 1]) { let z = 24; while (z > -30) { const w = 11 + Math.floor(r() * 4), h = 15 + Math.floor(r() * 4) * 3.5, g = new T.Group(); box(g, 10, h, w, pick(r, TH.walls), 0, h / 2, 0, r() < 0.5 ? 'brick' : 'siding'); box(g, 10.6, 0.5, w + 0.3, '#e8e2d2', 0, h + 0.25, 0); box(g, 0.3, 3.4, w - 2, '#9cc7e6', -sx * 5.05, 2.6, 0); const sg = words(shops[si++ % shops.length], w - 2, 1.4, '#1f232b', '#ffffff'); sg.position.set(-sx * 5.22, 5.6, 0); sg.rotation.y = (-sx * Math.PI) / 2; g.add(sg); for (let y = 8.5; y < h - 2; y += 4) for (let k = -w / 2 + 2.2; k < w / 2 - 1.5; k += 3.4) box(g, 0.2, 2.6, 2, TH.lit ? new T.MeshBasicMaterial({ color: '#ffd98a' }) : '#3d5f85', -sx * 5.02, y, k); g.position.set(sx * 31, 0, z - w / 2); root.add(g); z -= w + 0.5 } }
  // market stalls: how many and where is seeded
  const aw = ['#d8433b', '#2f7de8', '#2e9c6a', '#e39a2b', '#7d5bd6'].sort(() => r() - 0.5)
  const spots = [[-15, 4], [15, 2], [-15, -16], [15, -18], [-15, 14], [15, 12]].sort(() => r() - 0.5).slice(0, 1 + Math.floor(r() * 5))
  spots.forEach(([x, z], i) => { const st = new T.Group(); box(st, 6, 2.2, 3, '#a07c56', 0, 1.1, 0, 'planks'); for (const cx of [-2.8, 2.8]) box(st, 0.2, 5.6, 0.2, '#6b4a34', cx, 2.8, 1.3); for (let k = 0; k < 6; k++) box(st, 1.05, 0.2, 3.8, k % 2 ? '#ffffff' : aw[i % aw.length], -2.62 + k * 1.05, 5.6, 0.4); const goods = pick(r, [['#e8392c', '#f2b233', '#7fd68a', '#ff8a3d'], ['#f6b7d6', '#ffffff', '#ffd21f'], ['#8a5a2c', '#e0c070']]); for (let k = 0; k < 5; k++) { const fr = new T.Mesh(new T.SphereGeometry(0.42, 10, 8), mat(pick(r, goods))); fr.position.set(-2 + k, 2.5, 0.4); st.add(fr) } st.position.set(x, 0, z); st.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; root.add(st) })
  const nb = Math.floor(r() * 4); for (let i = 0; i < nb; i++) { const b = new T.Group(); box(b, 5, 0.3, 1.4, '#a07c56', 0, 1.5, 0); box(b, 5, 1.4, 0.3, '#a07c56', 0, 2.4, -0.6); for (const cx of [-2.2, 2.2]) box(b, 0.3, 1.5, 1.2, '#3a3a40', cx, 0.75, 0); b.position.set([-8, 8, -9, 9][i], 0, [12, 12, -20, -20][i]); b.rotation.y = i < 2 ? Math.PI : 0; root.add(b) }
  const corner = pick(r, ['trees', 'pines', 'flags', 'planters'])
  for (const [x, z] of [[-22, 20], [22, 20], [-22, -26], [22, -26]]) { const l = new T.Group(); box(l, 0.3, 8, 0.3, '#2b2f38', 0, 4, 0); const h = new T.Mesh(new T.SphereGeometry(0.7, 14, 10), new T.MeshStandardMaterial({ color: '#fff4c8', emissive: '#ffd890', emissiveIntensity: TH.lit ? 2.4 : 0.2 })); h.position.y = 8.4; l.add(h); l.position.set(x, 0, z); root.add(l)
    const cx = x * 1.18, cz = z + (z > 0 ? 6 : -4)
    if (corner === 'trees') root.add(tree(cx, cz, 0.8, TH.leaf)); else if (corner === 'pines') root.add(pine(cx, cz, 1.1, TH === CITY_THEMES.snow))
    else if (corner === 'flags') { const g = new T.Group(); box(g, 0.2, 11, 0.2, '#cfd4dc', 0, 5.5, 0); box(g, 3, 1.8, 0.08, pick(r, CAR_COLORS), 1.6, 10, 0); g.position.set(cx, 0, cz); root.add(g) }
    else { const g = new T.Group(); box(g, 3, 1.2, 3, '#8a6f55', 0, 0.6, 0, 'planks'); for (let k = 0; k < 6; k++) { const fl = new T.Mesh(new T.SphereGeometry(0.5, 10, 8), mat(pick(r, ['#ff5fb0', '#ffd21f', '#ffffff', '#e2574c']))); fl.position.set((k % 3) - 1, 1.5, Math.floor(k / 3) - 0.5); g.add(fl) } g.position.set(cx, 0, cz); root.add(g) } }
  // bunting across the square, and small things on the ground
  for (const z of [16, 2, -22]) { const cols = ['#d8433b', '#f2c230', '#2f7de8', '#2e9c6a', '#ff5fb0']; const ln = box(root, 44, 0.06, 0.06, '#22242c', 0, 11.2, z); ln.castShadow = false; for (let i = 0; i < 20; i++) { const fl = new T.Mesh(new T.ConeGeometry(0.5, 0.9, 3), mat(cols[i % 5])); fl.rotation.x = Math.PI; fl.position.set(-21 + i * 2.2, 10.7 - Math.sin((i / 19) * Math.PI) * 0.9, z); fl.userData.tex = 'none'; root.add(fl) } }
  for (let i = 0; i < 14; i++) { const x = (r() < 0.5 ? -1 : 1) * (8 + r() * 14), z = 20 - r() * 44, kind = i % 4
    if (kind === 0) { box(root, 1.4, 1.4, 1.4, '#a07c56', x, 0.7, z, 'planks'); if (r() < 0.5) box(root, 1.1, 1.1, 1.1, '#8a6a4a', x + 0.2, 1.95, z, 'planks') }
    else if (kind === 1) { const b = new T.Mesh(new T.CylinderGeometry(0.7, 0.6, 1.6, 12), mat('#8a5a2c')); b.position.set(x, 0.8, z); b.castShadow = true; b.userData.tex = 'planks'; root.add(b) }
    else if (kind === 2) { box(root, 1.6, 0.9, 1.6, '#8a6f55', x, 0.45, z, 'planks'); const fl = new T.Mesh(new T.SphereGeometry(0.9, 12, 10), mat(pick(r, ['#ff5fb0', '#ffd21f', '#e2574c', TH.leaf]))); fl.position.set(x, 1.4, z); fl.castShadow = true; root.add(fl) }
    else for (let k = 0; k < 3; k++) { const pg = box(root, 0.3, 0.3, 0.5, '#8d93a3', x + k * 0.8, 0.15, z + (k % 2) * 0.6); pg.castShadow = false } }
  backdrop(root, r, TH, 60, TH === CITY_THEMES.snow)
  traffic(root, r, [[-25, 26, 0], [-25, 12, 0], [25, 20, Math.PI], [25, 4, Math.PI], [-25, -6, 0]], 1 + Math.floor(r() * 3), ['sedan', 'hatch', 'van', 'taxi', 'icecream', 'pickup'])
  clouds(root, r)
  return root
}

/**
 * An outdoor world. kind: 'city' (shop street), 'suburb' (family homes and lawns), 'meadow' (open green land),
 * 'plaza' (the town square). theme: sunny, pastel, autumn, snow, night. Any seed number gives a different one.
 */
/** w.clear(x, z, radius): remove the horizon's hills, trees and far houses from a spot, before you build a set there. */
/** w.clearTrees(x0, x1, z0, z1): hide every tree standing inside that box (world x/z), e.g. between the camera and a house. Returns how many. */
export const treeClearer = (root) => (x0, x1, z0, z1) => { let n = 0; const v = new T.Vector3(); root.updateMatrixWorld(true); root.traverse((o) => { if (!o.userData.photoTree && !o.userData.tree) return; o.getWorldPosition(v); if (v.x > Math.min(x0, x1) && v.x < Math.max(x0, x1) && v.z > Math.min(z0, z1) && v.z < Math.max(z0, z1)) { o.visible = false; n++ } }); return n }
export const clearer = (root) => (x, z, rad = 40) => { const gone = []; root.traverse((o) => { if (!o.userData.backdrop) return; const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3()), half = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2; if (Math.hypot(c.x - x, c.z - z) < rad + half) gone.push(o) }); for (const o of gone) o.parent?.remove(o); return gone.length }
/**
 * houses / cars (optional): ids of Polyfork models loaded with loadModels() (node pf.mjs get <id>). The suburb's homes
 * and every parked car are then picked from them (seeded), so the street is built from the story's own models.
 */
/** A story's own outdoor place (custom/<name>.js, kind 'place'): the agent builds the ground and the scenery; the engine
 * adds its sky, sun, fog, colour moods and surface textures, keeps a clear stage round the origin for the actors, and films it
 * by the same rules as every world (camera never through solids, people never inside things).
 * mod: { kind: 'place', build({ T, seed, rng, theme, box, mat }) => Group, theme?: 'sunny'|..., sky?: [top, horizon], fog?, sun?: [colour, power], hemi?: [colour, power], people?: n } */
export function customWorld(mod, { seed = 3, theme = 'sunny', name = 'custom' } = {}) {
  const base = CITY_THEMES[mod.theme ?? theme] ?? CITY_THEMES.sunny, TH = { ...base, ...(mod.sky ? { sky: mod.sky, fog: mod.fog ?? mod.sky[1] } : {}), ...(mod.fog ? { fog: mod.fog } : {}), ...(mod.sun ? { sun: mod.sun } : {}), ...(mod.hemi ? { hemi: mod.hemi } : {}) }
  let root; try { root = mod.build({ T, seed, rng: rng(seed), theme: TH, box, mat }) } catch (e) { throw new Error(`custom/${name}.js build(): ${e.message}`) }
  if (!root?.isObject3D) throw new Error(`custom/${name}.js build() must return a three.js Group`)
  root.traverse((o) => { if (o.isMesh) { o.castShadow = o.castShadow || !o.userData.terrain; o.receiveShadow = true } })
  if (mod.texture !== false) texturize(root)
  root.userData.world = true; root.userData.outdoor = true
  ;(globalThis.FK_PLACES ??= []).push({ build: `world:${name}`, theme: mod.theme ?? theme, seed, models: [] })
  return { root, kind: name, houses: [], cars: [], clear: clearer(root), clearTrees: treeClearer(root), ...daylight(root, TH) }
}
export function world({ kind = 'suburb', theme = 'sunny', seed = 3, houses = [], cars = [], style, variant } = {}) {
  OPTS = { houses, cars }
  if (['downtown', 'oldtown', 'market'].includes(kind)) { const w0 = world({ kind: 'city', theme, seed, houses, cars, style: kind }); const pl = globalThis.FK_PLACES?.at(-1); if (pl) pl.build = `world:${kind}`;   /* the place plan asked for this kind by name: the check must find it (it reported world:city and refused every market, downtown and old town) */ return { ...w0, kind } }   // the city street in one style: downtown towers, a brick old town, a market street
  if (kind === 'city') { const TH = CITY_THEMES[theme] ?? CITY_THEMES.sunny, c = city({ theme, seed, bare: true, style }), r = rng(seed + 5); traffic(c.root, r, [[5.3, -28, 0], [5.3, -48, 0], [15.7, -30, Math.PI], [15.7, -62, Math.PI], [15.7, -96, Math.PI], [5.3, -112, 0], [15.7, -128, Math.PI], [5.3, -76, 0]] /* nothing parked near z 0, where stories stand; x 8..13 stays free for cars that drive */, 3 + Math.floor(r() * 4), ['bus', 'taxi', 'van', 'truck', 'police', 'icecream', 'pickup', 'sedan', 'hatch']); backdrop(c.root, r, TH, 70, theme === 'snow'); clouds(c.root, r); texturize(c.root); c.root.userData.world = true; (globalThis.FK_PLACES ??= []).push({ build: `world:${kind}`, theme, seed, models: [...houses, ...cars] }); return { root: c.root, kind, houses, cars, style: c.style, clear: clearer(c.root), clearTrees: treeClearer(c.root), ...daylight(c.root, TH) } }
  const TH = CITY_THEMES[theme] ?? CITY_THEMES.sunny, root = { suburb, meadow, plaza, forest, hills, beach, sports, park, space, campus }[kind]?.(kind === 'space' ? CITY_THEMES.night : TH, seed, variant)
  if (!root) throw new Error(`world: unknown kind "${kind}". Use ${WORLD_KINDS.join(', ')}.`)
  texturize(root)
  root.userData.world = true // the frame check measures the world once for people standing inside it
  root.userData.outdoor = true // its hedges, houses, posts and trees step aside for people standing in them (direct.js propClips)
  ;(globalThis.FK_PLACES ??= []).push({ build: `world:${kind}`, theme, seed, models: [...houses, ...cars] })
  return { root, kind, houses, cars, clear: clearer(root), clearTrees: treeClearer(root), ...daylight(root, kind === 'space' ? CITY_THEMES.night : TH) }
}
export const WORLD_KINDS = ['city', 'downtown', 'oldtown', 'market', 'suburb', 'meadow', 'plaza', 'forest', 'hills', 'beach', 'sports', 'park', 'campus', 'space']

// ---------------------------------------------------------------- rooms
// A room is 26 wide (x -13..13), 20 deep (z -10..10) and 12 tall, open toward +z (the camera side). People stand at
// y 0 between z -6 and 8. It has its own lamps, so it looks the same under any outdoor theme.
const ROOMS = {
  living: { wall: '#c3b4ef', floor: '#d8c2a2', light: '#ffffff' },
  classroom: { wall: '#dfe7d6', floor: '#c9b89a', light: '#ffffff' },
  diner: { wall: '#c8392f', floor: '#f4f1e8', light: '#ffffff' },
  library: { wall: '#dfe8f2', floor: '#b98a5a', light: '#ffffff' },
  bedroom: { wall: '#bcd7f2', floor: '#d6c4a8', light: '#ffffff' },
  kitchen: { wall: '#c3b4ef', floor: '#f4f1e8', light: '#ffffff' },
  hallway: { wall: '#f2e6b8', floor: '#e9eef2', light: '#ffffff' },
  cafeteria: { wall: '#f4c6d8', floor: '#e9eef2', light: '#ffffff' },
  bathroom: { wall: '#bfe6e0', floor: '#f4f6f8', light: '#ffffff' },
  office: { wall: '#eef0f4', floor: '#9aa3ad', light: '#ffffff' },
}
export const ROOM_KINDS = Object.keys(ROOMS)
function shelf(parent, x, z, w, h, r, ry = 0) { const t = tex(256, 512, (g) => { g.fillStyle = '#5a3d28'; g.fillRect(0, 0, 256, 512); const cols = ['#d8433b', '#2f7de8', '#2e9c6a', '#f2c230', '#8d5bd6', '#f4f1e8', '#e39a2b', '#19b6a6']; for (let row = 0; row < 5; row++) { let px = 10; while (px < 240) { const bw = 12 + r() * 16, bh = 60 + r() * 26; g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(px, row * 100 + 96 - bh, bw, bh); px += bw + 2 } g.fillStyle = '#3d2a1c'; g.fillRect(0, row * 100 + 96, 256, 8) } }); const m = new T.Mesh(new T.BoxGeometry(w, h, 1.2), [mat('#5a3d28'), mat('#5a3d28'), mat('#5a3d28'), mat('#5a3d28'), new T.MeshStandardMaterial({ map: t, roughness: 0.8 }), mat('#5a3d28')]); m.position.set(x, h / 2, z); m.rotation.y = ry; m.castShadow = true; parent.add(m) }
function windowOn(parent, x, y, z, w, h, glass = '#bfe3ff') { box(parent, w + 0.5, h + 0.5, 0.2, '#f4f1e8', x, y, z); const g = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: glass })); g.position.set(x, y, z + 0.12); parent.add(g); box(parent, 0.14, h, 0.24, '#f4f1e8', x, y, z + 0.06); box(parent, w, 0.14, 0.24, '#f4f1e8', x, y, z + 0.06) }
/**
 * A room. kind: living, classroom, diner, library, bedroom. at: where its floor centre goes (put rooms far from the
 * outdoor world, for example [300, 0, 0], and 60 studs apart). opts: wall, floor (colours), night: true (dark windows).
 */
// ---------------------------------------------------------------- procedural rooms
// Every seed builds a different room: a kind gives must-have and maybe furniture, the seed picks which, their size and
// colours, and places them along the walls (no overlaps); walls get windows, doors, posters, frames and clocks; the floor
// is planks, tiles, checker or carpet. The middle front (x -8..8, z -1..10) stays clear for the actors.
const PAL = { wood: ['#8a5a2c', '#a07c56', '#c9a26a', '#5d381a', '#d8c2a2'], soft: ['#3d6fd6', '#2e9c6a', '#d8433b', '#f2c230', '#b06bff', '#f06aa8', '#22242c', '#7fd1c7', '#f4f1e8'], metal: ['#cfd4dc', '#9aa3ad', '#f4f6f8'], bright: ['#d8433b', '#2f7de8', '#2e9c6a', '#f2c230', '#b06bff', '#ff8fc8', '#19b6a6'] }
const POSTERS = {
  museum: ['DO NOT\nTOUCH', 'NO FLASH', 'ANCIENT\nWING'], gallery: ['MODERN\nART', 'EXHIBIT'], club: ['VIP', 'PARTY', 'DANCE'], party: ['HAPPY\nBIRTHDAY!', 'PARTY\nTIME', 'YAY!'],
  nave: ['WELCOME', 'PEACE', 'SUNDAY 10 AM'], shop: ['SALE', '50% OFF', 'OPEN', 'BUY 1 GET 1'], ward: ['QUIET\nPLEASE', 'WASH\nHANDS', 'GET WELL'], cell: ['NO\nESCAPE', 'DAY 1'], garage: ['SAFETY\nFIRST', 'STATION 7'], meeting: ['AGENDA', 'VOTE', 'GOALS'], reception: ['WELCOME', 'PLEASE\nWAIT', 'SIGN IN'], lecture: ['EXAM\nFRIDAY', 'NO\nPHONES'], gym: ['NO PAIN\nNO GAIN', 'LIFT', 'SWEAT'],
  living: ['HOME\nSWEET\nHOME', 'LIVE\nLAUGH\nLOVE', 'FAMILY', 'BLESS\nTHIS\nMESS', 'NO\nSHOES', 'GOOD\nVIBES'],
  bedroom: ['STAY\nWEIRD', 'GAMER\nZONE', 'KEEP\nOUT', 'DREAM\nBIG', 'NO\nGIRLS\nALLOWED', 'MY\nROOM'],
  kitchen: ['KITCHEN', 'EAT', 'BON\nAPPETIT', 'NO\nCOOKING\nAFTER 9', 'FRESH'],
  classroom: ['RAISE YOUR\nHAND', 'READ\nEVERY DAY', 'NO\nPHONES', 'BE KIND', 'MATH\nIS FUN'],
  hallway: ['GO\nTIGERS!', 'NO\nRUNNING', 'HALL OF\nFAME', 'SCIENCE\nFAIR', 'BE ON\nTIME'],
  cafeteria: ["TODAY'S LUNCH\nPIZZA  $2\nMILK  $1", 'NO FOOD\nFIGHTS', 'EAT\nHEALTHY'],
  bathroom: ['WASH\nHANDS', 'SPLASH\nZONE', 'RELAX'],
  office: ['TEAMWORK', 'DEADLINE\nFRIDAY', 'EMPLOYEE\nOF THE\nMONTH', 'GOALS'],
  diner: ['OPEN 24 H', 'BURGERS  3\nFRIES  2\nSHAKES  2', 'BEST\nPIE\nIN TOWN'],
  library: ['SHHH', 'READ', 'QUIET\nPLEASE'],
}
// furniture: [w, d, build(group, r)] built with its back at z = 0, facing +z, standing on y = 0
const F = {
  sofa: [9, 3.4, (g, r) => { const c = pick(r, PAL.soft); box(g, 9, 1.6, 3.4, c, 0, 1.2, 1.7, 'fabric'); box(g, 9, 2.6, 1, c, 0, 2.9, 0.5, 'fabric'); for (const x of [-4.3, 4.3]) box(g, 1, 2.6, 3.4, c, x, 1.7, 1.7); for (const x of [-2.2, 2.2]) box(g, 2.2, 1.6, 0.8, pick(r, PAL.bright), x, 2.6, 1.3) }],
  armchair: [3.6, 3.4, (g, r) => { const c = pick(r, PAL.soft); box(g, 3.6, 1.6, 3.4, c, 0, 1.2, 1.7, 'fabric'); box(g, 3.6, 2.8, 0.9, c, 0, 3, 0.45, 'fabric') }],
  tv: [7, 2, (g, r) => { box(g, 7, 2, 2, pick(r, PAL.wood), 0, 1, 1); box(g, 6.4, 3.6, 0.3, '#16161c', 0, 4.2, 0.6); box(g, 5.8, 3, 0.1, pick(r, ['#2f4a6a', '#3a7ad6', '#1d2c44']), 0, 4.2, 0.78) }],
  bookshelf: [5, 2, (g, r) => shelf(g, 0, 1, 5, 9 + r() * 2, r)],
  plant: [2, 2, (g, r) => { box(g, 1.4, 1.4, 1.4, pick(r, ['#b5553a', '#f4f1e8', '#22242c']), 0, 0.7, 1); const p = new T.Mesh(new T.SphereGeometry(1.3 + r() * 0.5, 14, 10), mat(pick(r, ['#2e9c6a', '#3f8f3a', '#57a84a']))); p.position.set(0, 2.7, 1); p.scale.y = 1.2 + r() * 0.5; g.add(p) }],
  lamp: [1.6, 1.6, (g, r) => { box(g, 0.3, 6, 0.3, '#3a3a40', 0, 3, 0.8); const s = new T.Mesh(new T.ConeGeometry(1.1, 1.5, 16, 1, true), new T.MeshStandardMaterial({ color: '#fbf3dc', emissive: '#fff4d0', emissiveIntensity: 0.6, side: T.DoubleSide })); s.position.set(0, 6.3, 0.8); g.add(s) }],
  cabinet: [4, 2, (g, r) => { const c = pick(r, PAL.wood); box(g, 4, 3, 2, c, 0, 1.5, 1); box(g, 0.1, 2.6, 0.05, '#3a2a1a', 0, 1.5, 2.02); box(g, 1, 0.8, 0.8, pick(r, PAL.bright), -1, 3.4, 1) }],
  bed: [6, 9, (g, r) => { box(g, 6, 1.4, 9, '#f4f1e8', 0, 1.4, 4.5); box(g, 6.2, 0.7, 6.4, pick(r, PAL.soft), 0, 2.3, 5.8, 'fabric'); box(g, 4.4, 0.7, 1.8, '#ffffff', 0, 2.3, 1.2); box(g, 6.4, 3.6, 0.5, pick(r, PAL.wood), 0, 1.8, 0.25) }],
  wardrobe: [5.4, 2.4, (g, r) => { const c = pick(r, PAL.wood); box(g, 5.4, 9, 2.4, c, 0, 4.5, 1.2); box(g, 0.1, 8.4, 0.1, '#3a2a1a', 0, 4.5, 2.42) }],
  desk: [5, 2.6, (g, r) => { const c = pick(r, PAL.wood); box(g, 5, 0.3, 2.6, c, 0, 2.75, 1.3); for (const x of [-2.2, 2.2]) box(g, 0.3, 2.6, 2.4, c, x, 1.3, 1.3); if (r() < 0.6) { box(g, 2.2, 1.5, 0.15, '#16161c', 0, 3.8, 0.6); box(g, 2, 1.3, 0.05, '#3a7ad6', 0, 3.8, 0.7) } else box(g, 1.4, 0.9, 1, pick(r, PAL.bright), -1.2, 3.35, 1.2) }],
  fridge: [3.2, 3, (g, r) => { const c = pick(r, ['#f4f6f8', '#cfd4dc', '#d8433b', '#7fd1c7']); box(g, 3.2, 8, 3, c, 0, 4, 1.5); box(g, 3.2, 0.06, 0.05, '#9aa3ad', 0, 5.4, 3.02); box(g, 0.2, 1.6, 0.2, '#9aa3ad', 1.2, 6.4, 3.1) }],
  counter: [8, 3, (g, r) => { const c = pick(r, ['#f4f1e8', '#3d6fd6', '#2e9c6a', '#22242c', '#d8c2a2']), top = pick(r, ['#22242c', '#f4f6f8', '#8a5a2c']); box(g, 8, 3, 3, c, 0, 1.5, 1.5); box(g, 8.2, 0.3, 3.2, top, 0, 3.15, 1.5); for (let x = -3; x <= 3; x += 2) box(g, 0.6, 0.12, 0.06, '#9aa3ad', x, 2.6, 3.02); box(g, 8, 2.6, 1.2, c, 0, 7.6, 0.6) }],
  stove: [3.4, 3, (g, r) => { box(g, 3.4, 3, 3, '#f4f6f8', 0, 1.5, 1.5); box(g, 3.4, 0.2, 3, '#22242c', 0, 3.1, 1.5); for (const [x, z] of [[-0.8, 0.9], [0.8, 0.9], [-0.8, 2.1], [0.8, 2.1]]) box(g, 0.9, 0.05, 0.9, '#3a3a40', x, 3.22, z); box(g, 2.6, 1.4, 0.1, '#16161c', 0, 1.6, 3.02); box(g, 3.8, 0.7, 2.6, '#c3c8cf', 0, 6.9, 1.3); box(g, 1.3, 2.6, 1.3, '#c3c8cf', 0, 8.6, 0.65); box(g, 1.1, 0.8, 1.1, '#5a5d63', -0.8, 3.65, 0.9); box(g, 1.3, 0.1, 1.3, '#3a3a40', -0.8, 4.1, 0.9); box(g, 1.2, 0.3, 0.9, '#22242c', 0.8, 3.4, 2.1) }],   /* a range hood over it, a pot and a pan on the burners: it reads as a cooker */
  sink: [3, 2.6, (g, r) => { box(g, 3, 3, 2.6, '#f4f6f8', 0, 1.5, 1.3); box(g, 2.2, 0.1, 1.6, '#9aa3ad', 0, 3.05, 1.4); box(g, 0.2, 1, 0.2, '#cfd4dc', 0, 3.5, 0.4); box(g, 2.6, 3, 0.15, '#bfe3ff', 0, 6, 0.1) }],
  lockers: [8, 1.8, (g, r) => { const c = pick(r, ['#2f5aa8', '#d8433b', '#2e9c6a', '#f2c230', '#5a5d63']); for (let i = 0; i < 5; i++) { box(g, 1.5, 7, 1.8, c, -3.2 + i * 1.6, 3.5, 0.9); box(g, 0.8, 0.1, 0.05, '#22242c', -3.2 + i * 1.6, 6, 1.82); box(g, 0.12, 0.5, 0.08, '#cfd4dc', -2.7 + i * 1.6, 3.6, 1.84) } }],
  whiteboard: [10, 0.4, (g, r) => { box(g, 10, 5, 0.2, pick(r, ['#f8f8f4', '#2f5d46']), 0, 7.2, 0.1); box(g, 10.4, 0.3, 0.5, '#8a5a2c', 0, 4.5, 0.25) }],
  teacherdesk: [6, 2.6, (g, r) => { const c = pick(r, PAL.wood); box(g, 6, 0.3, 2.6, c, 0, 2.9, 1.3); box(g, 6, 2.8, 0.3, c, 0, 1.4, 2.4); const gl = new T.Mesh(new T.SphereGeometry(0.8, 16, 12), mat('#4aa8e8')); gl.position.set(-1.8, 3.9, 1.2); g.add(gl); box(g, 1.2, 0.6, 0.9, '#d8433b', 1.6, 3.35, 1.2) }],
  vending: [3.4, 2.6, (g, r) => { const c = pick(r, ['#d8433b', '#2f5aa8', '#22242c']); box(g, 3.4, 8, 2.6, c, 0, 4, 1.3); box(g, 2.4, 5, 0.1, '#bfe3ff', -0.3, 4.8, 2.62); for (let y = 2.8; y < 7; y += 1) for (let x = -1.2; x < 0.8; x += 0.6) box(g, 0.4, 0.5, 0.2, pick(r, PAL.bright), x, y, 2.5) }],
  trash: [1.6, 1.6, (g, r) => { box(g, 1.4, 2.4, 1.4, pick(r, ['#2e9c6a', '#5a5d63', '#2f5aa8']), 0, 1.2, 0.8) }],
  tub: [7, 3.6, (g, r) => { box(g, 7, 2.4, 3.6, '#f4f6f8', 0, 1.2, 1.8); box(g, 6.2, 0.1, 2.8, '#bfe3ff', 0, 2.2, 1.8); box(g, 0.2, 2.4, 0.2, '#cfd4dc', 3, 4, 0.3) }],
  toilet: [2.4, 3, (g, r) => { box(g, 2, 3.2, 1, '#f4f6f8', 0, 2.8, 0.5); box(g, 2, 1.6, 2.4, '#f4f6f8', 0, 0.8, 1.8); box(g, 2.1, 0.2, 2.2, '#f4f6f8', 0, 1.7, 1.9) }],
  lunchtable: [8, 4.6, (g, r) => { const c = pick(r, ['#f4f1e8', '#7fd1c7', '#f2c230']); box(g, 8, 0.3, 2.4, c, 0, 2.7, 2.3); for (const z of [0.4, 4.2]) box(g, 8, 0.25, 0.9, pick(r, PAL.bright), 0, 1.6, z); box(g, 0.4, 2.6, 0.4, '#9aa3ad', 0, 1.3, 2.3) }],
  booth: [5, 4, (g, r) => { box(g, 3.6, 0.3, 4, '#f4f1e8', 0, 2.7, 2); box(g, 0.4, 2.6, 0.4, '#cfd4dc', 0, 1.3, 2); box(g, 5, 2.4, 0.5, pick(r, ['#c8392f', '#2f5aa8', '#2e9c6a']), 0, 2.8, 0.25) }],
  officedesk: [6, 3, (g, r) => { box(g, 6, 0.3, 3, '#f4f6f8', 0, 2.75, 1.5); for (const x of [-2.7, 2.7]) box(g, 0.3, 2.6, 2.8, '#9aa3ad', x, 1.3, 1.5); box(g, 2.6, 1.7, 0.15, '#16161c', 0, 3.9, 0.7); box(g, 2.4, 1.5, 0.05, '#3a7ad6', 0, 3.9, 0.8); box(g, 2, 2.6, 2, '#22242c', 0, 1.6, 4) }],
  screen: [22, 1.2, (g, r) => { box(g, 22, 11, 0.4, '#1c1c22', 0, 8.5, 0.2); const sc = new T.Mesh(new T.PlaneGeometry(20.6, 9.6), new T.MeshStandardMaterial({ color: '#f4f6ff', emissive: '#cfe3ff', emissiveIntensity: 0.55 })); sc.position.set(0, 8.5, 0.45); sc.userData.tex = 'none'; g.add(sc); for (const x of [-12, 12]) { box(g, 2, 13, 0.8, '#8a1c24', x, 6.5, 0.6, 'fabric') } box(g, 26, 1.4, 0.8, '#8a1c24', 0, 14.2, 0.6, 'fabric') }],   // a cinema screen with red curtains
  altar: [7, 3, (g, r) => { box(g, 7, 3.2, 3, '#f4f1e8', 0, 1.6, 1.5); box(g, 7.2, 0.15, 3.2, pick(r, ['#c8392f', '#7a2d4a', '#2f5aa8']), 0, 3.25, 1.5); box(g, 0.5, 5, 0.5, '#f2c230', 0, 7.6, 0.4); box(g, 3, 0.5, 0.5, '#f2c230', 0, 8.6, 0.4); for (const x of [-2.6, 2.6]) { box(g, 0.4, 1.2, 0.4, '#f4f1e8', x, 3.9, 1.5); box(g, 0.25, 0.4, 0.25, '#ffd890', x, 4.7, 1.5) } }],
  shelfunit: [6, 2.4, (g, r) => { box(g, 6, 7, 2.4, '#cfd4dc', 0, 3.5, 1.2); for (let y = 1.2; y < 7; y += 1.7) for (let x = -2.6; x < 2.8; x += 0.75) box(g, 0.6, 0.9 + r() * 0.4, 1.2, pick(r, PAL.bright), x, y + 0.5, 1.6) }],
  popcorn: [3.6, 3, (g, r) => { box(g, 3.6, 3.4, 3, '#c8392f', 0, 1.7, 1.5); box(g, 3.8, 0.3, 3.2, '#f2c230', 0, 3.5, 1.5); const gl = new T.Mesh(new T.BoxGeometry(3.2, 3.6, 2.6), new T.MeshStandardMaterial({ color: '#dff2ff', roughness: 0.05, transparent: true, opacity: 0.25 })); gl.position.set(0, 5.5, 1.5); g.add(gl)
    const pc = new T.MeshStandardMaterial({ color: '#ffe9a0', roughness: 0.9 }); for (let i = 0; i < 70; i++) { const k = new T.Mesh(new T.IcosahedronGeometry(0.22, 0), pc); k.position.set((r() - 0.5) * 2.8, 3.9 + Math.pow(r(), 1.6) * 2.2, 1.5 + (r() - 0.5) * 2.2); g.add(k) }
    box(g, 3.8, 0.8, 3.2, '#c8392f', 0, 7.7, 1.5); g.add(words('POPCORN', 3.4, 0.7, '#c8392f', '#fff6c8')); g.children[g.children.length - 1].position.set(0, 7.7, 3.12) }],   // a popcorn machine: glass cabinet full of popcorn on a red stand
  snackbar: [10, 3.2, (g, r) => { box(g, 10, 3.4, 3.2, '#1c1c22', 0, 1.7, 1.6); box(g, 10.4, 0.3, 3.4, '#c9a23a', 0, 3.5, 1.6); const gl = box(g, 6, 2.2, 0.15, '#dff2ff', -1.6, 1.8, 3.25); gl.material.transparent = true; gl.material.opacity = 0.35
    for (let i = 0; i < 18; i++) box(g, 0.5, 0.35, 0.4, pick(r, ['#ff5fb0', '#ffd21f', '#2f7de8', '#2e9c6a', '#ff7a3a']), -4.2 + (i % 9) * 0.65, 1.2 + Math.floor(i / 9) * 0.9, 2.6)
    for (let i = 0; i < 3; i++) { const cup = new T.Mesh(new T.CylinderGeometry(0.35, 0.28, 0.9, 12), mat(['#c8392f', '#2f7de8', '#f2c230'][i])); cup.position.set(2.6 + i * 0.9, 4.1, 1.2); g.add(cup) } box(g, 2.4, 1.8, 1.2, '#cfd4dc', 3.4, 4.5, 0.6)
    const mb = words('SNACKS  DRINKS\nPOPCORN $5', 9, 2.4, '#1c1c22', '#ffe36a'); mb.position.set(0, 8.4, 0.12); g.add(mb) }],   // the snack counter: candy behind glass, cups, a drinks fountain, a lit menu board
  ticketdesk: [7, 3, (g, r) => { box(g, 7, 3.6, 3, '#8a1c24', 0, 1.8, 1.5); box(g, 7.2, 0.3, 3.2, '#c9a23a', 0, 3.75, 1.5); box(g, 1.6, 1.1, 0.2, '#22242c', -1.6, 4.4, 1.2); box(g, 1.4, 0.9, 0.05, '#3a7ad6', -1.6, 4.45, 1.32)
    for (let i = 0; i < 6; i++) box(g, 0.9, 0.04, 0.5, '#fff6c8', 1.2 + (i % 3) * 0.2, 3.95 + i * 0.05, 1.6)
    const tk = words('TICKETS', 5, 1.2, '#c8392f', '#ffffff'); tk.position.set(0, 7.6, 0.12); g.add(tk) }],   // the ticket counter with a screen, a stack of tickets and a sign
  cashcounter: [6, 3, (g, r) => { box(g, 6, 3.2, 3, pick(r, ['#2f5aa8', '#d8433b', '#22242c', '#f4f1e8']), 0, 1.6, 1.5); box(g, 6.2, 0.2, 3.2, '#f4f6f8', 0, 3.3, 1.5); box(g, 1.6, 1.2, 1.2, '#22242c', 1.6, 4, 1.4); box(g, 1.4, 0.8, 0.1, '#3a7ad6', 1.6, 4.4, 2.02) }],
  hbed: [4.4, 8, (g, r) => { box(g, 4.4, 2.6, 8, '#f4f6f8', 0, 1.3, 4); box(g, 4.6, 0.5, 7.4, pick(r, ['#bcd7f2', '#cde8b5', '#ffffff']), 0, 2.85, 4.2); box(g, 3, 0.5, 1.4, '#ffffff', 0, 3.2, 1); for (const x of [-2.3, 2.3]) box(g, 0.15, 1, 5, '#9aa3ad', x, 3.4, 4.6); box(g, 0.2, 7, 0.2, '#9aa3ad', 2.6, 3.5, 0.4) }],
  bunk: [4.4, 8, (g, r) => { for (const y of [1.5, 5.6]) { box(g, 4.4, 0.6, 8, '#9aa3ad', 0, y, 4); box(g, 4.2, 0.4, 7.6, pick(r, ['#5a5d63', '#f4f6f8', '#2f5aa8']), 0, y + 0.5, 4) } for (const [x, z] of [[-2.1, 0.2], [2.1, 0.2], [-2.1, 7.8], [2.1, 7.8]]) box(g, 0.3, 7, 0.3, '#5a5d63', x, 3.5, z) }],
  weights: [6, 2.4, (g, r) => { box(g, 6, 3, 2.4, '#22242c', 0, 1.5, 1.2); for (let x = -2.4; x <= 2.4; x += 1.2) { const w = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 1.6, 12), mat(pick(r, ['#22242c', '#d8433b', '#2f5aa8']))); w.rotation.z = Math.PI / 2; w.position.set(x, 3.4, 1.2); g.add(w) } }],
  ivstand: [1.2, 1.2, (g) => { box(g, 0.2, 7, 0.2, '#cfd4dc', 0, 3.5, 0.6); box(g, 0.8, 1.1, 0.4, '#bfe3ff', 0.3, 6.6, 0.6) }],
  monitor: [1.6, 1.4, (g) => { box(g, 0.3, 5, 0.3, '#9aa3ad', 0, 2.5, 0.7); box(g, 1.6, 1.2, 0.5, '#22242c', 0, 5.4, 0.7); box(g, 1.3, 0.9, 0.05, '#2e9c6a', 0, 5.4, 0.97) }],
  waitchair: [2, 2, (g, r) => { const c = pick(r, ['#2f5aa8', '#2e9c6a', '#9aa3ad']); box(g, 2, 0.4, 2, c, 0, 1.8, 1); box(g, 2, 2, 0.3, c, 0, 2.8, 0.15); for (const x of [-0.8, 0.8]) box(g, 0.2, 1.8, 1.8, '#5a5d63', x, 0.9, 1) }],
  exam: [6, 2.8, (g) => { box(g, 6, 2.4, 2.8, '#f4f6f8', 0, 1.2, 1.4); box(g, 6, 0.4, 2.8, '#2f9a8a', 0, 2.6, 1.4) }],
  optable: [6, 3, (g) => { box(g, 1.4, 2.6, 1.4, '#9aa3ad', 0, 1.3, 1.5); box(g, 6, 0.5, 2.4, '#2f9a8a', 0, 2.9, 1.5) }],
  medcabinet: [2.6, 1, (g) => { box(g, 2.6, 3.4, 1, '#f4f6f8', 0, 6, 0.5); box(g, 0.9, 0.9, 0.06, '#d8433b', 0, 6.4, 1.02) }],
  crashcart: [2.4, 2, (g) => { box(g, 2.2, 3, 2, '#d8433b', 0, 1.6, 1); for (let y = 0.8; y < 3; y += 0.75) box(g, 2, 0.06, 0.05, '#ffffff', 0, y, 2.02) }],
  reception: [8, 3, (g, r) => { box(g, 8, 3.4, 3, pick(r, ['#f4f6f8', '#2f5aa8', '#8a5a2c']), 0, 1.7, 1.5); box(g, 8.2, 0.25, 3.2, '#f4f1e8', 0, 3.5, 1.5); box(g, 2, 1.4, 0.15, '#16161c', -2, 4.3, 1) }],
  bench: [5, 2, (g) => { box(g, 5, 0.6, 1.6, '#22242c', 0, 2, 1); for (const x of [-2, 2]) box(g, 0.4, 2, 1.4, '#9aa3ad', x, 1, 1); box(g, 0.2, 5, 0.2, '#9aa3ad', -2.2, 2.5, 0.2); box(g, 0.2, 5, 0.2, '#9aa3ad', 2.2, 2.5, 0.2) }],
  treadmill: [3, 6, (g) => { box(g, 3, 0.7, 6, '#22242c', 0, 0.35, 3); box(g, 2.4, 0.08, 5, '#3a3a40', 0, 0.74, 3.2); for (const x of [-1.3, 1.3]) box(g, 0.2, 4, 0.2, '#9aa3ad', x, 2, 0.6); box(g, 2.8, 1, 0.8, '#22242c', 0, 4.2, 0.6) }],
  fridgewall: [7, 2.8, (g, r) => { for (let i = 0; i < 3; i++) { box(g, 2.3, 7.6, 2.6, '#cfd4dc', -2.35 + i * 2.35, 3.8, 1.3); const gl = new T.Mesh(new T.BoxGeometry(2, 6.6, 0.1), new T.MeshStandardMaterial({ color: '#bfe3ff', transparent: true, opacity: 0.35, roughness: 0.1 })); gl.position.set(-2.35 + i * 2.35, 4, 2.62); g.add(gl); for (let y = 1.4; y < 7; y += 1.3) for (let x = -0.8; x <= 0.8; x += 0.4) { const b = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.9, 8), mat(pick(r, PAL.bright))); b.position.set(-2.35 + i * 2.35 + x, y + 0.45, 1.8); g.add(b) } } }],
  dumbbells: [6, 2.2, (g, r) => { box(g, 6, 0.4, 2, '#22242c', 0, 2.2, 1); box(g, 6, 0.4, 2, '#22242c', 0, 3.6, 1); for (const x of [-2.6, 2.6]) box(g, 0.3, 4, 1.8, '#5a5d63', x, 2, 1); for (const y of [2.7, 4.1]) for (let x = -2.2; x <= 2.2; x += 1.1) { const k = 0.25 + (x + 2.2) * 0.04; for (const e of [-0.3, 0.3]) { const pl = new T.Mesh(new T.CylinderGeometry(k, k, 0.25, 10), mat('#22242c')); pl.rotation.z = Math.PI / 2; pl.position.set(x + e, y, 1); g.add(pl) } box(g, 0.6, 0.12, 0.12, '#9aa3ad', x, y, 1) } }],
  squatrack: [6, 4, (g, r) => { for (const x of [-2.4, 2.4]) for (const z of [0.4, 3.4]) box(g, 0.3, 8, 0.3, pick(r, ['#22242c', '#d8433b']), x, 4, z); box(g, 5.2, 0.3, 0.3, '#22242c', 0, 7.9, 0.4); box(g, 5.2, 0.3, 0.3, '#22242c', 0, 7.9, 3.4); const bar = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 7.4, 8), mat('#cfd4dc')); bar.rotation.z = Math.PI / 2; bar.position.set(0, 5.6, 1.9); g.add(bar); for (const sx of [-3, 3]) { const pl = new T.Mesh(new T.CylinderGeometry(0.9, 0.9, 0.35, 14), mat(pick(r, ['#22242c', '#d8433b', '#2f5aa8']))); pl.rotation.z = Math.PI / 2; pl.position.set(sx, 5.6, 1.9); g.add(pl) } }],
  punchbag: [2.4, 2.4, (g, r) => { box(g, 0.3, 9, 0.3, '#5a5d63', -1, 4.5, 0.3); box(g, 2.2, 0.3, 0.3, '#5a5d63', 0, 9, 0.3); const bag = new T.Mesh(new T.CylinderGeometry(0.9, 0.9, 4, 14), mat(pick(r, ['#d8433b', '#22242c']))); bag.position.set(0.8, 6, 1.2); g.add(bag); box(g, 0.08, 1.6, 0.08, '#9aa3ad', 0.8, 8.4, 1.2) }],
  bike: [2.4, 4.4, (g, r) => { box(g, 1, 0.4, 4, '#22242c', 0, 0.2, 2.2); box(g, 0.4, 3, 0.4, '#5a5d63', 0, 1.8, 3.4); box(g, 1.2, 0.3, 1.6, '#22242c', 0, 3.4, 3.4); box(g, 0.4, 3.6, 0.4, '#5a5d63', 0, 2, 0.8); box(g, 2, 0.25, 0.25, '#22242c', 0, 3.9, 0.8); const fw = new T.Mesh(new T.CylinderGeometry(1, 1, 0.3, 16), mat(pick(r, ['#d8433b', '#2f5aa8', '#2e9c6a']))); fw.rotation.z = Math.PI / 2; fw.position.set(0, 1.3, 1.4); g.add(fw) }],
  mirror: [8, 0.4, (g) => { const m = new T.Mesh(new T.BoxGeometry(8, 6, 0.1), new T.MeshStandardMaterial({ color: '#dfe8f2', metalness: 0.9, roughness: 0.08 })); m.position.set(0, 4.6, 0.1); g.add(m); box(g, 8.3, 6.3, 0.05, '#9aa3ad', 0, 4.6, 0.04) }],
  painting: [5, 0.4, (g, r) => { const w = 3.6 + r() * 2.4, h = 2.8 + r() * 1.8, c = document.createElement('canvas'); c.width = 256; c.height = 192; const x = c.getContext('2d'); x.fillStyle = pick(r, ['#f4f1e8', '#22242c', '#bcd7f2', '#f2c230', '#2e9c6a']); x.fillRect(0, 0, 256, 192)
      for (let i = 0; i < 6 + r() * 8; i++) { x.fillStyle = pick(r, ['#d8433b', '#2f7de8', '#f2c230', '#2e9c6a', '#b06bff', '#ff8fc8', '#22242c', '#ffffff']); const k = r(); if (k < 0.4) { x.beginPath(); x.arc(r() * 256, r() * 192, 10 + r() * 50, 0, 7); x.fill() } else if (k < 0.75) x.fillRect(r() * 220, r() * 160, 20 + r() * 90, 20 + r() * 70); else { x.beginPath(); x.moveTo(r() * 256, r() * 192); x.lineTo(r() * 256, r() * 192); x.lineTo(r() * 256, r() * 192); x.fill() } }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; box(g, w + 0.6, h + 0.6, 0.25, '#c9a23a', 0, 6.4, 0.12); const art = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: 0.8 })); art.position.set(0, 6.4, 0.26); g.add(art); box(g, 1.2, 0.5, 0.06, '#f4f1e8', w / 2 - 0.4, 6.4 - h / 2 - 0.9, 0.1) }],
  glasscase: [3, 3, (g, r) => { box(g, 3, 3.2, 3, '#f4f1e8', 0, 1.6, 1.5); const gl = new T.Mesh(new T.BoxGeometry(2.8, 2.8, 2.8), new T.MeshStandardMaterial({ color: '#dff2ff', transparent: true, opacity: 0.25, roughness: 0.05 })); gl.position.set(0, 4.6, 1.5); g.add(gl); const it = realPiece('artifact', r); if (it) { it.position.set(0, 3.2, 1.2); g.add(it) } else { const o = new T.Mesh(new T.SphereGeometry(0.7, 12, 10), mat('#c9a23a')); o.position.set(0, 4, 1.5); g.add(o) } }],
  djbooth: [7, 3, (g, r) => { box(g, 7, 3.4, 3, '#22242c', 0, 1.7, 1.5); const neon = new T.Mesh(new T.BoxGeometry(7, 0.3, 0.1), new T.MeshStandardMaterial({ color: '#ff5fb0', emissive: '#ff5fb0', emissiveIntensity: 2 })); neon.position.set(0, 2.6, 3.02); g.add(neon); for (const x of [-1.8, 1.8]) { const d = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 0.15, 18), mat('#3a3a40')); d.position.set(x, 3.5, 1.4); g.add(d) } box(g, 1.4, 0.3, 1, '#16161c', 0, 3.55, 1.4); for (const x of [-4.6, 4.6]) { box(g, 2, 6, 2, '#16161c', x, 3, 1); for (const y of [1.8, 4.2]) { const c = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 0.1, 16), mat('#3a3a40')); c.rotation.x = Math.PI / 2; c.position.set(x, y, 2.05); g.add(c) } } }],
  bar: [10, 3, (g, r) => { box(g, 10, 3.6, 3, pick(r, ['#22242c', '#7a2d4a', '#2f3a52']), 0, 1.8, 2.4); box(g, 10.2, 0.25, 3.2, '#c9a23a', 0, 3.7, 2.4); const bb = realPiece('backbar', r); if (bb) { bb.position.set(-2, 0, 0); g.add(bb) } else for (let x = -4; x <= 4; x += 0.6) { const b = new T.Mesh(new T.CylinderGeometry(0.18, 0.2, 1.2, 8), mat(pick(r, PAL.bright))); b.position.set(x, 6, 0.4); g.add(b) }
      for (let x = -4; x <= 4; x += 2.6) { const st = realPiece('barstool', r); if (st) { st.position.set(x, 0, 4.6); g.add(st) } } }],
  speaker: [2.4, 2.4, (g) => { box(g, 2.4, 7, 2.4, '#16161c', 0, 3.5, 1.2); for (const y of [2, 5]) { const c = new T.Mesh(new T.CylinderGeometry(0.85, 0.85, 0.1, 16), mat('#3a3a40')); c.rotation.x = Math.PI / 2; c.position.set(0, y, 2.45); g.add(c) } }],
  balloons: [2.4, 2, (g, r) => { for (let i = 0; i < 6; i++) { const b = new T.Mesh(new T.SphereGeometry(0.7, 12, 10), new T.MeshStandardMaterial({ color: pick(r, PAL.bright), roughness: 0.3 })); b.scale.y = 1.2; b.position.set((r() - 0.5) * 2, 7 + r() * 2.4, 0.8 + r() * 0.6); g.add(b); box(g, 0.04, b.position.y - 2, 0.04, '#ffffff', b.position.x * 0.3, (b.position.y - 2) / 2 + 1, 1) } box(g, 0.8, 1, 0.8, '#f4f1e8', 0, 0.5, 1) }],
  partytable: [6, 3, (g, r) => { box(g, 6, 0.3, 3, '#ffffff', 0, 2.9, 1.5); box(g, 6.2, 1.6, 0.05, pick(r, ['#ff8fc8', '#2f7de8', '#f2c230']), 0, 2.1, 3.02); const cake = new T.Mesh(new T.CylinderGeometry(0.9, 0.9, 0.9, 16), mat('#ff8fc8')); cake.position.set(-1.4, 3.5, 1.5); g.add(cake); const c2 = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 0.6, 16), mat('#ffffff')); c2.position.set(-1.4, 4.2, 1.5); g.add(c2); for (let i = 0; i < 5; i++) { const cup = new T.Mesh(new T.CylinderGeometry(0.2, 0.15, 0.5, 8), mat(pick(r, PAL.bright))); cup.position.set(0.4 + i * 0.5, 3.3, 1 + (i % 2) * 0.8); g.add(cup) } }],
  watercooler: [1.6, 1.6, (g, r) => { box(g, 1.4, 3, 1.4, '#f4f6f8', 0, 1.5, 0.8); const b = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 1.6, 14), new T.MeshStandardMaterial({ color: '#8fd0ff', transparent: true, opacity: 0.7 })); b.position.set(0, 3.8, 0.8); g.add(b) }],
}
// real furniture models (Polyfork, free; fetched per story by plan-scene.mjs). The seed picks one per piece; when a model
// isn't there (offline), the block version above is used.
export const ROOM_MODELS = {
  sofa: ['sofa-9c0e7e', 'breakout-sofa-module-1bb15e', 'lounge-sofa-c34b3e'], armchair: ['lounge-armchair-5a72ca'], tv: ['low-media-unit-645e61'],
  bookshelf: ['alcove-bookcase-83894d', 'library-shelf-run-570904'], plant: ['floor-houseplant-8fad17', 'potted-olive-tree-7eee05'], lamp: ['arc-floor-lamp-fa0b5f'],
  cabinet: ['sideboard-dd343b', 'chest-of-drawers-cbe3e7', 'bedside-table-3f2b80'], bed: ['bed-6e10e8'], wardrobe: ['wardrobe-f3b2f2'], desk: ['office-desk-021eb3'],
  fridge: ['fridge-freezer-fb9b5a'], counter: ['base-cabinet-run-71d050', 'worktop-run-643552'], sink: ['kitchen-sink-7ea438', 'vanity-basin-unit-3becd9'],
  lockers: ['locker-bank-1784b8'], whiteboard: ['teaching-board-7ba611'], teacherdesk: ['teacher-s-desk-381eeb'], vending: ['glass-door-drinks-fridge-21f077'],
  trash: ['kitchen-bin-ac6752', 'wastepaper-bin-8f76b5'], tub: ['bath-fad968'], toilet: ['toilet-2edbd9'], booth: ['banquette-bench-run-8e972f'],
  officedesk: ['sit-stand-desk-3ff7b8', 'bench-desk-module-23c16f'], watercooler: ['office-coffee-machine-9da5e6'],
  // centre pieces and wall pieces
  coffee: ['coffee-table-acc698'], dining: ['dining-table-7af83a'], chair: ['dining-chair-530532'], rug: ['area-rug-5c56e2', 'wool-rug-ab2bd1'], art: ['framed-wall-art-d2c8a2'],
  tvset: ['flat-screen-television-97b1f3'],
  hbed: ['hospital-bed-31132d'], ivstand: ['iv-drip-stand-20ab17'], curtain: ['privacy-curtain-panel-1e1593'], bedpanel: ['bed-head-service-panel-67f6f6'], monitor: ['vital-signs-monitor-632560'],
  wheelchair: ['wheelchair-0584dc'], waitchair: ['waiting-room-chair-5e20cc'], medcabinet: ['medicine-cabinet-a9f13d'], exam: ['examination-couch-1ab5b9'], optable: ['operating-table-af1a83'],
  surglight: ['surgical-light-7628dd'], crashcart: ['crash-cart-201b46'], wetsign: ['wet-floor-sign-d39967'], trolley: ['instrument-trolley-bb1ff7'], reception: ['reception-desk-3d6913'],
  pew: ['church-pew-dae6d7'], statue: ['founder-s-statue-71c269'], skeleton: ['dragon-skeleton-88de43'], artifact: ['clay-amphora-098d94', 'funerary-urn-688493'], armour: ['armour-stand-3d77c4', 'yoroi-armour-stand-25f9a2'],
  backbar: ['back-bar-shelf-unit-11ab89'], barstool: ['bar-stool-878f03'], celldoor: ['barred-cell-door-571e9c'], bench: ['training-bench-34f148'], candle: ['table-candle-lantern-a7b5af'], pupil: ['pupil-table-1eebd1'], pupilchair: ['stacking-pupil-chair-738aac'], lunchtable: ['folding-dining-table-7b68ce'],
}
for (const [k, ids] of Object.entries(KIT_ROOM)) ROOM_MODELS[k] = [...(ROOM_MODELS[k] ?? []), ...ids]   // the shipped kits (kits.js): more choices per piece, always there
/** Add or change a room kind: defineRoom('arcade', { must: ['vending', 'vending'], may: ['plant'], floor: ['tiles'], rug: 0, posters: ['HIGH SCORE'] }) */
POSTERS.lobby ??= ['NOW\nSHOWING', 'COMING\nSOON', 'SPACE\nQUEST', 'DINO\nPARK', 'GHOST\nHOUSE']   // film posters on the lobby walls
export function defineRoom(kind, spec) { KINDS[kind] = { may: [], floor: ['planks'], rug: 0, ...spec, must: spec.must ?? [] }; if (spec.posters) POSTERS[kind] = spec.posters; return KINDS[kind] }
export const roomKinds = () => Object.keys(KINDS)
/** The floor a room kind gets (from its spec's floor list, by the seed): { material, tex } for building.js. */
export function roomFloor(kind, r) { const K = KINDS[kind] ?? KINDS.living, TR = globalThis.FK_STYLE?.rooms?.[kind], f = TR?.floorType ?? pick(r, K.floor ?? ['planks'])
  if (f === 'checker') { const a = pick(r, ['#22242c', '#d8433b', '#2f5aa8', '#2e9c6a']); const t = tex(256, 256, (c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? a : '#f4f1e8'; c.fillRect(x * 32, y * 32, 32, 32) } }); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 4); return { material: new T.MeshStandardMaterial({ map: t, roughness: 0.6 }), tex: 'none' } }
  if (kind === 'lobby' || kind === 'cinema') return { material: new T.MeshStandardMaterial({ color: kind === 'lobby' ? '#8a1c24' : '#3a1a24', roughness: 0.9 }), tex: 'fabric' }   // cinema red carpet
  const color = TR?.floor ? TR.floor : f === 'tiles' ? pick(r, ['#e9eef2', '#f4f1e8', '#dfe8f2', '#d8dde3']) : f === 'carpet' ? pick(r, ['#9aa3ad', '#7a2d4a', '#2f3a52', '#c9b8ec', '#5a6b7d']) : f === 'rubber' ? pick(r, ['#2a2c30', '#3a3d42']) : pick(r, ['#c9a26a', '#d8c2a2', '#a07c56', '#e6d3b3'])
  if (f === 'tiles') {   // v3.8: indoor tiles are big square floor tiles with thin grout (Roblox's own Tiles material is street paving)
    const t = tex(256, 256, (c) => { c.fillStyle = color; c.fillRect(0, 0, 256, 256); c.fillStyle = 'rgba(0,0,0,0.035)'; c.fillRect(0, 0, 128, 128); c.fillRect(128, 128, 128, 128); c.fillStyle = 'rgba(90,90,100,0.35)'; for (const k of [0, 128]) { c.fillRect(k, 0, 3, 256); c.fillRect(0, k, 256, 3) } })
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(5, 5); return { material: new T.MeshStandardMaterial({ map: t, roughness: 0.35 }), tex: 'none' } }
  return { material: new T.MeshStandardMaterial({ color, roughness: f === 'tiles' ? 0.5 : 0.85 }), tex: f === 'carpet' ? 'fabric' : f === 'rubber' ? 'noise' : f } }
export const roomIsDark = (kind) => !!KINDS[kind]?.dark
// real buildings from Polyfork kits for town streets (city.js fillers): clean solid colours only, harsh patterns left out
export const TOWN_MODELS = {   // Shuriken Studio's Roleplay Town buildings (free, allowed by the studio; fetched per story, never shipped)
  home: ['sk-suburban-family-house', 'sk-cozy-starter-house', 'sk-ranch-bungalow', 'sk-sage-and-coral-duplex', 'sk-modern-grey-townhome', 'sk-modern-flat-roof-villa', 'sk-grand-white-mansion'],
  shop: ['sk-low-poly-city-cafe', 'sk-low-poly-corner-shop', 'sk-brick-city-apartment', 'sk-brick-apartment-building', 'sk-pink-fashion-boutique', 'sk-retro-burger-drive-in', 'sk-town-strip-mall-plaza', 'sk-grand-city-bank'],
}
/** The street face of a story building: a real Shuriken building stands on the street; the engine's own building (its rooms)
 * is built off the street for the scenes inside. */
export const STORY_EXTERIOR = { hospital: ['sk-low-poly-hospital'], 'police station': ['sk-town-police-station'], 'fire station': ['sk-brick-fire-station'], school: ['sk-red-brick-school'], 'high school': ['sk-red-brick-school'], university: ['sk-red-brick-school'],
  'town hall': ['sk-civic-town-hall'], library: ['sk-modern-public-library'], cinema: ['sk-classic-cinema-front'], house: ['sk-suburban-family-house', 'sk-cozy-starter-house'], diner: ['sk-retro-burger-drive-in'], cafe: ['sk-low-poly-city-cafe'],
  store: ['sk-low-poly-corner-shop'], mall: ['sk-shopping-mall-entrance'], museum: ['sk-heist-city-museum'], gallery: ['sk-heist-art-gallery'], apartment: ['sk-brick-city-apartment'], office: ['sk-brick-apartment-building'] }
export const roomModelIds = (types = []) => [...new Set([...Object.values(ROOM_MODELS).flat(), ...Object.values(VEHICLE_MODELS), ...Object.values(TOWN_MODELS).flat(), ...types.flatMap((t) => t === 'park' ? PARK_IDS : STORY_EXTERIOR[t] ?? [])])]   // furniture and vehicles fetched per story
/** A real model for a catalog piece, scaled to studs, its back at z = 0, bottom at y = 0, centred on x; null if not loaded. */
export { seatTop, settleOnSeat } from './seating.js'
import { faceToward } from './seating.js'   // the seating rules (v3.8)
/** A plain chair from blocks (when no chair model is there): a seat never exists without a chair under it. Placed turned to its desk
 * (rotation PI), the backrest at local +z ends up behind the sitter (checked from above: the backrest away from the desk). */
export function blockChair(color = '#e0603a', legs = '#2b2f38') { const o = new T.Group(); box(o, 1.9, 0.22, 1.8, color, 0, 1.9, 0); box(o, 1.9, 1.8, 0.2, color, 0, 2.9, 0.85); for (const sx of [-0.8, 0.8]) for (const sz of [-0.75, 0.75]) box(o, 0.12, 1.9, 0.12, legs, sx, 0.95, sz); return o }
// the furnishing rule for size: no piece is ever bigger than its kind allows (studs: width, height, depth), whatever model
// it is; a bigger one is scaled down to fit. Measured on the avatars: a seated kid's thighs are 2 studs up, so a table top
// sits at 2.6-3.3 and a dining table seats people round it without filling the room
export const PIECE_MAX = { dining: [9, 3.4, 5.6], lunchtable: [11, 3.4, 5.6], coffee: [6, 1.9, 4], pupil: [3.8, 3.0, 2.4], desk: [6, 3.3, 3.4], officedesk: [7, 3.3, 3.8], teacherdesk: [7, 3.3, 3.8],
  chair: [2.6, 4.6, 2.6], pupilchair: [2.4, 4.4, 2.4], barstool: [2.2, 3.8, 2.2], armchair: [4.2, 4.2, 4.2], sofa: [9.5, 4.2, 4.6], bed: [7.5, 3.4, 9.5],
  fridge: [3.8, 7.6, 3.6], counter: [4.4, 3.4, 3.4], sink: [4.4, 3.6, 3.4], stove: [4, 3.6, 3.4], cabinet: [5, 5.5, 2.6], bookshelf: [6, 8, 2.6], lamp: [2.4, 7.5, 2.4], plant: [3, 6, 3], rug: [11, 0.4, 8] }
const fitPiece = (name, m) => { const lim = PIECE_MAX[name]; if (!lim) return; const sz = new T.Box3().setFromObject(m).getSize(new T.Vector3()), k = Math.min(1, lim[0] / Math.max(sz.x, sz.z) * (sz.x >= sz.z ? 1 : lim[2] / lim[0] > 1 ? 1 : 1), lim[1] / sz.y, Math.min(lim[0], lim[2]) / Math.min(sz.x, sz.z)); if (k < 1) m.scale.multiplyScalar(k) }
function realPiece(name, r) { const ids = ROOM_MODELS[name]; if (!ids) return null; const id = pick(r, ids)
  let m; try { m = model(id) } catch { return null }
  m.scale.multiplyScalar(1.45 * ({ toilet: 1.55, chair: 1.3, pupilchair: 1.3, barstool: 1.3, waitchair: 1.3, sink: 1.2, armchair: 1.15, wheelchair: 1.3 }[name] ?? 1))   // game furniture is chunky next to the avatars; seats sized for the blocky bodies
  if (name === 'rug') { const sz0 = new T.Box3().setFromObject(m).getSize(new T.Vector3()), k = Math.min(1, 11 / Math.max(sz0.x, sz0.z)); m.scale.multiplyScalar(k) }   // rugs stay rug-sized (about 11 studs)
  fitPiece(name, m)   // the size rule (PIECE_MAX)
  const b = new T.Box3().setFromObject(m), c = b.getCenter(new T.Vector3()), sz = b.getSize(new T.Vector3()); m.position.set(-c.x, -b.min.y, -b.min.z)
  if (sz.x < sz.z && !['bed', 'tub', 'rug', 'dining', 'coffee', 'chair', 'pupilchair', 'toilet', 'armchair', 'hbed', 'exam', 'optable', 'bench', 'waitchair', 'wheelchair', 'barstool', 'sink', 'pew', 'statue', 'armour', 'skeleton', 'officedesk', 'desk', 'teacherdesk'].includes(name)) {   /* pieces you sit on, lie on or face keep their modelled front */ m.rotation.y = Math.PI / 2; const b2 = new T.Box3().setFromObject(m), c2 = b2.getCenter(new T.Vector3()); m.position.x -= c2.x; m.position.z -= b2.min.z }
  const o = new T.Group(); o.add(m); const bb = new T.Box3().setFromObject(o).getSize(new T.Vector3()); o.userData.w = bb.x; o.userData.d = bb.z; o.userData.real = id; if (name === 'rug') o.userData.carried = true; return o }   // rugs are walked on, never obstacles
// pieces that come with another piece, in its own frame: [name, side (-1 left, 1 right of it), z, turn]
const CLUSTER = { hbed: [['ivstand', 1, 0.8], ['monitor', -1, 0.4], ['curtain', 1.6, 2.5, Math.PI / 2]], optable: [['surglight', 0, 1.5], ['trolley', 1, 2], ['monitor', -1, 0.6]], exam: [['medcabinet', 0, 0], ['trolley', 1, 1]], reception: [['waitchair', 2.2, 6, Math.PI], ['waitchair', 3.2, 6, Math.PI]], bench: [['weights', 1.4, 0]] }
const KINDS = {
  museum: { must: ['painting', 'painting', 'glasscase'], may: ['painting', 'glasscase', 'armour', 'painting', 'plant'], floor: ['tiles'], rug: 0, center: ['exhibits'] },
  gallery: { must: ['painting', 'painting', 'painting'], may: ['painting', 'painting', 'plant'], floor: ['planks'], rug: 0, center: ['benches'] },
  club: { must: ['djbooth', 'bar', 'speaker', 'speaker'], may: ['sofa', 'speaker', 'balloons'], floor: ['tiles'], rug: 0, center: ['dancefloor'], dark: true },
  party: { must: ['partytable', 'balloons', 'balloons'], may: ['sofa', 'balloons', 'speaker', 'partytable'], floor: ['planks'], rug: 0, center: ['streamers'] },
  nave: { must: ['altar'], may: ['plant', 'plant', 'lamp'], floor: ['planks', 'carpet'], rug: 0, center: ['pews'] },
  shop: { must: ['fridgewall', 'cashcounter'], may: ['shelfunit', 'shelfunit', 'vending', 'plant'], floor: ['tiles'], rug: 0, center: ['aisles'] },
  ward: { must: ['hbed', 'hbed'], may: ['hbed', 'hbed', 'medcabinet', 'wheelchair', 'crashcart'], floor: ['tiles'], rug: 0 },
  surgery: { must: ['optable'], may: ['crashcart', 'medcabinet', 'monitor', 'trolley'], floor: ['tiles'], rug: 0 },
  clinic: { must: ['exam', 'desk'], may: ['medcabinet', 'waitchair', 'plant', 'wheelchair'], floor: ['tiles'], rug: 0 },
  cell: { must: ['bunk', 'toilet'], may: ['sink'], floor: ['tiles'], rug: 0, bars: true },
  garage: { must: ['lockers', 'cabinet'], may: ['lockers', 'cabinet', 'trash'], floor: ['tiles'], rug: 0 },
  meeting: { must: ['whiteboard'], may: ['plant', 'cabinet', 'watercooler'], floor: ['carpet'], rug: 0, center: ['meeting'] },
  lobby: { must: [], may: ['plant', 'plant'], floor: ['carpet'], rug: 0, center: ['concessions'], wall: '#6a1a2a', posters: ['NOW\nSHOWING', 'COMING\nSOON', 'SPACE\nQUEST', 'DINO\nPARK'] },
  reception: { must: ['reception'], may: ['plant', 'waitchair', 'waitchair', 'vending', 'watercooler', 'wetsign'], floor: ['tiles'], rug: 0 },
  lecture: { must: ['whiteboard', 'teacherdesk'], may: ['plant', 'bookshelf'], floor: ['carpet', 'planks'], rug: 0, center: ['desks'] },
  cinema: { must: [], may: [], floor: ['carpet'], rug: 0, center: ['cinema'], dark: true, noDeco: true },
  gym: { must: ['squatrack', 'dumbbells', 'treadmill', 'mirror'], may: ['bench', 'treadmill', 'punchbag', 'bike', 'bike', 'lockers', 'dumbbells'], floor: ['rubber'], rug: 0, center: ['mats'] },
  hall: { must: [], may: ['plant', 'cabinet', 'lamp'], floor: ['planks'], rug: 0.4 },
  entrance: { must: ['plant'], may: ['plant', 'trash', 'vending'], floor: ['tiles'], rug: 0 },
  living: { must: ['sofa', 'tv'], may: ['armchair', 'bookshelf', 'plant', 'plant', 'lamp', 'cabinet', 'trash'], floor: ['planks', 'planks', 'carpet', 'tiles'], rug: 0.8, center: ['coffee'] },
  bedroom: { must: ['bed'], may: ['wardrobe', 'desk', 'desk', 'bookshelf', 'plant', 'lamp', 'cabinet', 'armchair'], floor: ['planks', 'carpet', 'carpet'], rug: 0.7 },
  kitchen: { must: ['stove', 'sink', 'counter', 'fridge', 'counter', 'cabinet'], may: ['counter', 'cabinet', 'trash'],   /* a kitchen always reads as one: the stove, the sink, counters, cupboards and the fridge (a plant and a fridge alone read as an office) */ floor: ['tiles'], rug: 0, center: ['dining'] },
  classroom: { must: ['whiteboard', 'teacherdesk'], may: ['bookshelf', 'plant', 'trash', 'cabinet', 'lockers'], floor: ['planks', 'tiles'], rug: 0, center: ['desks'] },
  hallway: { must: ['lockers', 'lockers'], may: ['lockers', 'trash', 'vending', 'watercooler', 'plant'], floor: ['tiles'], rug: 0 },
  cafeteria: { must: ['counter', 'lunchtable'], may: ['vending', 'trash', 'lunchtable', 'plant'], floor: ['tiles'], rug: 0, center: ['lunch'] },
  bathroom: { must: ['toilet', 'tub', 'sink'], may: ['cabinet', 'plant', 'trash'], floor: ['tiles', 'tiles'], rug: 0.5 },
  office: { must: ['officedesk'], may: ['officedesk', 'watercooler', 'bookshelf', 'plant', 'cabinet', 'trash', 'vending'], floor: ['carpet', 'tiles'], rug: 0 },
  diner: { must: ['counter', 'booth'], may: ['booth', 'booth', 'vending', 'plant'], floor: ['tiles'], rug: 0 },
  library: { must: ['bookshelf', 'bookshelf', 'bookshelf', 'bookshelf'], may: ['bookshelf', 'bookshelf', 'plant', 'lamp', 'desk'], floor: ['carpet', 'planks'], rug: 0.3, center: ['reading'] },
}
const seedOf = (r) => (furnish.n = (furnish.n ?? 0) + 1)
function furnish(g, kind, r, fm, glass) {
  const roomId = seedOf(r)
  const K = KINDS[kind] ?? KINDS.living, placed = []
  // floor
  const fk = pick(r, K.floor)
  if (fk === 'checker') { const a = pick(r, ['#22242c', '#d8433b', '#2f5aa8', '#2e9c6a']), b = '#f4f1e8'; const t = tex(256, 256, (c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? a : b; c.fillRect(x * 32, y * 32, 32, 32) } }); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(3, 6); fm.material = new T.MeshStandardMaterial({ map: t, roughness: 0.6 }); fm.userData.tex = 'none' }
  else { fm.userData.tex = fk === 'carpet' ? 'fabric' : fk; if (fk === 'carpet') fm.material = mat(pick(r, ['#9aa3ad', '#c9b8ec', '#bcd7f2', '#d8c2a2', '#7fd1c7'])); if (fk === 'tiles') fm.material = mat(pick(r, ['#e9eef2', '#f4f1e8', '#dfe8f2'])) }
  // trim: a baseboard on every wall, sometimes a lower panel (wainscot) in a second colour with a rail on top
  { const bc = pick(r, ['#f4f1e8', '#ffffff', '#8a5a2c', '#22242c']), wain = r() < 0.45, wc = pick(r, ['#ffffff', '#f4f1e8', '#2f5aa8', '#2e9c6a', '#8a5a2c', '#d8433b'])
    const t1 = box(g, 26, 0.9, 0.12, bc, 0, 0.45, -9.93); const t2 = box(g, 0.12, 0.9, 56, bc, -12.93, 0.45, 18); const t3 = box(g, 0.12, 0.9, 56, bc, 12.93, 0.45, 18)
    for (const m of [t1, t2, t3]) m.userData.tex = 'none'
    if (wain) { for (const [w, h, dd, x, z] of [[26, 3.6, 0.08, 0, -9.97], [0.08, 3.6, 56, -12.97, 18], [0.08, 3.6, 56, 12.97, 18]]) { const m = box(g, w, h, dd, wc, x, 1.8, z); m.userData.tex = 'none'; m.castShadow = false }
      for (const [w, dd, x, z] of [[26, 0.25, 0, -9.88], [0.25, 56, -12.88, 18], [0.25, 56, 12.88, 18]]) { const m = box(g, w, 0.3, dd, '#ffffff', x, 3.65, z); m.userData.tex = 'none' } } }
  // walls: one side may get a door; windows and frames along the back
  const items = [...K.must]; const pool = [...K.may]; const extra = 6 + Math.floor(r() * 5); for (let i = 0; i < extra; i++) items.push(pick(r, pool))   // full rooms, like the OG's
  // slots: back wall x -12.6..12.6, left wall z -9.5..7, right wall z -9.5..7; shuffled
  const walls = [{ side: 'back', from: -12.6, to: 12.6, used: [] }, { side: 'left', from: -9.4, to: 6.5, used: [] }, { side: 'right', from: -9.4, to: 6.5, used: [] }]
  const fits = (wl, a, b) => a >= wl.from && b <= wl.to && wl.used.every(([u0, u1]) => b <= u0 - 0.4 || a >= u1 + 0.4)
  const mustN = K.must.length
  for (const [ii, name] of items.entries()) {
    const real = globalThis.FK_ROOM_REAL !== false ? realPiece(name, r) : null; if (!real && !F[name]) continue; const [w0, d0, build] = F[name] ?? [2, 2, () => {}], w = real ? real.userData.w : w0, d = real ? real.userData.d : d0; if (d > (name === 'bed' || name === 'tub' ? 10 : 6)) continue
    for (let tries = 0; tries < 14; tries++) {
      const wl = name === 'whiteboard' || name === 'bed' || (ii < mustN && tries < 10) ? walls[0] : pick(r, walls), span = wl.to - wl.from - w; if (span < 0) continue
      const a = wl.from + r() * span, b = a + w
      if (!fits(wl, a, b)) continue
      wl.used.push([a, b]); const o = real ?? new T.Group(); if (!real) build(o, r); const c = (a + b) / 2
      if (wl.side === 'back') { o.position.set(c, 0, -10); }
      else if (wl.side === 'left') { o.position.set(-13, 0, c); o.rotation.y = Math.PI / 2 }
      else { o.position.set(13, 0, c); o.rotation.y = -Math.PI / 2 }
      if (real && name === 'tv') { const tv = realPiece('tvset', r); if (tv) { tv.position.set(0, new T.Box3().setFromObject(real).max.y - new T.Box3().setFromObject(real).min.y, 0.3); o.add(tv) } }
      g.add(o); placed.push(name); break
    }
  }
  // wall decor in the gaps above the furniture on the back wall: windows, posters, frames, a clock
  const deco = []; const n = 2 + Math.floor(r() * 3)
  for (let i = 0; i < n * 3 && deco.length < n; i++) { const w = 2.6 + r() * 3, x = -12 + r() * (24 - w) + w / 2; if (deco.some(([x0, w0]) => Math.abs(x - x0) < (w + w0) / 2 + 0.6)) continue; deco.push([x, w]) }
  for (const [x, w] of deco) { const y = 7.4 + (r() - 0.5) * 1.2, k = r()
    if (k < 0.35 && kind !== 'bathroom' && kind !== 'hallway') windowOn(g, x, y, -9.9, w, 3.2 + r(), glass)
    else if (k < 0.75) { const [pb, pf] = pick(r, [['#fbf8ee', '#b5553a'], ['#22242c', '#ffd21f'], ['#ffd21f', '#22242c'], ['#2f5aa8', '#ffffff'], ['#d8433b', '#ffffff'], ['#f4c6d8', '#d8433b'], ['#2e9c6a', '#ffffff']]); const pl = (furnish.left ??= {})[kind + roomId] ??= [...(POSTERS[kind] ?? POSTERS.living)], txt = pl.length ? pl.splice(Math.floor(r() * pl.length), 1)[0] : 'HOME'; const s = words(txt, w, Math.min(4, w * (0.7 + r() * 0.5)), pb, pf); s.position.set(x, y, -9.95); g.add(s) }
    else if (k < 0.9) { box(g, w * 0.7, w * 0.55, 0.15, pick(r, PAL.wood), x, y, -9.95); box(g, w * 0.6, w * 0.45, 0.05, pick(r, PAL.bright), x, y, -9.85) }
    else { const ck = new T.Mesh(new T.CircleGeometry(0.9, 30), new T.MeshBasicMaterial({ color: '#fbf8ee' })); ck.position.set(x, y + 1.6, -9.92); g.add(ck); box(g, 0.1, 0.7, 0.05, '#222', x, y + 1.8, -9.88) } }
  // a door on a side wall
  if (r() < 0.8) { const sx = r() < 0.5 ? -12.95 : 12.95, z = -8 + r() * 4; box(g, 0.2, 7.6, 4, pick(r, ['#8a5a2c', '#f4f1e8', '#2f5aa8', '#2e9c6a']), sx, 3.8, z); box(g, 0.3, 0.4, 0.4, '#f2c230', sx * 0.985, 3.6, z + 1.3) }
  // the middle: a rug and kind-specific centre pieces, kept behind the actors (z < -1.5) or as desks in rows
  if (r() < K.rug) { const rg = realPiece('rug', r); if (rg) { rg.position.set((r() - 0.5) * 4, -0.04, -3 + r() * 2); g.add(rg) } else box(g, 8 + r() * 6, 0.1, 5 + r() * 3, pick(r, PAL.bright), (r() - 0.5) * 4, 0.05, 1 + r() * 2, 'fabric') }
  for (const c of K.center ?? []) {
    if (c === 'coffee') { const t = realPiece('coffee', r); if (t) { t.position.set((r() - 0.5) * 6, 0, -5); g.add(t) } else box(g, 4 + r() * 2, 1.2, 2.2, pick(r, PAL.wood), (r() - 0.5) * 6, 0.6, -4) }
    if (c === 'dining' && realPiece('dining', rng(1))) { const x = (r() - 0.5) * 6, t = realPiece('dining', r); t.position.set(x, 0, -6); g.add(t); for (const dx of [-2.2, 2.2]) { const ch = realPiece('chair', r); if (ch) { ch.position.set(x + dx, 0, -2.6); ch.rotation.y = Math.PI; g.add(ch) } } continue }
    if (c === 'dining') { const x = (r() - 0.5) * 6, col = pick(r, ['#f4f6f8', '#8a5a2c', '#f2c230']); box(g, 6, 0.3, 3, col, x, 2.7, -4.2); for (const [dx, dz] of [[-2.6, -1.2], [2.6, -1.2], [-2.6, 1.2], [2.6, 1.2]]) box(g, 0.3, 2.6, 0.3, col, x + dx, 1.3, -4.2 + dz) }
    if (c === 'readtable') { box(g, 8, 0.4, 3, '#6b4320', 0, 2.8, -4.4); for (const x of [-3.5, 3.5]) box(g, 0.4, 2.6, 2.6, '#4a2d16', x, 1.3, -4.4) }
    if (c === 'lunch') { const o = new T.Group(); F.lunchtable[2](o, r); o.position.set((r() - 0.5) * 4, 0, -6.2); g.add(o) }
    if (c === 'desks') { const col = pick(r, ['#2f7de8', '#2e9c6a', '#f2c230', '#d8433b']), cols = 2 + Math.floor(r() * 2); for (let i = 0; i < cols; i++) for (const side of [-1, 1]) { const x = side * (9.5 - i * 0), z = -5 + i * 4.5; if (Math.abs(x) > 11) continue; box(g, 3.4, 0.25, 2, '#c9a26a', x, 2.6, z); for (const sx of [-1.4, 1.4]) box(g, 0.2, 2.5, 1.8, '#6b6f7a', x + sx, 1.25, z); box(g, 1.8, 0.2, 1.6, col, x, 1.5, z + 2) } }
  }
  return placed
}

/** Furnish any room of a building (building.js): rect { x0, x1, z0, z1, y } inside the walls, ops = the door and window
 * openings on its walls ({ axis, at, c, w, kind }), keep = rects to leave empty ([x0, z0, x1, z1], e.g. the stairs).
 * Furniture goes along the back and side walls (never the front, where the camera usually is), never in a doorway or in
 * front of a window if it's tall; the middle stays clear for the actors; posters and frames fill the bare wall. */
/** A store shelf run (both sides), every product generated: cereal boxes, cans and bottles in brand colours, merged into
 * a few meshes so a whole aisle costs a handful of draw calls. L = length in studs. */
function gondola(r, L) {
  const g = new T.Group(); box(g, L, 6.2, 0.4, '#cfd4dc', 0, 3.1, 0); box(g, L, 0.5, 3.4, '#9aa3ad', 0, 0.25, 0); box(g, L + 0.4, 0.3, 3.6, '#2f5aa8', 0, 6.35, 0)
  const geos = [], brand = () => pick(r, ['#d8433b', '#2f7de8', '#2e9c6a', '#f2c230', '#b06bff', '#ff8fc8', '#19b6a6', '#f07a1a', '#ffffff'])
  const paint = (geo, c) => { const col = new T.Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = geo.attributes.position.getY(i) > 0 ? 1 : 0.8; a[i * 3] = col.r * k; a[i * 3 + 1] = col.g * k; a[i * 3 + 2] = col.b * k } geo.setAttribute('color', new T.BufferAttribute(a, 3)); return geo }
  for (const side of [-1, 1]) for (let lv = 0; lv < 4; lv++) { const y = 0.5 + lv * 1.45; box(g, L, 0.12, 1.5, '#e9eef2', 0, y, side * 0.95)
    let x = -L / 2 + 0.3; const kind = pick(r, ['box', 'can', 'bottle', 'box']), c1 = brand(), c2 = brand()
    while (x < L / 2 - 0.5) { const c = r() < 0.7 ? c1 : c2; let geo, w
      if (kind === 'box') { w = 0.7; const h = 0.9 + r() * 0.25; geo = paint(new T.BoxGeometry(w, h, 0.9), c); geo.translate(x + w / 2, y + 0.06 + h / 2, side * 0.95) }
      else if (kind === 'can') { w = 0.45; geo = paint(new T.CylinderGeometry(0.2, 0.2, 0.55, 8), c); geo.translate(x + w / 2, y + 0.34, side * 0.95) }
      else { w = 0.42; geo = paint(new T.CylinderGeometry(0.16, 0.18, 1, 8), c); geo.translate(x + w / 2, y + 0.56, side * 0.95) }
      geos.push(geo); x += w + 0.06 } }
  const m = new T.Mesh(mergeGeometries(geos), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); m.castShadow = true; g.add(m)
  const tag = words(pick(r, ['SNACKS', 'CEREAL', 'DRINKS', 'CANDY', 'PASTA', 'SODA', 'CHIPS']), 3.4, 1, '#ffd21f', '#22242c'); tag.position.set(0, 7.2, 0.2); g.add(tag)
  return g
}
/** A checkout: counter, belt, register, a little candy stand. */
function checkout(r) { const g = new T.Group(), c = pick(r, ['#2f5aa8', '#d8433b', '#22242c'])
  box(g, 7, 3.2, 2.6, c, 0, 1.6, 0); box(g, 5, 0.15, 2, '#22242c', -0.8, 3.28, 0); box(g, 1.6, 1.2, 1.2, '#22242c', 2.4, 3.9, 0); box(g, 1.3, 0.8, 0.08, '#3a7ad6', 2.4, 4.3, 0.62)
  box(g, 0.25, 5, 0.25, '#9aa3ad', 3.3, 2.5, -1); const n = words(String(1 + Math.floor(r() * 6)), 1.2, 1.2, '#ffd21f', '#22242c'); n.position.set(3.3, 5.6, -0.86); g.add(n); return g }
/** Every piece name a room can be asked for (the agent's catalog). */
export const pieceNames = () => Object.keys(F)
export function furnishRoom(g, kind, r, R, ops = [], keep = []) {
  const K = KINDS[kind] ?? KINDS.living, W = R.x1 - R.x0, D = R.z1 - R.z0, y = R.y ?? 0
  const walls = [
    { side: 'back', a: R.x0 + 0.3, b: R.x1 - 0.3, axis: 'x', at: R.z0 - 0.3, used: [], depth: Math.min(6, D * 0.3) },
    { side: 'left', a: R.z0 + 0.3, b: R.z0 + D * 0.62, axis: 'z', at: R.x0 - 0.3, used: [], depth: Math.min(5.5, W * 0.25) },
    { side: 'right', a: R.z0 + 0.3, b: R.z0 + D * 0.62, axis: 'z', at: R.x1 + 0.3, used: [], depth: Math.min(5.5, W * 0.25) },
  ]
  // doorways and windows on each wall
  for (const wl of walls) for (const o of ops) if (o.axis === wl.axis && Math.abs(o.at - wl.at) < 0.8) wl.used.push([o.c - o.w / 2 - (o.kind === 'door' ? 1.6 : 0), o.c + o.w / 2 + (o.kind === 'door' ? 1.6 : 0), o.kind])
  const free = (wl, a, b, h, relax) => a >= wl.a && b <= wl.b && wl.used.every(([u0, u1, k]) => (k === 'window' && (h < 4.8 || relax)) || b <= u0 - 0.3 || a >= u1 + 0.3)   // beds and sofas may stand under a window
  const inKeep = (x0, z0, x1, z1) => keep.some(([k0, l0, k1, l1]) => x0 < k1 && x1 > k0 && z0 < l1 && z1 > l0)
  // v3.8: the agent's own list for this room ("pieces" on the place) comes first and is placed like a must-have; "only"
  // drops the random extras so the room holds just what the story needs (fewer things to read, nothing in the way)
  const WANT = globalThis.FK_ROOM_WANT?.[globalThis.FK_ROOM_NAME] ?? globalThis.FK_ROOM_WANT?.[kind], wantP = (WANT?.pieces ?? []).filter((n) => !(K.center ?? []).includes(n))
  const items = [...wantP, ...K.must.filter((n) => !wantP.includes(n))], nMust = items.length, pool = [...K.may], extra = WANT?.only ? 0 : Math.max(2, Math.round((W * D) / 90)) + Math.floor(r() * 3)
  for (let i = 0; i < extra; i++) items.push(pick(r, pool))
  for (const [ii, name] of items.entries()) {
    const real = globalThis.FK_ROOM_REAL !== false ? realPiece(name, r) : null; if (!real && !F[name]) continue   // a model-only piece that isn't downloaded
    const [w0, d0, build] = F[name] ?? [2, 2, () => {}]
    const o = real ?? new T.Group(); if (!real) build(o, r)
    const bb = new T.Box3().setFromObject(o), w = real ? real.userData.w : w0, d = real ? real.userData.d : d0, h = bb.max.y - bb.min.y
    const must = ii < nMust
    for (let t = 0; t < (must ? 40 : 16); t++) {
      const relax = must && t >= 16   // a must-have that didn't fit gets a second chance with looser rules
      const wl = (name === 'whiteboard' || name === 'bed' || (must && t < 8)) && !relax ? walls[0] : pick(r, walls)
      if (d > wl.depth + (name === 'bed' ? 6 : 0.5) + (relax ? 4 : 0)) continue
      const span = wl.b - wl.a - w; if (span < 0) continue
      const a = wl.a + r() * span, b = a + w; if (!free(wl, a, b, h, relax)) continue
      const c = (a + b) / 2
      const fx0 = wl.side === 'back' ? a : wl.side === 'left' ? R.x0 : R.x1 - d, fx1 = wl.side === 'back' ? b : wl.side === 'left' ? R.x0 + d : R.x1
      const fz0 = wl.side === 'back' ? R.z0 : a, fz1 = wl.side === 'back' ? R.z0 + d : b
      if (inKeep(fx0, fz0, fx1, fz1)) continue
      wl.used.push([a, b, 'item'])
      if (wl.side === 'back') o.position.set(c, y, R.z0)
      else if (wl.side === 'left') { o.position.set(R.x0, y, c); o.rotation.y = Math.PI / 2 }
      else { o.position.set(R.x1, y, c); o.rotation.y = -Math.PI / 2 }
      if (['teacherdesk', 'officedesk'].includes(name)) { const nx = wl.side === 'left' ? 1 : wl.side === 'right' ? -1 : 0, nz = wl.side === 'back' ? 1 : 0, gap = 4.2; o.position.x += nx * (d + gap); o.position.z += nz * (d + gap); o.rotation.y += Math.PI }   // a teacher's or a boss's desk stands out from the wall, its chair side to the wall: whoever works there sits facing the room (filmed from the front, like the shorts), never with their back to the camera
      if (real && name === 'tv') { const tv = realPiece('tvset', r); if (tv) { tv.position.set(0, h, 0.3); o.add(tv) } }
      for (const [cn, cx2, cz2, ry] of CLUSTER[name] ?? []) { if (r() < 0.15) continue; const cp = realPiece(cn, r) ?? (F[cn] ? (() => { const q = new T.Group(); F[cn][2](q, r); return q })() : null); if (!cp) continue; cp.position.set(cx2 * (w / 2 + 1.2), 0, cz2 ?? 0.2); if (ry) cp.rotation.y = ry; o.add(cp) }   // a bed brings its drip, monitor and curtain
      g.add(o); R.items?.push({ name, obj: o, w, d, h }); break
    }
  }
  // the bare wall above: posters, frames, a clock (back wall and sides), clear of windows and doors
  const TRm = globalThis.FK_STYLE?.rooms?.[kind]; const posters = [...(TRm?.signs?.map((x) => String(x).replace(/\s*\|\s*/g, '\n')) ?? POSTERS[kind] ?? POSTERS.living)]   // the taste's own wall signs ('READ | EVERY DAY' breaks a line)
  if (!K.noDeco) for (const wl of walls) for (let i = 0, n = 0; i < 8 && n < (wl.side === 'back' ? 3 : 1); i++) {
    const w = 2.4 + r() * 2.6, a = wl.a + r() * Math.max(0, wl.b - wl.a - w), b = a + w; if (!wl.used.every(([u0, u1, k]) => k === 'item' || b <= u0 - 0.5 || a >= u1 + 0.5)) continue
    wl.used.push([a, b, 'deco']); n++; const c = (a + b) / 2, yy = y + 7.4 + (r() - 0.5), k = r(); let m
    if (k < 0.55 && posters.length) { const [pb, pf] = pick(r, [['#fbf8ee', '#b5553a'], ['#22242c', '#ffd21f'], ['#ffd21f', '#22242c'], ['#2f5aa8', '#ffffff'], ['#d8433b', '#ffffff'], ['#f4c6d8', '#d8433b'], ['#2e9c6a', '#ffffff']]); m = words(posters.splice(Math.floor(r() * posters.length), 1)[0], w, Math.min(3.6, w * 0.9), pb, pf) }
    else if (k < 0.85) { const a2 = realPiece('art', r); if (a2) { m = a2; m.rotation.x = 0 } else { m = new T.Group(); box(m, w * 0.7, w * 0.55, 0.15, pick(r, PAL.wood), 0, 0, 0); box(m, w * 0.6, w * 0.45, 0.05, pick(r, PAL.bright), 0, 0, 0.1) } }
    else { m = new T.Group(); const ck = new T.Mesh(new T.CircleGeometry(0.9, 30), new T.MeshBasicMaterial({ color: '#fbf8ee' })); m.add(ck); box(m, 0.1, 0.7, 0.05, '#222', 0, 0.2, 0.04) }
    if (wl.side === 'back') m.position.set(c, yy, R.z0 + 0.08)
    else if (wl.side === 'left') { m.position.set(R.x0 + 0.08, yy, c); m.rotation.y = Math.PI / 2 }
    else { m.position.set(R.x1 - 0.08, yy, c); m.rotation.y = -Math.PI / 2 }
    m.traverse((o) => { o.userData.wallDeco = true }); g.add(m)   // a poster, a frame, a clock: what the story hangs on a wall keeps clear of it
  }
  // centre layouts for halls: pews with an aisle, a meeting table, rows of desks, gym mats (behind the acting spot)
  for (const c of K.center ?? []) {
    const cx = (R.x0 + R.x1) / 2, zA = R.z0 + Math.min(D * 0.22, 7), zB = R.z0 + D * 0.58
    if (c === 'pews' && realPiece('pew', rng(1))) { for (let z = zA + 2; z < zB; z += 4.4) for (const sd of [-1, 1]) { const pw = realPiece('pew', r); pw.rotation.y = 0; const bb = new T.Box3().setFromObject(pw).getSize(new T.Vector3()); pw.position.set(cx + sd * (bb.x / 2 + 2.4), y, z); g.add(pw); R.items?.push({ name: 'pew', obj: pw, w: bb.x, d: bb.z, h: bb.y }) } for (const sd of [-1, 1]) { const cd = realPiece('candle', r); if (cd) { cd.scale.multiplyScalar(2.5); cd.position.set(cx + sd * 3, y + 3.3, R.z0 + 1.6); g.add(cd) } } continue }
    if (c === 'pews') for (let z = zA + 2; z < zB; z += 4.2) for (const sd of [-1, 1]) { const w0 = Math.min(10, W / 2 - 5); const pw = new T.Group(); box(pw, w0, 0.5, 1.6, '#8a5a2c', 0, 1.6, 0); box(pw, w0, 2.4, 0.4, '#6b4320', 0, 2.6, 0.8); for (const x of [-w0 / 2 + 0.3, w0 / 2 - 0.3]) box(pw, 0.4, 1.6, 1.6, '#6b4320', x, 0.8, 0); pw.position.set(cx + sd * (w0 / 2 + 2.4), y, z); g.add(pw); R.items?.push({ name: 'pew', obj: pw, w: w0, d: 1.6, h: 2.4 }) }
    if (c === 'meeting') { const L = Math.min(16, W - 12); const tb = new T.Group(); box(tb, L, 0.4, 4.4, pick(r, ['#8a5a2c', '#f4f6f8', '#22242c']), 0, 2.8, 0); for (const x of [-L / 2 + 1, L / 2 - 1]) box(tb, 0.6, 2.6, 3.4, '#5a5d63', x, 1.3, 0); tb.position.set(cx, y, zA + 4); g.add(tb); R.items?.push({ name: 'meetingtable', obj: tb, w: L, d: 4.4, h: 3 }) }
    if (c === 'desks') for (let z = zA + 1; z < zB; z += 5.6) for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) { const x = cx + sd * (5 + k * 5); if (Math.abs(x - cx) > W / 2 - 3) continue; const DS = globalThis.FK_STYLE?.rooms?.[kind]?.desks, ch0 = DS ? (() => { const o3 = new T.Group(); box(o3, 1.9, 0.22, 1.8, DS.chair ?? '#e0603a', 0, 1.9, 0); box(o3, 1.9, 1.8, 0.2, DS.chair ?? '#e0603a', 0, 2.9, 0.85); for (const sx of [-0.8, 0.8]) for (const sz of [-0.75, 0.75]) box(o3, 0.12, 1.9, 0.12, DS.legs ?? '#2b2f38', sx, 0.95, sz); return o3 })() : (realPiece('pupilchair', r) ?? blockChair()); if (ch0) { ch0.position.set(x, y, z + 2.3); ch0.rotation.y = Math.PI; g.add(ch0) } { const mk = new T.Object3D(); mk.position.set(x, y, z + 2.3); mk.rotation.y = Math.PI; g.add(mk); (R.seats ??= []).push({ obj: mk, chair: ch0 }) }   /* a seat a background student can take (the taste's crowd) */ const dk = (DS ? null : realPiece('pupil', r)) ?? (() => { const o2 = new T.Group(); box(o2, 3.6, 0.28, 2.2, DS?.top ?? '#c9a26a', 0, 2.6, 0); for (const sx of [-1.5, 1.5]) for (const sz of [-0.85, 0.85]) box(o2, 0.18, 2.5, 0.18, DS?.legs ?? '#6b6f7a', sx, 1.25, sz); return o2 })();   /* the taste's desks: a wood top on thin dark legs, its colours */ dk.position.set(x, y, z); g.add(dk); R.seats[R.seats.length - 1].desk = dk; if (ch0) faceToward(ch0, dk) }   /* the furnishing rule: every chair faces its desk (seating.js) */
    if (c === 'aisles') { const rows = Math.max(1, Math.min(3, Math.floor((zB - zA) / 7))), L = Math.min(14, W / 2 - 4); for (let i = 0; i < rows; i++) for (const sd of [-1, 1]) { const gd = gondola(r, L); gd.position.set(cx + sd * (L / 2 + 2.6), y, zA + 2 + i * 7); g.add(gd); R.items?.push({ name: 'gondola', obj: gd, w: L, d: 3, h: 6.4 }) }
      const ck = checkout(r); ck.position.set(R.x0 + 6, y, R.z1 - 9); g.add(ck); R.items?.push({ name: 'checkout', obj: ck, w: 7, d: 3, h: 4 }) }
    if (c === 'exhibits') { const sk = realPiece('skeleton', r) ?? realPiece('statue', r); if (sk) { const bb = new T.Box3().setFromObject(sk).getSize(new T.Vector3()); const k = Math.min(1, (W - 12) / bb.x, 12 / bb.z); sk.scale.multiplyScalar(k); const plinth = new T.Group(); box(plinth, bb.x * k + 2, 0.8, bb.z * k + 2, '#f4f1e8', 0, 0.4, 0); sk.position.set(0, 0.8, -bb.z * k / 2); plinth.add(sk); plinth.position.set(cx, y, zA + bb.z * k / 2 + 2); g.add(plinth)
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = cx + dx * (bb.x * k / 2 + 2), pz = zA + bb.z * k / 2 + 2 + dz * (bb.z * k / 2 + 2); box(g, 0.25, 3, 0.25, '#c9a23a', px, y + 1.5, pz) } for (const [ax, az, len, rot] of [[0, -1, bb.x * k + 4, 0], [0, 1, bb.x * k + 4, 0], [-1, 0, bb.z * k + 4, 1], [1, 0, bb.z * k + 4, 1]]) { const rp = box(g, rot ? 0.12 : len, 0.12, rot ? len : 0.12, '#c8392f', cx + ax * (bb.x * k / 2 + 2), y + 2.6, zA + bb.z * k / 2 + 2 + az * (bb.z * k / 2 + 2)); rp.userData.tex = 'none' } }
      for (const sd of [-1, 1]) { const st = realPiece(r() < 0.5 ? 'statue' : 'armour', r); if (st) { box(g, 3.4, 1.4, 3.4, '#f4f1e8', cx + sd * (W / 2 - 6), y + 0.7, zB - 2); st.position.set(cx + sd * (W / 2 - 6), y + 1.4, zB - 3.2); g.add(st) } } }
    if (c === 'benches') for (const sd of [-1, 1]) box(g, 7, 1.6, 2, '#8a5a2c', cx + sd * 5, y + 0.8, zA + 5)
    if (c === 'dancefloor') { const n = 6, tsz = 2.2, x0 = cx - (n * tsz) / 2, z0 = zA + 1; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const col = pick(r, ['#ff5fb0', '#2f7de8', '#f2c230', '#2e9c6a', '#b06bff', '#19b6a6']), t = new T.Mesh(new T.BoxGeometry(tsz - 0.1, 0.12, tsz - 0.1), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9 })); t.position.set(x0 + (i + 0.5) * tsz, y + 0.06, z0 + (j + 0.5) * tsz); t.userData.tex = 'none'; g.add(t) }
      const ball = new T.Mesh(new T.IcosahedronGeometry(1.3, 1), new T.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.15, flatShading: true })); ball.position.set(cx, y + 10, z0 + n * tsz / 2); g.add(ball); box(g, 0.06, 1.2, 0.06, '#9aa3ad', cx, y + 11.4, z0 + n * tsz / 2)
      for (let i = 0; i < 4; i++) { const sp = new T.SpotLight(pick(r, ['#ff5fb0', '#2f7de8', '#b06bff', '#19b6a6']), 60, 30, 0.5, 0.6); sp.position.set(cx + (i - 1.5) * 5, y + 11, z0); sp.target.position.set(cx + (i - 1.5) * 3, y, z0 + 6); g.add(sp, sp.target) } }
    if (c === 'streamers') for (let i = 0; i < 8; i++) { const x = R.x0 + 2 + r() * (W - 4); for (let k = 0; k < 10; k++) { const fl = new T.Mesh(new T.ConeGeometry(0.4, 0.8, 3), mat(pick(r, PAL.bright))); fl.rotation.x = Math.PI; fl.position.set(x + k * 0.9 - 4, y + 10.6 - Math.sin((k / 9) * Math.PI) * 1.2, R.z0 + 2 + i * (D - 4) / 8); g.add(fl) } }
    if (c === 'reading') for (let z = zA + 2; z < zB; z += 6) { box(g, 8, 0.35, 3.4, '#6b4320', cx, y + 2.8, z); for (const x of [-3.5, 3.5]) box(g, 0.4, 2.6, 3, '#4a2d16', cx + x, y + 1.3, z); for (const x of [-2.5, 2.5]) { const lp = new T.Mesh(new T.ConeGeometry(0.6, 0.6, 12, 1, true), new T.MeshStandardMaterial({ color: '#2e9c6a', emissive: '#ffe9a0', emissiveIntensity: 0.4, side: T.DoubleSide })); lp.position.set(cx + x, y + 4.4, z); g.add(lp); box(g, 0.12, 1.2, 0.12, '#c9a23a', cx + x, y + 3.6, z) } }
    if (c === 'concessions') {   // the cinema lobby's counters in a row behind where people stand, facing the camera: tickets, popcorn, snacks, a menu board, queue ropes
      const row = ['ticketdesk', 'popcorn', 'snackbar'], ws = row.map((n) => F[n][0]), total = ws.reduce((a, b) => a + b, 0) + 3 * (row.length - 1), zR = R.z0 + Math.min(D * 0.3, 8)
      let x = cx - total / 2; for (const [k, n] of row.entries()) { const pg = new T.Group(); F[n][2](pg, r); pg.position.set(x + ws[k] / 2, y, zR - F[n][1] / 2); g.add(pg); R.items?.push({ name: n, obj: pg, w: ws[k], d: F[n][1], h: 8 }); x += ws[k] + 3 }
      const gold = new T.MeshStandardMaterial({ color: '#c9a23a', roughness: 0.35, metalness: 0.7 }); for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const px = cx - total / 2 + 3 + k * 2.6, pz = zR + 4 + sd * 1.6, post = new T.Mesh(new T.CylinderGeometry(0.12, 0.2, 2.4, 10), gold); post.position.set(px, y + 1.2, pz); g.add(post); if (k < 2) { const rope = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 2.6, 8), mat('#8a1c24')); rope.rotation.z = Math.PI / 2; rope.position.set(px + 1.3, y + 2.1, pz); g.add(rope) } } }
    if (c === 'cinema') {   // a real cinema: the film glowing on a big screen between red curtains, stadium rows rising to the back with a lit aisle, a projector beam, red acoustic walls, sconces, exit signs
      const v = R.view ?? -1, zW = v > 0 ? R.z1 : R.z0, dr = -v, door = ops.find((o) => o.kind === 'door' && o.axis === 'x' && Math.abs(o.at - zW) < 1.2)   // the screen on the wall the camera looks toward; rows rise away from it (dr: into the room)
      let sx0 = R.x0 + 3, sx1 = R.x1 - 3; if (door) { const a = door.c - door.w / 2 - 2, b = door.c + door.w / 2 + 2; if (a - sx0 > sx1 - b) sx1 = a; else sx0 = b }   // never over the door
      const sw = Math.min(sx1 - sx0, 30), sh = sw * 0.42, sy = y + 3.4 + sh / 2, zs = zW + dr * 0.6, scx = (sx0 + sx1) / 2
      const fc = document.createElement('canvas'); fc.width = 512; fc.height = 216; const fx = fc.getContext('2d'), film = pick(r, ['sunset', 'space', 'ocean'])
      const sky = fx.createLinearGradient(0, 0, 0, 216); if (film === 'space') { sky.addColorStop(0, '#0a0a2a'); sky.addColorStop(1, '#3a1a5a') } else if (film === 'ocean') { sky.addColorStop(0, '#3ab0e8'); sky.addColorStop(1, '#bfe9ff') } else { sky.addColorStop(0, '#ff7a3a'); sky.addColorStop(1, '#ffd28a') } fx.fillStyle = sky; fx.fillRect(0, 0, 512, 216)
      if (film === 'space') { fx.fillStyle = '#ffffff'; for (let i = 0; i < 90; i++) fx.fillRect(r() * 512, r() * 216, 2, 2); fx.fillStyle = '#ff9a3a'; fx.beginPath(); fx.arc(380, 90, 52, 0, 7); fx.fill(); fx.fillStyle = '#e8e8f0'; fx.beginPath(); fx.moveTo(120, 150); fx.lineTo(200, 120); fx.lineTo(120, 100); fx.closePath(); fx.fill(); fx.fillStyle = '#ffb02e'; fx.beginPath(); fx.moveTo(120, 140); fx.lineTo(70, 125); fx.lineTo(120, 110); fx.fill() }
      else if (film === 'ocean') { fx.fillStyle = '#ffe36a'; fx.beginPath(); fx.arc(420, 50, 28, 0, 7); fx.fill(); fx.fillStyle = '#1f6fb8'; fx.fillRect(0, 130, 512, 86); fx.fillStyle = '#5a6b7d'; fx.beginPath(); fx.moveTo(150, 135); fx.quadraticCurveTo(250, 40, 360, 135); fx.fill(); fx.fillStyle = '#ffffff'; for (let i = 0; i < 6; i++) fx.fillRect(40 + i * 80, 150 + (i % 2) * 20, 40, 4) }
      else { fx.fillStyle = '#fff3b0'; fx.beginPath(); fx.arc(256, 150, 60, 0, 7); fx.fill(); fx.fillStyle = '#7a3a5a'; fx.beginPath(); fx.moveTo(0, 216); for (let x = 0; x <= 512; x += 32) fx.lineTo(x, 150 + Math.sin(x * 0.03) * 22); fx.lineTo(512, 216); fx.fill(); fx.fillStyle = '#2a1a2a'; fx.fillRect(330, 80, 26, 90); fx.beginPath(); fx.arc(343, 70, 20, 0, 7); fx.fill() }
      const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace; const scr = new T.Mesh(new T.PlaneGeometry(sw, sh), new T.MeshBasicMaterial({ map: ft })); scr.position.set(scx, sy, zs + dr * 0.3); if (dr < 0) scr.rotation.y = Math.PI; scr.userData.tex = 'none'; g.add(scr)
      box(g, sw + 1.4, sh + 1.4, 0.3, '#0e0e12', scx, sy, zs, 'none'); for (const sd of [-1, 1]) box(g, 2, sh + 5, 1, '#8a1c24', scx + sd * (sw / 2 + 1.4), y + (sh + 5) / 2, zs + dr * 0.8, 'fabric').userData.cut = true; box(g, sw + 5, 1.6, 1, '#8a1c24', scx, sy + sh / 2 + 1.3, zs + dr * 0.8, 'fabric').userData.cut = true   /* wall decor counts as wall: the cutaway hides it, it never blocks the lens */
      box(g, sx1 - sx0 + 4, 1, 3.4, '#22161a', scx, y + 0.5, zW + dr * 2.2, 'planks')   // the stage under the screen
      const seat = pick(r, ['#b5222c', '#8a1c24', '#2f3a8a']), AW = Math.min(9.5, W * 0.22),   /* a wide centre aisle: room for the people and the camera, the screen in view */ zEnd = v > 0 ? R.z0 : R.z1   // aisle half-width
      for (let k0 = 9, row = 0; k0 < Math.abs(zEnd - zW) - 7; k0 += 3.8, row++)   /* a walkway along the back wall, from the doors to the aisle */ { const z = zW + dr * k0, rise = row * 0.55
        for (const sd of [-1, 1]) { const xa = cx + sd * AW, xb = sd < 0 ? R.x0 + 1.2 : R.x1 - 1.2, wRow = Math.abs(xb - xa)
          if (rise) box(g, wRow, rise, 3.8, '#2a1a1e', (xa + xb) / 2, y + rise / 2, z + dr * 0.2, 'carpet')
          const rowG = new T.Group(); for (let k = 0, x = xa + sd * 1.3; Math.abs(x - xa) < wRow - 1.1; x += sd * 2.3, k++) { const ch = new T.Group(); box(ch, 2, 0.6, 1.8, seat, 0, 1.4, 0, 'fabric'); box(ch, 2, 2.3, 0.4, seat, 0, 2.6, 0.8, 'fabric'); for (const ax of [-1.05, 1.05]) box(ch, 0.25, 1.4, 1.8, '#1c1c22', ax, 1.1, 0); ch.position.set(x, y + rise, z); if (dr < 0) ch.rotation.y = Math.PI; rowG.add(ch) }
          g.add(rowG); R.items?.push({ name: 'seats', obj: rowG, w: wRow, d: 3.8, h: 4 + rise }) }
        for (const sd of [-1, 1]) { const st = new T.Mesh(new T.BoxGeometry(0.5, 0.12, 0.3), new T.MeshStandardMaterial({ color: '#fff2b0', emissive: '#ffcc55', emissiveIntensity: 1.4 })); st.position.set(cx + sd * (AW - 0.3), y + rise + 0.12, z + dr * 1.9); g.add(st) } }
      for (const sd of [-1, 1]) { const xw = sd < 0 ? R.x0 + 0.25 : R.x1 - 0.25; for (let z = Math.min(R.z0, R.z1) + 4; z < Math.max(R.z0, R.z1) - 2; z += 4.5) { const p = box(g, 0.4, 6.4, 3.4, '#5a1820', xw, y + 5.2, z, 'fabric'); p.castShadow = false; p.userData.cut = true }
        for (let z = R.z0 + 6; z < R.z1 - 2; z += 9) { const sc = new T.Mesh(new T.BoxGeometry(0.4, 1, 1.4), new T.MeshStandardMaterial({ color: '#ffe8b0', emissive: '#ffb84a', emissiveIntensity: 1.1 })); sc.position.set(xw - sd * 0.2, y + 9.2, z); sc.userData.cut = true; g.add(sc) } }
      { const sm = new T.MeshBasicMaterial({ color: '#fff6d8' }); for (let i = 0; i < 70; i++) { const st = new T.Mesh(new T.SphereGeometry(0.09 + r() * 0.07, 6, 4), sm); st.position.set(R.x0 + 1 + r() * (W - 2), y + 11.55, R.z0 + 1 + r() * (D - 2)); g.add(st) } }   // a starry ceiling
      for (const sd of [-1, 1]) { const ex = words('EXIT', 2.2, 0.9, '#1fae4a', '#ffffff'); ex.position.set(sd < 0 ? R.x0 + 0.5 : R.x1 - 0.5, y + 10.2, zEnd - dr * 2.5); ex.rotation.y = sd < 0 ? Math.PI / 2 : -Math.PI / 2; ex.traverse((m) => { m.userData.cut = true }); g.add(ex) }
      { const len = D - 2.5, beam = new T.Mesh(new T.ConeGeometry(sw * 0.5, len, 32, 1, true), new T.MeshBasicMaterial({ color: '#cfe3ff', transparent: true, opacity: 0.07, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); beam.rotation.x = -Math.PI / 2; beam.position.set(scx, y + 9.6 - (9.6 - (sy - y)) / 2, zW + dr * (1 + len / 2)); beam.rotation.x = dr * (-Math.PI / 2 + Math.atan2(9.6 - (sy - y), len)); beam.userData.tex = 'none'; beam.userData.fx = true; g.add(beam); box(g, 1.6, 1.2, 1.2, '#22242c', scx, y + 9.6, zEnd - dr * 0.8) } }

    if (c === 'mats') for (const sd of [-1, 1]) box(g, 6, 0.3, 9, pick(r, ['#2f5aa8', '#d8433b', '#2e9c6a']), cx + sd * 6, y + 0.15, zA + 6)
  }
  // a dining table in a kitchen that has room for it (somewhere to eat)
  if (kind === 'kitchen' && D > 16 && W > 18) { const t = realPiece('dining', r); if (t) { const bb = new T.Box3().setFromObject(t).getSize(new T.Vector3()); t.position.set((R.x0 + R.x1) / 2 + (r() - 0.5) * 4, y, R.z0 + D * 0.42); g.add(t); R.items?.push({ name: 'dining', obj: t, w: bb.x, d: bb.z, h: bb.y }) } }
  // a rug in the middle sometimes
  if (r() < K.rug) { const rg = realPiece('rug', r); if (rg) { rg.position.set((R.x0 + R.x1) / 2 + (r() - 0.5) * 3, y, R.z0 + D * 0.35); const rh = new T.Box3().setFromObject(rg); rg.position.y = y + 0.03 - (rh.max.y - rh.min.y); g.add(rg)   /* its top just above the floor: people stand on it, never sink into it */ } }
}

export function indoor({ kind = 'living', at = [300, 0, 0], seed = 1, wall, floor, night = false } = {}) {
  const R = ROOMS[kind]; if (!R) throw new Error(`indoor: unknown kind "${kind}". Use ${ROOM_KINDS.join(', ')}.`)
  const g = new T.Group(), r = rng(seed), W = wall ?? (['living', 'bedroom', 'classroom', 'kitchen', 'hallway', 'cafeteria', 'bathroom', 'office'].includes(kind) ? ['#c3b4ef', '#bfe6e0', '#bcd7f2', '#eef0f4', '#f4c6d8', '#cde8b5', R.wall][seed % 7] : R.wall), F = floor ?? (['living', 'bedroom'].includes(kind) ? ['#d8c2a2', '#e6d3b3', '#cfd6de', '#c9a27a', R.floor][Math.floor(seed / 7) % 5] : R.floor),   /* a seed changes the room's colours too (the OG rooms: lilac, mint, sky, white, pink walls) */ glass = night ? '#1a2248' : '#bfe3ff'; g.position.set(...at)
  const fl = kind === 'diner' ? new T.MeshStandardMaterial({ map: (() => { const t = tex(256, 256, (c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? '#22242c' : '#f4f1e8'; c.fillRect(x * 32, y * 32, 32, 32) } }); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 2); return t })(), roughness: 0.5 }) : mat(F, 0.8)
  const fm = new T.Mesh(new T.BoxGeometry(26, 0.4, 56), fl); fm.userData.tex = kind === 'classroom' ? 'tiles' : 'planks'; fm.position.y = -0.2; fm.position.z = 18;   /* the floor, walls and ceiling run on 36 studs past the open side: a wide camera never sees the black void under the room */ fm.receiveShadow = true; g.add(fm)
  const back = box(g, 26, 12, 0.4, W, 0, 6, -10.2); const wl = box(g, 0.4, 12, 56, W, -13.2, 6, 18), wr = box(g, 0.4, 12, 56, W, 13.2, 6, 18), top = box(g, 26.8, 0.4, 56.4, '#f4f1e8', 0, 12.2, 18)
  for (const m of [back, wl, wr, top]) m.castShadow = false
  for (const m of [back, wl, wr]) { m.userData.tex = 'none'; m.material = new T.MeshStandardMaterial({ color: W, roughness: 0.92 }) }   // flat clean paint like the OG rooms (no mottled texture)
  top.userData.tex = 'none'
  box(g, 26, 0.6, 0.2, '#f4f1e8', 0, 0.3, -9.95)
  for (const x of [-7, 0, 7]) { const l = new T.PointLight(R.light, 22, 50, 1.3); l.position.set(x, 10, x ? 2 : 8); g.add(l) }   // bright, even and white like the OG rooms
  furnish(g, kind, r, fm, glass)   // procedural: a different room for every seed
  texturize(g)
  g.userData.world = true // the frame check measures it for people standing inside the furniture
  ;(globalThis.FK_PLACES ??= []).push({ build: `room:${kind}`, theme: null, seed, models: [] })
  return g
}
