// Directing helpers: the things every scene needs, so a scene is only its story. See api.md.
//   create:  await loadFonts(); box(...); sign(...)
//   update:  const d = direct(env, cast)   -> d.show, d.cam, d.closeUp, d.at, d.cut, d.hop, d.gest, d.pop, d.talk, d.big, d.done
//   overlay: captions(env)
import { seatIssues } from './seating.js'
import { T, D, cl } from './core.js'
import { clearSpot, fits, camClear, smartCam, camInside, navPath, along, groundAt, ballistic, solids } from './game.js'
import { burstAt, resetBursts } from './burst.js'
import { familyOf, act, smooth, unclip, playEmote, EMOTES } from './act.js'
import { collisions as collisionsOf } from './check.js'
import { mouthAt } from './lipsync.js'
import { prop } from './props.js'
import { report, banner } from './check.js'
import { loadSurfaces } from './places.js'

/** Load the caption font. Call once at the top of create(). */
/** The face pack (faces/pack.json + its PNGs): loaded once, then every face is drawn from it. */
async function loadFacePack() {
  if (globalThis.FK_FACEPACK !== undefined || globalThis.FK_PIXEL_FACES) return
  try { const pack = await (await fetch('/faces/pack.json')).json(), img = {}, names = new Set()
    for (const f of Object.values(pack.faces)) for (const n of f) if (n) names.add(n)
    for (const l of Object.values(pack.talk)) for (const n of l) names.add(n)
    const cat = await fetch('/faces/catalog.json').then((r) => r.json()).catch(() => null)   // v3.8: every eyes / mouth / decal piece, tagged by mood (facepair.js)
    if (cat) for (const k of ['eyes', 'mouths', 'decals']) for (const v of Object.values(cat[k])) { names.add(v.file); if (v.blink) names.add(v.blink) }
    if (cat) for (const l of Object.values(cat.talk)) for (const n of l) names.add(n)
    await Promise.all([...names].map((n) => new Promise((ok) => { const im = new Image(); im.onload = () => { img[n] = im; ok() }; im.onerror = ok; im.src = `/faces/${n}` })))
    globalThis.FK_FACEPACK = { pack, img, cat } } catch { globalThis.FK_FACEPACK = null }
}
export async function loadFonts() {
  await loadFacePack()
  for (const [w, f] of [['600', 'SemiBold'], ['700', 'Bold']]) { const ff = new FontFace('Montserrat', `url(/fonts/Montserrat-${f}.ttf)`, { weight: w }); await ff.load(); document.fonts.add(ff) }
  try { const lf = new FontFace('Lilita One', 'url(/fonts/LilitaOne-Regular.ttf)'); await lf.load(); document.fonts.add(lf) } catch { console.log('caption font LilitaOne-Regular.ttf missing: captions fall back to Montserrat') }   // the game caption font
  await loadSurfaces() // the photo textures for world(), indoor() and texturize()
}
export const mat = (color, rough = 0.8) => new T.MeshStandardMaterial({ color, roughness: rough })
/** A block: size w (x), h (y), d (z), centred at x, y, z inside parent. */
export function box(parent, w, h, d, color, x, y, z) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }
/** A flat sign w x h studs with words on it. Lines are split with \n. The text is shrunk until it fits. */
export function sign(text, w, h, bg = '#111', fg = '#fff', size = 90) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w); const g = c.getContext('2d'), lines = String(text).split('\n')
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height)
  const fits = () => { g.font = `700 ${size}px Montserrat, sans-serif`; return lines.every((l) => g.measureText(l).width <= c.width * 0.9) && lines.length * size * 1.2 <= c.height * 0.92 }
  while (!fits() && size > 12) size -= 4
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * size * 1.2))
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t })); m.userData.text = true; (globalThis.FK_SIGNS ??= []).push(m)   // captions keep off it (captionY)
  return m
}

/** Screen boxes [x0, y0, x1, y1] (0-1) of every sign the camera sees right now. */
function signBoxes(camera, scene) {
  const out = [], v = new T.Vector3(), fwd = camera.getWorldDirection(new T.Vector3())
  for (const m of globalThis.FK_SIGNS ?? []) {
    let o = m, shown = true, root = m; while (o) { if (!o.visible) shown = false; root = o; o = o.parent } if (!shown || root !== scene) continue
    const g = m.geometry.parameters ?? {}, hw = (g.width ?? 1) / 2, hh = (g.height ?? 1) / 2; let x0 = 1, y0 = 1, x1 = 0, y1 = 0, front = 0
    for (const [a, b] of [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]]) { v.set(a, b, 0); m.localToWorld(v); if (v.clone().sub(camera.position).dot(fwd) <= 0.1) continue; front++; v.project(camera); const x = (v.x + 1) / 2, y = (1 - v.y) / 2; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    if (front && x1 > 0 && x0 < 1 && y1 > 0 && y0 < 1) out.push([x0, y0, x1, y1])
  }
  return out
}
/** Where the caption goes this shot: its own height unless a sign is there, then the nearest free height. Chosen once per shot (no jumping between words). */
function captionY(env, want, halfH, halfW) {
  const { camera, state } = env; if (!camera) return want
  const cp = camera.position, prev = state.capCam
  if (prev && Math.hypot(cp.x - prev.x, cp.y - prev.y, cp.z - prev.z) < 2.5 && state.capWant === want) { state.capCam = cp.clone(); return state.capY }
  const boxes = env.scene ? signBoxes(camera, env.scene) : [], hits = (y) => boxes.some(([x0, y0, x1, y1]) => x0 < 0.5 + halfW && x1 > 0.5 - halfW && y0 < y + halfH && y1 > y - halfH)
  let y = want; if (hits(want)) y = [want, 0.15, 0.24, 0.8, 0.72, 0.32, 0.88].find((c) => !hits(c)) ?? want
  state.capCam = cp.clone(); state.capWant = want; state.capY = y; return y
}

/** Walking on the spot: legs walking while the body stays put reads as a moonwalk. Compares this frame with the last one. */
function onTheSpot(cast, t, shot) {
  const seen = (window.FK_WALK ??= {}), out = []
  for (const c of cast) { if (!c.root.visible || !c.walking || c.treadmill || c.walkingIn || c.root.userData.extra || /^(npc|walker)\d/.test(c.name)) continue   // extras never block a video; the engine's own walk-in settles its stride to a stop on purpose
    const p = c.root.position, prev = seen[c.name]; seen[c.name] = { t, shot, x: p.x, z: p.z }
    if (prev && prev.shot === shot && t > prev.t && t - prev.t < 0.1 && Math.hypot(p.x - prev.x, p.z - prev.z) / (t - prev.t) < 0.4) out.push(`CLIP: ${c.name} walks on the spot (use d.walk, which moves them the way they face)`) }
  return out
}
/** Vehicles in the frame check: a vehicle may not pass through another vehicle or a person. Only what the camera can see counts. */
let _b2, _fr, _pm
/** v3.8: a story thing (made from parts or a model, standing in the scene, not in anyone's hands) never passes through a person. */
function thingClips(scene, cast) {
  const out = [], things = (scene.userData.storyThings ??= []); if (!things.length) scene.traverse((o) => { if (o.userData.storyThing) things.push(o) })
  if (!scene.userData.storyThingsAt || scene.children.length !== scene.userData.storyThingsAt) { things.length = 0; scene.traverse((o) => { if (o.userData.storyThing) things.push(o) }); scene.userData.storyThingsAt = scene.children.length }
  const bp = new T.Box3(), bt = new T.Box3()
  for (const g of things) { if (!g.visible || g.userData.heldNow) continue; let vis = true; for (let q = g; q; q = q.parent) if (!q.visible) { vis = false; break } if (!vis) continue
    bt.setFromObject(g).expandByScalar(-0.15); if (bt.isEmpty()) continue
    for (const c of cast) { if (!c.root.visible || c.riding) continue; for (const k of ['torso', 'legL', 'legR']) { const pt = c.parts[k]; if (!pt) continue; bp.setFromObject(pt); if (bp.intersectsBox(bt) && !(c.allow ?? []).includes(`${c.name}: in ${g.userData.storyThing}`)) { out.push(`CLIP: ${c.name} passes through the ${g.userData.storyThing}`); break } } } }
  return out
}
function vehicleClips(scene, cast, camera, key = '') {
  if (!scene) return []
  // The town's own traffic and passers-by never refuse a video: one of them clashing in a shot (a bus through a parked van,
  // a walker inside an ice-cream truck) is taken out of that whole shot instead (remembered by shot from the check, so it is
  // gone from the shot's first frame in the drawing: no pop). Only the story's own people and vehicles are reported.
  const BG = (globalThis.FK_BGOUT ??= {}), gone = (BG[key] ??= []), bgPerson = (c) => c.root.userData.extra || /^(npc|walker)/.test(c.name), story = (o) => o.userData.carried || o.userData.storyDrive
  for (const o of scene.userData.bgHidden ?? []) o.visible = true; scene.userData.bgHidden = []
  const hide = (o, id) => { if (!gone.includes(id)) gone.push(id); o.visible = false; scene.userData.bgHidden.push(o) }
  _b2 ??= new T.Box3(); _fr ??= new T.Frustum(); _pm ??= new T.Matrix4() // made on first use: three.js arrives with setThree()
  camera.updateMatrixWorld(); _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm)
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true }
  const cars = []; for (const o of (scene.userData.topVehicles ??= (() => { const a = []; scene.traverse((o) => { if (o.userData.vehicle && !(() => { for (let q = o.parent; q; q = q.parent) if (q.userData.vehicle) return true })()) a.push(o) }); return a })())) { if (shown(o)) {   /* a model inside a vehicle is the same vehicle; the list is made once */   /* a model inside a vehicle is the same vehicle */ const b = new T.Box3().setFromObject(o); b.expandByScalar(-0.25); if (_fr.intersectsBox(b)) cars.push([o, b]) } }
  const out = [], TV = scene.userData.topVehicles, vid = (o) => 'v' + TV.indexOf(o)
  for (const id of gone) { if (id[0] === 'v') { const o = TV[+id.slice(1)]; if (o?.visible) { o.visible = false; scene.userData.bgHidden.push(o) } } else { const c = cast.find((q) => 'p:' + q.name === id); if (c?.root.visible) { c.root.visible = false; scene.userData.bgHidden.push(c.root) } } }
  const live = cars.filter(([o]) => o.visible)
  for (let i = 0; i < live.length; i++) { if (!live[i][0].visible) continue
    for (let j = i + 1; j < live.length; j++) if (live[j][0].visible && live[i][1].intersectsBox(live[j][1])) { const A = live[i][0], B = live[j][0]
      if (!story(B)) hide(B, vid(B)); else if (!story(A)) { hide(A, vid(A)); break } else out.push(`CLIP: a ${A.userData.vehicle} and a ${B.userData.vehicle} pass through each other`) }
    if (!live[i][0].visible) continue
    for (const c of cast) { if (!c.root.visible || c.riding) continue; for (const k of ['torso', 'legL', 'legR']) { const pt = c.parts[k]; if (!pt) continue; _b2.setFromObject(pt); if (live[i][1].intersectsBox(_b2)) { if (bgPerson(c)) hide(c.root, 'p:' + c.name); else if (!story(live[i][0])) hide(live[i][0], vid(live[i][0])); else out.push(`CLIP: ${c.name} is inside a ${live[i][0].userData.vehicle}`); break } } }
  }
  return out
}

/**
 * People inside the world: a body standing in a hedge, a fence, a wall, a bush, a lamp post, a house or a model prop.
 * The world (world(), indoor()) is measured once; model props (not vehicles) every frame, since scenes move them.
 * Someone meant to lean on, sit in or stand in something (a bed, a chair, a doorway) sets c.touching = true for that frame.
 */
function propClips(scene, cast, camera) {
  if (!scene) return []
  scene.updateMatrixWorld(true) // before the first render every matrix is still at the origin
  const inside = (o, key) => { for (let p = o; p; p = p.parent) if (p.userData[key]) return p; return null }
  const shown = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true } // a hidden prop (its group hidden) is not a wall
  const keep = (o) => o.isMesh && shown(o) && !inside(o, 'carried') && !(o.material?.transparent && o.material?.depthWrite === false) && !inside(o, 'photoTree') && !inside(o, 'vehicle') && !inside(o, 'skyDome') && !inside(o, 'shell') && !cast.some((c) => inside(o, 'castRoot') === c.root)
  const boxOf = (o) => { const b = new T.Box3().setFromObject(o), sz = b.getSize(new T.Vector3()); if (!((sz.y > 0.5 || b.min.y > 0.4) && b.max.y > 0.4 && b.min.y < 4 && sz.x < 80 && sz.z < 80)) return null; const sy = Math.min(0.12, sz.y * 0.25); b.min.x += 0.12; b.max.x -= 0.12; b.min.z += 0.12; b.max.z -= 0.12; b.min.y += sy; b.max.y -= sy; return b }   /* a desk or table top (a thin slab at table height) counts too, never shrunk to nothing */
  if (!scene.userData.solids) { const list = []; scene.traverse((o) => { if (keep(o) && inside(o, 'world') && (!inside(o, 'model') || inside(o, 'fixed'))) { const b = boxOf(o); if (b) list.push([b, o.userData.tex && o.userData.tex !== 'none' ? o.userData.tex : 'part of the set', o, !inside(o, 'building') && !!inside(o, 'outdoor')]) } }); scene.userData.solids = list
    // a grid of 16-stud cells, so each body part is only tested against the things right next to it (with several places in a story the list runs to tens of thousands)
    const G = new Map(); for (const e of list) { const b = e[0]; for (let ix = Math.floor(b.min.x / 16); ix <= Math.floor(b.max.x / 16); ix++) for (let iz = Math.floor(b.min.z / 16); iz <= Math.floor(b.max.z / 16); iz++) { const k = ix + ',' + iz; if (!G.has(k)) G.set(k, []); G.get(k).push(e) } } scene.userData.solidGrid = G }
  const near = (pb) => { const G = scene.userData.solidGrid, out = new Set(); for (let ix = Math.floor(pb.min.x / 16); ix <= Math.floor(pb.max.x / 16); ix++) for (let iz = Math.floor(pb.min.z / 16); iz <= Math.floor(pb.max.z / 16); iz++) for (const e of G.get(ix + ',' + iz) ?? []) out.add(e); return out }
  const live = []; for (const o of (scene.userData.liveModels ??= (() => { const a = []; scene.traverse((o) => { if (o.isMesh && inside(o, 'model') && !inside(o, 'fixed')) a.push(o) }); return a })())) { if (keep(o)) { const b = boxOf(o); if (b) live.push([b, `the ${inside(o, 'model').userData.model}`]) } }   // the models that can move are listed once, measured every frame (a full scan of the scene every frame was slow with several places)
  // rule: a piece of an outdoor world (a hedge, a post, a house, a tree of world()) that someone stands inside steps aside
  // for that frame, like moving a set piece; only what can't be moved (a room's furniture, a building, a prop) is refused
  for (const o of scene.userData.standCuts ?? []) { o.visible = true; o.userData.standCut = false } scene.userData.standCuts = []
  const out = [], pb = new T.Box3()
  for (const c of cast) { if (!c.root.visible || c.touching || c.riding || c.airborne || c.sitting || c.lying) continue
    for (const k of ['torso', 'legL', 'legR']) { const pt = c.parts[k]; if (!pt) continue; pb.setFromObject(pt).expandByScalar(-0.1); for (const e of near(pb)) if (e[2] && e[2].visible && e[3] && e[0].intersectsBox(pb)) { e[2].visible = false; e[2].userData.standCut = true; scene.userData.standCuts.push(e[2]) } } }
  for (const c of cast) { if (!c.root.visible || c.touching || c.riding || c.airborne || c.sitting || c.lying) continue
    for (const k of ['torso', 'legL', 'legR']) { const pt = c.parts[k]; if (!pt) continue; pb.setFromObject(pt).expandByScalar(-0.1)
      const hit = [...near(pb)].find(([b, , o]) => (!o || o.visible) && b.intersectsBox(pb)) ?? live.find(([b]) => b.intersectsBox(pb))
      if (hit) { out.push(`CLIP: ${c.name} stands inside the world (${hit[1]} at x ${hit[0].getCenter(new T.Vector3()).x.toFixed(1)}, z ${hit[0].getCenter(new T.Vector3()).z.toFixed(1)}): in story.json, use another place or frame for this shot`); break } } }
  return out
}

/**
 * Call first in update(). It hides and resets every character in `cast` (they breathe by default), then returns the
 * helpers below. env is update()'s argument; state must hold `mouth` (from loadMouth()) for lip-sync.
 */
// ---- getting in and out of a car (one timeline, played forward or backward). Door side: the car's left (-x local).
// timings from Sketchbook (MIT, swift502): in = reach 0.583 s (door 0.30-0.50) + sit down 0.583 + close from inside 0.75 (door 0.40-0.60);
// out = door 0-0.2, stand up and step out 0.583, close from outside 0.833 (door 0.30-0.50)
const OPEN = 0.583, SLIDE = 0.583, CLOSE = 0.75, OUT_OPEN = 0.2, OUT_CLOSE = 0.833
function carPoint(car, lx, lz) { const a = car.rotation.y, p = car.position; return [p.x + lx * Math.cos(a) + lz * Math.sin(a), p.z - lx * Math.sin(a) + lz * Math.cos(a)] }
/** v3.8 a route whose first step doubles back (stepping round a post at the start) loses that step: the walk sets off the
 * way it is going (the body flipped 139 degrees). A copy: the route finder's cached route stays as it is. */
function cleanStart(route) { if (route.length <= 2) return route; const ox = route[route.length - 1][0] - route[0][0], oz = route[route.length - 1][1] - route[0][1], ol = Math.hypot(ox, oz) || 1, fx = route[1][0] - route[0][0], fz = route[1][1] - route[0][1], fl = Math.hypot(fx, fz) || 1
  if (fl < 2.6 && (fx * ox + fz * oz) / (fl * ol) < 0.35) { const r2 = route.slice(); r2.splice(1, 1); r2.noRoute = route.noRoute; return r2 } return route }
export function direct(env, cast) {
  const { camera, state, globalT: t, raw, words, index = 0 } = env, lineStart = t - raw
  const log = (window.FK_EVENTS = []) // what appears on screen this frame; the render turns it into sound effects (audio/sfx-plan.mjs)
  for (const it of Object.values(state.props ?? {})) it.g.visible = false   // props show on the frames that place them
  for (const g of Object.values(state.boards ?? {})) g.visible = false   // in-world inserts show only on the frames that ask for them
  for (const c of cast) { c.root.userData.castRoot = true; if (c.root.userData.extra || /^(npc|walker)/.test(c.name ?? '')) c.root.userData.bgPerson = true; c.mirror = false; c.walkingIn = false; c.enteringRoom = null; c.leaving = false; c.touching = false; c.standOn = 0; c.talking = false; c.voicing = false; c.facingItem = false; c.root.scale.y = c.root.scale.x; c.root.visible = false; c.root.rotation.set(0, 0, 0); c.airborne = false; c.walking = false; c.standing = true; c.speak(null); c.pose({ legL: [0], legR: [0], torso: [0, 0, 0] }); c.idle(t); c.posed = {}; c.emoting = null; c.sitting = false; c.seat = null; c.still = false; c.authored = false; c.facesAway = false; c.walkingIn = false }
  resetBursts(env.scene); state.alive = []; state.shakes = []; state.allowEmpty = false; state.cards = []; state.framing = []
  state.insert = null; state.big = null; state.camSmart = null; state.dof = null; state.look = [0, 0, 0]; state.tone = 'none'
  const bare = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')
  const speaking = words.some((w) => raw >= w.start && raw < w.end)
  /** The getIn / getOut timeline (see d.getIn). */
  const seatTimeline = (c, car, te, from, face, speed, out) => {
    const U = car.userData, hw = U.halfW ?? 2.5, sc = U.scale ?? 1, yaw = car.rotation.y, deg = (yaw * 180) / Math.PI, door = U.door
    const sd = U.side ?? -1, seatL = U.seatAt ?? [-hw * 0.38, -0.3 * sc], [dx, dz] = carPoint(car, sd * (hw + 1.7), seatL[1] + 0.4 * sc), [sx, sz] = carPoint(car, seatL[0], seatL[1])   /* sd: which side the driver's door is on */, seatTop = car.position.y + (U.seatY ?? 0.9)
    const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) }
    let walkT = 0
    if (!out && from) { walkT = Math.max(0.4, Math.hypot(dx - from[0], dz - from[1]) / speed) }
    // in: walk -> open -> slide in -> close -> seated.  out: seated -> open -> slide out -> close -> standing by the door
    const k = out ? te : te - walkT
    if (!out && te < walkT) { const u = te / walkT, x = from[0] + (dx - from[0]) * u, z = from[1] + (dz - from[1]) * u, ry = (Math.atan2(dx - from[0], dz - from[1]) * 180) / Math.PI
      d.show(c, x, car.position.y + 0.2, z, ry, face); c.walk(te * 3.6 * speed); door?.(0); return { seated: false } }
    const O = out ? OUT_OPEN : OPEN, C = out ? OUT_CLOSE : CLOSE, opening = k < O, sliding = k >= O && k < O + SLIDE, closing = k >= O + SLIDE
    const lin = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)))
    door?.(out ? (opening ? k / O : sliding ? 1 : 1 - lin(k - O - SLIDE, 0.3, 0.5)) : (opening ? lin(k, 0.3, 0.5) : sliding ? 1 : 1 - lin(k - O - SLIDE, 0.4, 0.6)))
    const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)))   // easeInOutSine, like theirs
    const s = out ? (sliding ? 1 - ease((k - O) / SLIDE) : opening ? 1 : 0) : (sliding ? ease((k - O) / SLIDE) : opening ? 0 : 1)   // 0 standing at the door .. 1 in the seat
    const x = dx + (sx - dx) * s, z = dz + (sz - dz) * s, ry = deg - sd * 90 * (1 - s)
    if (s > 0.98 && U.closed) { d.show(c, x, car.position.y + 0.2, z, deg, face); c.root.visible = false; c.riding = true; c.airborne = true; state.allowEmpty = true; return { seated: true, out: false } }   /* a closed cabin (dark glass): the rider is inside, unseen */
    if (s > 0.98) { d.sit(c, x, seatTop, z, deg, face); c.pose({ armL: [62, 0], armR: [62, 0] }); c.riding = true; c.airborne = true; return { seated: true, out: false } }   /* in the seat, hands on the wheel, seen through the glass */
    d.show(c, x, car.position.y + 0.2, z, ry, face); c.touching = true; c.riding = true; c.airborne = s > 0.02   /* part in, part out: not a clash with the car or the floor */
    c.pose({ legL: [90 * s, 4], legR: [90 * s, 4], armL: opening && !out ? [70 * sm(k / O), 12] : [6, 0], armR: [6, 0] }); c.root.position.y -= 2.45 * c.root.scale.x * s * 0.35
    if (out && k >= O + SLIDE + C) { d.show(c, dx, car.position.y + 0.2, dz, deg - sd * 90, face); return { seated: false, out: true } }
    return { seated: false, out: out && closing }
  }
  const d = {
    /** Seconds since the current sub-shot started (set by cut). */
    u: raw, n: 0, t0: 0,
    /** Show a character at x, y, z, turned ry degrees (0 = facing the camera side, +z), with a face. */
    show(c, x, y, z, ry = 0, face = 'neutral') { c.root.visible = true; c.root.position.set(x, y, z); c.root.rotation.y = D(ry); c.setFace(face); return c },
    /**
     * Walk: show a character at x, y, z at the start of this sub-shot, turned ry degrees, and move them the way they face
     * at `speed` studs a second (4 walk, 9 run), legs in step. Use this for anyone walking; c.walk() alone walks on the spot.
     */
    walk(c, x, y, z, ry = 0, face = 'neutral', speed = 4) { const a = D(ry), s = speed * d.u, run = Math.min(1, Math.max(0, (speed - 4.5) / 3.5)); d.show(c, x + Math.sin(a) * s, y, z + Math.cos(a) * s, ry, face); c.walk(t * 3.6 * speed, 34 + 12 * run, run); return c },
    /** Place the camera. dof = distance to the subject for a soft background, or null for a sharp frame. */
    /** Place the camera, never behind a wall or prop: if one sits between camera and subject, it swings round or pulls in
     * (game.js camClear). d.camFree(...) takes the camera exactly where you put it (a deliberate shot through something). */
    camFree(pos, look, fov = 44, dof) { d.free = true; d.cam(pos, look, fov, dof); d.free = false },
    /** Let this person keep their back to the camera in this shot on purpose (walking away, hiding, looking out a window). */
    away(c) { c.facesAway = true },
    /** Keep this line as one shot: no automatic cuts (a long held moment on purpose). */
    hold() { d.holdShot = true },
    /** This shot's camera stays exactly still (by default every shot drifts: a slow push-in with a slight arc). */
    noDrift() { d.drift = false },
    cam(pos, look, fov = 44, dof) {
      globalThis.FK_CAMLOOK = look   // v3.8: what the lens looks at this frame (the street's traffic keeps out of the line from the lens to it)
      { const Q = globalThis.FK_PAIR; if (Q && !d.free && !state.insert) { const [ax, az] = Q.a, [bx, bz] = Q.b, cr = (bx - ax) * (pos[2] - az) - (bz - az) * (pos[0] - ax)
          if (cr < 0) { const lx = bx - ax, lz = bz - az, ll = Math.hypot(lx, lz) || 1, ux = lx / ll, uz = lz / ll, px = pos[0] - ax, pz = pos[2] - az, t2 = px * ux + pz * uz, fx = ax + ux * t2, fz = az + uz * t2; pos = [2 * fx - pos[0], pos[1], 2 * fz - pos[2]] } } }   // v3.8 the 180-degree rule per pair: the camera stays on the side where the place's left person (cast order) is screen-left; a camera across the line is mirrored back
      if (!d.free) state.lastCam = [pos.slice(), look.slice(), fov]; d.camSet = true
      if (!d.inShot) { const n = d.autoPart(); if (n > 0) { const dx = pos[0] - look[0], dy = pos[1] - look[1], dz = pos[2] - look[2], k = n % 2 ? 0.84 : 0.94, a = (n % 2 ? 1 : -1) * (index % 2 ? -0.42 : 0.42), ca = Math.cos(a), sa = Math.sin(a)
        pos = [look[0] + (dx * ca - dz * sa) * k, look[1] + dy * k, look[2] + (dx * sa + dz * ca) * k] } }   // playbook pacing for hand-placed cameras: round to a new side and a little closer on each automatic cut (never close enough to crop heads)
      d.inShot = false
      { const hs = env.scene && (env.scene.userData.heightFns ??= (() => { const f = []; env.scene.traverse((o) => { if (o.userData.heightAt) f.push(o.userData.heightAt) }); return f })()); if (hs?.length) { const gy = Math.max(...hs.map((h) => h(pos[0], pos[2]))); if (pos[1] < gy + 2.5) pos = [pos[0], gy + 2.5, pos[2]] } }   // hills: the lens never goes under the ground
      if (!d.free && env.scene) {   // indoors: the camera stays inside the room it films (pulled in along its line toward the subject); the near wall is cut away anyway
        const rb = (env.scene.userData.roomBoxes ??= (() => { const out = []; env.scene.updateMatrixWorld(true); env.scene.traverse((o) => { const B = o.userData.building; if (B) for (const rm of B.rooms) { const bx = new T.Box3(); for (const [x, z] of [[rm.x0, rm.z0], [rm.x1, rm.z0], [rm.x0, rm.z1], [rm.x1, rm.z1]]) for (const y of [rm.y, rm.y + 11.2]) bx.expandByPoint(B.root.localToWorld(new T.Vector3(x, y, z))); out.push(bx) } }); return out })())
        const L = new T.Vector3(...look), room = rb.find((b) => b.containsPoint(L) && cast.some((c) => c.root.visible && b.containsPoint(c.root.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 2, 0)))))   /* only when someone filmed is in that room: a shot of the building from outside stays outside */
        d.filmInside = !!room
        if (room) { const inner = room.clone(); inner.min.x += 0.8; inner.max.x -= 0.8; inner.min.z += 0.8; inner.max.z -= 0.8; inner.min.y += 1; inner.max.y -= 2.6;   /* inside the room itself, under the ceiling (a lens outside the wall filmed the room from the garden; one at the ceiling lifted the ceiling off) */ const P0 = new T.Vector3(...pos); if (!inner.containsPoint(P0)) { let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (inner.containsPoint(L.clone().lerp(P0, m))) lo = m; else hi = m } const q = L.clone().lerp(P0, lo); pos = [q.x, q.y, q.z] } } }
      if (!d.free && env.scene) {   // the clear view is worked out once per shot from the shot's own spot, so the camera never hops between frames
        const walker = cast.find((c) => c.root.visible && c.enteringRoom && Math.hypot(c.root.position.x - look[0], c.root.position.z - look[2]) < 5)
        if (walker && walker.enteringSpot) {   // an entrance: one camera set-up inside the room they walk into (aimed where they arrive), then it only pans to follow them
          const ek = `${index}:${d.n}:enter`, ec = (state.camClearCache ??= {}); if (!(ek in ec)) { const sp = walker.enteringSpot, lk = [sp[0], (sp[1] ?? 0) + 3.2, sp[2]], back = [lk[0] + (pos[0] - look[0]), lk[1] + (pos[1] - look[1]), lk[2] + (pos[2] - look[2])]
            ec[ek] = smartCam(env.scene, back, lk, { room: walker.enteringRoom, subj: { pos: new T.Vector3(sp[0], sp[1] ?? 0, sp[2]), yaw: 0, head: new T.Vector3(sp[0], (sp[1] ?? 0) + 4.4, sp[2]), root: walker.root }, keep: [], hfov: 40 }) ?? back }   // it must see where they arrive (nobody in the way)
          pos = ec[ek].slice(); state.camSmart = { pos: pos.slice(), look: look.slice() } }
        else {
        const cc = (globalThis.FK_CAMCACHE ??= {}), sk = `${index}:${d.n}`, home = (cc[sk + ':at'] ??= []), near0 = home.find((h) => Math.hypot(h[0] - pos[0], h[1] - pos[1], h[2] - pos[2]) < 4), key = `${sk}:${(near0 ?? (home.push(pos.slice()), pos)).map((v) => v.toFixed(1)).join(',')}`   /* the angle is chosen once per shot and kept while the subject moves about (steps in, is knocked back, walks a few steps): re-chosen only 4 studs away, so the camera never jumps mid-shot */
        if (!(key in cc)) {   // the smart camera (game.js smartCam): the best clear place round the subject, facing them, inside their room
          const Lv = new T.Vector3(...look), wp = new T.Vector3(); let sb = null, sd = 5; for (const c of cast) { if (!c.root.visible) continue; c.root.getWorldPosition(wp); const dd = Math.hypot(wp.x - Lv.x, wp.z - Lv.z); if (dd < sd) { sd = dd; sb = c } }
          const rbx = sb?.enteringRoom ?? (d.filmInside ? (env.scene.userData.roomBoxes ?? []).find((b) => b.containsPoint(Lv)) : null)
          const asp = camera.aspect || 9 / 16, hfov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * asp) * 180) / Math.PI, pf = Math.atan2(look[0] - pos[0], look[2] - pos[2]), keep = []
          for (const c of cast) { if (!c.root.visible) continue; const k = c.root.getWorldPosition(new T.Vector3()); let da = Math.atan2(k.x - pos[0], k.z - pos[2]) - pf; da = ((da + Math.PI * 3) % (Math.PI * 2)) - Math.PI; if (Math.abs(da) < ((hfov / 2) * Math.PI) / 180 && Math.hypot(k.x - look[0], k.z - look[2]) < 25 && !c.root.userData.extra && !/^(npc|walker)\d/.test(c.name)) keep.push(k) }   // the people the planned shot shows
          if (!keep.length) for (const c of cast) { if (!c.root.visible || c.root.userData.extra || /^(npc|walker)\d/.test(c.name)) continue; const k = c.root.getWorldPosition(new T.Vector3()); const inRm = (env.scene.userData.roomBoxes ?? []).find((b) => b.containsPoint(new T.Vector3(...look))); if (inRm ? inRm.containsPoint(k.clone().setY(k.y + 2)) : Math.hypot(k.x - look[0], k.z - look[2]) < 14) keep.push(k) }   // a shot of a place (an arrival) still shows the people there (in a room: whoever is in that room)
          const others = cast.filter((c) => c.root.visible && c !== sb && !c.root.userData.extra).map((c) => c.root.getWorldPosition(new T.Vector3()))
          const headOf = (c) => c.root.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 4.4 * c.root.scale.x, 0)), keepHeads = cast.filter((c) => c.root.visible && keep.some((k) => k.distanceTo(c.root.getWorldPosition(new T.Vector3())) < 0.1)).map((c) => [headOf(c), c.root])
          const q = smartCam(env.scene, pos, look, { keep, hfov, others, keepHeads, room: rbx ?? null, subj: sb ? { pos: sb.root.getWorldPosition(new T.Vector3()), yaw: sb.root.rotation.y, head: sb.root.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 4.4 * sb.root.scale.x, 0)), root: sb.root } : null, profile: !!sb?.facingItem && !sb.sitting }) ?? camClear(env.scene, pos, look, { inside: !!d.filmInside })
          cc[key] = q === pos ? null : [q[0] - pos[0], q[1] - pos[1], q[2] - pos[2], 0]   // plain numbers: the check pass hands this to every drawing page
          if (cc[key]) { const want = Math.hypot(pos[0] - look[0], pos[2] - look[2]), got = Math.hypot(q[0] - look[0], q[2] - look[2]); if (got < want * 0.85) cc[key][3] = Math.min(1.25, want / Math.max(1, got))   /* the playbook's lens: never wider than 1.25x the planned one */ } }   // closer than planned (a small room): a wider lens keeps the same framing
        const off = cc[key]; if (off) { pos = [pos[0] + off[0], pos[1] + off[1], pos[2] + off[2]]; if (off[3]) fov = Math.min(84, (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * off[3]) * 180) / Math.PI) } state.camSmart = { pos: pos.slice(), look: look.slice() } } }
      // cheat to the camera (TV staging): someone working at something (a stove, a sink, a desk) whose back would face the
      // lens turns up to 70 degrees toward it, still at the piece; the face reads, the action still reads
      { const Lv = new T.Vector3(...look), wp = new T.Vector3(); for (const c of cast) { if (!c.root.visible || !c.facingItem || c.sitting) continue; c.root.getWorldPosition(wp); if (Math.hypot(wp.x - Lv.x, wp.z - Lv.z) > 5) continue
          const yaw = c.root.rotation.y, toCam = Math.atan2(pos[0] - wp.x, pos[2] - wp.z); let dlt = ((toCam - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI
          if (Math.abs(dlt) > Math.PI / 2) c.root.rotation.y = yaw + Math.sign(dlt) * Math.min(Math.abs(dlt) - Math.PI / 2 + 0.35, (70 * Math.PI) / 180) } }
      let roll = 0
      if (d.drift !== false && !state.insert) {   // the OG camera (measured on the channel's best shorts, videos/reference/1-y210lB0DE): EVERY shot zooms in 5-13 % (about 1 in 5 punches in 18-26 %), eases out, pans and rolls a little, and the direction flips from shot to shot; some shots sit on a Dutch tilt
        const u = Math.max(0, d.u), h = (k) => { const x = Math.sin((index + 1) * 127.1 + (d.n + 1) * 311.7 + k * 74.7) * 43758.5453; return x - Math.floor(x) }
        const e = Math.min(u, 3) / 0.9 * (1 - 0.12 * Math.min(1, u / 0.9)), flip = (index + d.n) % 2 ? 1 : -1   // measured on the OG: a steady glide the whole shot (about 10 % of the move per tenth), only a light settle; never a snap then a stop
        const dx = pos[0] - look[0], dz = pos[2] - look[2], dist = Math.hypot(dx, dz) || 1, close = dist < 13 * (d.subject?.root.scale.x ?? 1)   // close shots never punch (the head would leave the frame)
        const zoom = h(1) < 0.1 ? -(0.04 + 0.06 * h(2)) : close ? 0.03 + 0.04 * h(2) : h(1) > 0.9 ? 0.16 + 0.08 * h(2) : 0.03 + 0.07 * h(2)   // measured on 4 OG videos: median +4-6 %, ~10 % punch in, ~10 % pull out
        fov = fov / (1 + zoom * e)
        const tr = flip * (0.025 + 0.03 * h(3)) * dist * e, px = dz / dist, pz = -dx / dist, lift = (h(4) < 0.6 ? 0.025 : -0.015) * dist * e   // a sideways slide (truck), not an orbit: people keep facing the same way
        pos = [pos[0] + px * tr, pos[1] + lift, pos[2] + pz * tr]; look = [look[0] + px * tr * 0.6, look[1], look[2] + pz * tr * 0.6]
        const dutch = h(5) < 0.4 ? flip * (4 + 4 * h(6)) : 0
        roll = (dutch + flip * (1 + 2.5 * h(7)) * e) * Math.PI / 180 }
      if (!d.free && env.scene && Object.entries(globalThis.FK_CAMCACHE ?? {}).some(([k, v]) => v && !k.endsWith(':at') && k.startsWith(`${index}:${d.n}:`)) && !(state.camLog ??= {})[`${index}:${d.n}`]) { { state.camLog[`${index}:${d.n}`] = 1; void (`CAM MOVED: line ${index + 1}: something stood between the camera and the subject, so the camera moved to a clear view. Check that still; d.camFree(...) keeps your spot.`) } } if (dof === undefined) { const dd = Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]); dof = globalThis.FK_NATURAL && dd < 20 ? dd : null } /* the game look is sharp everywhere like the OG shorts; the natural look softens close backgrounds */ camera.fov = fov; camera.near = 0.1; camera.far = 900; camera.updateProjectionMatrix(); camera.position.set(...pos); camera.lookAt(...look); if (roll) camera.rotateZ(roll); globalThis.FK_LOOK = look; state.dof = dof; state.look = look },
    /**
     * Walk to a spot AROUND obstacles (game.js navPath: walls, props, cars, houses): from [x, z] to [x, z] at floor y,
     * starting `delay` seconds into the sub-shot, at `speed` (4 walk, 9 run). Turns at the corners, legs in step with
     * the ground covered, stops and stands on arrival. Returns { arrived }.
     */
    walkTo(c, from, to, face = 'neutral', speed = 4, y = 0, delay = 0, avoid = null) {
      const s = c.root.scale.x, others = avoid ? avoid.filter(([ox, oz]) => Math.hypot(ox - to[0], oz - to[1]) > 1.5 && Math.hypot(ox - from[0], oz - from[1]) > 1.5) : cast.filter((o) => o !== c && o.root.visible && !o.riding && !o.walking && !o.root.userData.bgPerson).map((o) => [o.root.position.x, o.root.position.z, 1.1 * o.root.scale.x]).filter(([ox, oz]) => Math.hypot(ox - to[0], oz - to[1]) > 1.5 && Math.hypot(ox - from[0], oz - from[1]) > 1.5), route = cleanStart(navPath(env.scene, from[0], from[1], to[0], to[1], s, y, others))   /* round the people standing in the way (never through a body); someone at the start or the end mark is not in the way */, dist = speed * Math.max(0, d.u - delay), p = along(route, dist)
      const ah = along(route, dist + 1.4), bh = along(route, Math.max(0, dist - 1.4)), sy = Math.hypot(ah.x - bh.x, ah.z - bh.z) > 0.4 ? Math.atan2(ah.x - bh.x, ah.z - bh.z) : p.yaw   /* v3.8: face along the smoothed path (1.4 studs behind to 1.4 ahead): corners and small detours turn the body gradually, never a snap */
      d.show(c, p.x, y, p.z, (sy * 180) / Math.PI, face); if (!p.done && d.u > delay) { const run = Math.min(1, Math.max(0, (speed - 4.5) / 3.5)); c.walk(3.6 * dist / s, 34 + 12 * run, run) }   /* v3.8: at running speed a real run (longer swing, lean, arms), not a fast walk */ const total = route.reduce((a, q, k) => (k ? a + Math.hypot(q[0] - route[k - 1][0], q[1] - route[k - 1][1]) : 0), 0), n2 = route.length, endYaw = n2 > 1 ? (Math.atan2(route[n2 - 1][0] - route[n2 - 2][0], route[n2 - 1][1] - route[n2 - 2][1]) * 180) / Math.PI : null; return { arrived: p.done, noRoute: !!route.noRoute, left: total - dist, since: (dist - total) / Math.max(0.1, speed), endYaw }   /* since: seconds since they arrived; endYaw: the way they were walking (the arrival turn eases from it) */
    },
    /**
     * A fall (or a throw) as real motion with gravity, landing on whatever is really below (a roof, a car, a loaf; game.js
     * groundAt) with a squash and bounces. o: { x, y0, z, vx, vy, vz (studs/s), g (60 = a quick fall; 25 = slow motion),
     * at: a word of this line or seconds into it, or { global: seconds of the video } for a fall that spans lines,
     * landY (skip the auto ground), faces: [air, landing, after] }. Arms go up in the air like the game. Returns the motion.
     */
    fall(c, o = {}) {
      const t0 = typeof o.at === 'object' ? o.at.global : lineStart + (typeof o.at === 'string' ? d.at(o.at) : o.at ?? 0), tt = t - t0
      const key = `fall:${c.name}:${t0.toFixed(2)}:${o.x},${o.y0},${o.z},${o.vx ?? 0},${o.vz ?? 0}`, cache = (state.fallCache ??= {})
      if (!(key in cache)) { let landY = o.landY ?? groundAt(env.scene, o.x, o.z, (o.y0 ?? 0) - 0.05)
        if (o.landY === undefined && (o.vx || o.vz)) { const m = ballistic(1e3, { ...o, landY }); landY = groundAt(env.scene, m.x, m.z, (o.y0 ?? 0) - 0.05) } cache[key] = landY }
      const m = ballistic(Math.max(0, tt), { ...o, landY: cache[key] }), [fa, fl, fafter] = o.faces ?? ['scream', 'dizzy', 'happy']
      if ((o.vy ?? 0) > 1 && tt < 0 && tt > -0.18) { const w = 1 + tt / 0.18, k = Math.sin(w * Math.PI / 2); d.show(c, o.x, o.y0 ?? 0, o.z, o.turn ?? 0, (o.faces ?? [])[0] ?? 'determined'); c.touching = true
        c.pose({ armL: [-28 * k, 10], armR: [-28 * k, 10], torso: [14 * k, 0, 0], head: [-8 * k, 0, 0] }); c.root.scale.y = c.root.scale.x * (1 - 0.13 * k); return m }   // a jump crouches first
      if (tt < 0 && tt > -(o.slip ?? 0.45) && !o.noSlip && !((o.vy ?? 0) > 1)) { d.show(c, o.x, o.y0 ?? 0, o.z, o.turn ?? 0, 'scared'); c.airborne = true; c.touching = true; const w = 1 + tt / (o.slip ?? 0.45)
        c.pose({ armL: [120 + Math.sin(t * 24) * 50, 40], armR: [120 - Math.sin(t * 24) * 50, 40] }); c.root.rotation.z = Math.sin(t * 13) * 0.18 * w; c.root.rotation.x = 0.15 * w; return m }   // the slip before the fall
      if (tt >= 0) d.auto('swoosh', t0, `${key}:go`, -8); if (m.landed) d.auto('pop', t - m.after, `${key}:land`, -2)
      { const drop = (o.y0 ?? 0) - cache[key]; if (m.landed) burstAt(env.scene, 'puff', m.after, [m.x, cache[key] + 0.3, m.z], { size: Math.min(2.4, 0.9 + drop * 0.08), seed: 11 })   // automatic: dust where they land
        if ((o.vy ?? 0) > 1 && tt >= 0) burstAt(env.scene, 'puff', tt, [o.x, (o.y0 ?? 0) + 0.2, o.z], { size: 0.9, n: 6, seed: 12 }) }   // and where a jump takes off
      d.show(c, m.x, m.y, m.z, o.turn ?? 0, !m.landed ? fa : m.after < 0.5 ? fl : fafter)
      c.airborne = m.air; c.touching = true; if (m.landed && !m.air && cache[key] > 0.05) c.standOn = cache[key]; (state.alive ??= []).push({ c, m, tt, drop: (o.y0 ?? 0) - cache[key] })   // standing on a roof / car: not 'floating'
      if (m.air) c.pose({ armL: [170, 12], armR: [170, 12], legL: [Math.sin(t * 14) * 25, 4], legR: [-Math.sin(t * 14) * 25, 4] })
      if (m.squash) { c.root.scale.y = c.root.scale.x * (1 - m.squash) }
      return m
    },
    /** A jump from [x, y, z] to [x, y, z] (onto a car, over a fence, off a roof) peaking `height` above the start, at a word
     * or seconds into the line. Same landing as fall(). */
    jump(c, from, to, at = 0, { height = 3, g = 60, turn, faces, dur } = {}) {
      if (to[1] == null) to = [to[0], groundAt(env.scene, to[0], to[2]), to[2]]   // land on whatever is there (a car roof, a wall top)
      const peak = Math.max(from[1], to[1]) + height, vy = dur ? (to[1] - from[1]) / dur + (g * dur) / 2 : Math.sqrt(2 * g * (peak - from[1])), tl = dur ?? (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (from[1] - to[1])))) / g   // dur: land exactly dur seconds later; else peak `height` above the higher end
      return d.fall(c, { x: from[0], y0: from[1], z: from[2], vx: (to[0] - from[0]) / tl, vz: (to[2] - from[2]) / tl, vy, g, at, landY: to[1], turn: turn ?? (Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI, faces: faces ?? ['happy', 'grin', 'happy'] })
    },
    /** A full-frame insert shot for this sub-shot (call it in the shot instead of placing the camera on the world):
     * 'clock' big red digits on black ("11:59"), 'phone' a dark timer pill ("23:59:58"), 'note' a paper note in a serif
     * face (text with \n), 'sign' a bold printed sign (opts.color: '#d8322c' red caps, '#2e9c4a' green). Drawn in overlay. */
    /** A real thing, not words: d.prop('gold star', { on: dad }) puts a procedural prop (props.js PROPS) on a person at its
     * place (hand, chest, head) or opts.at, or at opts.pos [x, y, z]; it pops in with a bounce and a sparkle the first time. */
    prop(name, o = {}) {
      const P = (state.props ??= {}), key = name + '|' + (o.key ?? '') + '|' + (o.on?.name ?? '')
      if (!P[key]) { const g = prop(name, o); env.scene.add(g); P[key] = { g, born: env.globalT - Math.max(0, d.u) } }   // it appears when the shot starts
      const it = P[key], g = it.g; g.visible = true; g.userData.frame = env.globalT
      const where = o.at ?? g.userData.at, c = o.on; g.userData.heldBy = c && where === 'hand' ? c.name : null
      const age0 = env.globalT - it.born, k0 = Math.min(1, age0 / 0.25), pop0 = Math.max(0.01, 1 + 1.7 * Math.pow(k0 - 1, 3) + 0.7 * Math.pow(k0 - 1, 2))
      const onBody = () => { c.root.updateMatrixWorld(true); let p
        if (where === 'hand') { if (!c.posed?.armR) c.pose({ armR: [70, 6] }); c.root.updateMatrixWorld(true)
          // v3.8: the hand that is not up at the face (a hand shading the eyes, a hand at the mouth): a held thing never sits on the face
          const hc0 = c.parts.head.getWorldPosition(new T.Vector3()), tipOf = (a) => c.parts[a].localToWorld(new T.Vector3(0, -1.3, 0.2)), atFace = (q) => q.y > hc0.y - 1.0 * c.root.scale.x && Math.hypot(q.x - hc0.x, q.z - hc0.z) < 1.8 * c.root.scale.x
          p = tipOf('armR'); if (atFace(p) && c.parts.armL && !atFace(tipOf('armL'))) p = tipOf('armL') }
        else if (where === 'head') { p = c.parts.head.getWorldPosition(new T.Vector3()); p.y += 2.4 * c.root.scale.x }
        else if (where === 'floor') { p = c.root.position.clone(); const f = c.root.rotation.y; p.x += Math.sin(f) * 2.2; p.z += Math.cos(f) * 2.2 }
        else { const f = c.root.rotation.y, tb = new T.Box3().setFromObject(c.parts.torso), tc = tb.getCenter(new T.Vector3()), half = Math.min(tb.max.x - tb.min.x, tb.max.z - tb.min.z) / 2; p = new T.Vector3(tc.x + Math.sin(f) * (half + 0.12), tc.y + (tb.max.y - tb.min.y) * 0.15, tc.z + Math.cos(f) * (half + 0.12)) }   // chest: on the front surface of the top, a little high
        g.position.copy(p); g.rotation.set(0, c.root.rotation.y, 0); g.scale.setScalar(c.root.scale.x * (where === 'chest' ? 0.55 : 1) * (o.size ?? 1))
        if (where === 'hand') { g.updateMatrixWorld(true); const hb = new T.Box3().setFromObject(c.parts.head), gb = new T.Box3().setFromObject(g), hc = hb.getCenter(new T.Vector3()), gc = gb.getCenter(new T.Vector3()), gs = gb.getSize(new T.Vector3())
          if (gb.max.y > hb.min.y + 0.1 && gb.min.y < hb.max.y - 0.1 && Math.hypot(gc.x - hc.x, gc.z - hc.z) < Math.max(gs.x, gs.z) / 2 + 1.6 * c.root.scale.x) g.position.y -= gb.max.y - hb.min.y + 0.1 }   // still at face height near the face (a big cake): down below the chin
        g.scale.multiplyScalar(pop0) }
      // v3.8: on a person it is placed now AND again after the final pose (a spin, an acted gesture, easing): it stays in the
      // hand through every move (it floated where the hand had been before the spin)
      if (c) { onBody(); (globalThis.FK_AFTERPOSE ??= []).push(onBody) }
      else if (o.pos) { g.position.set(...o.pos); g.scale.multiplyScalar(pop0) }
      const age = age0
      if (where === 'head') { g.position.y += Math.sin(env.globalT * 3) * 0.15; g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z) }
      if (age < 0.05 && !it.burst) { it.burst = true; d.burst?.('sparkle', d.t0 + d.u, [g.position.x, g.position.y, g.position.z], { size: 1.2 }) }
      return g },
    /** The insert shot as a real thing: the prop on its owner, the camera close on it with the owner in frame (clear view). */
    /** The camera as an operator: the first angle round a person (front first) with no wall, furniture or other person between
     * the lens and the points that must show (e.g. a sign and the holder's chest). Remembered per shot so it never jumps. */
    clearAngle(c, pts, dist, key) { const memo = (state.clearAng ??= {}), k2 = `${index}:${d.n}:${key}`; if (memo[k2] != null) return memo[k2]
      const blockers = solids(env.scene).filter((b) => !b.cut), others = cast.filter((x) => x !== c && x.root.visible).map((x) => new T.Box3().setFromObject(x.root)), f0 = c.root.rotation.y, hit = new T.Vector3()
      let best = f0; for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2, Math.PI]) { const a = f0 + off, dirv = new T.Vector3(Math.sin(a), 0, Math.cos(a))
        const blocked = pts.some((pt) => { const ray = new T.Ray(pt, dirv); return blockers.concat(others).some((b) => { if (b.containsPoint(pt)) return false; const h = ray.intersectBox(b, hit); return h && h.distanceTo(pt) > 0.9 && h.distanceTo(pt) < dist }) })
        if (!blocked) { best = a; break } }
      return (memo[k2] = best) },
    thing(name, o = {}) { const c = o.on ?? d.subject ?? cast.find((x) => x.root.visible && !x.root.userData.extra); const g = d.prop(name, { ...o, on: c })
      const p = g.position.clone(), dist = 8.5 * (c?.root.scale.x ?? 1), f = c ? d.clearAngle(c, [p.clone(), c.parts.head.getWorldPosition(new T.Vector3())], dist, 'thing:' + name) : 0, dir = new T.Vector3(Math.sin(f), 0, Math.cos(f)), k = 1 + 0.08 * Math.min(1, d.u / 1.2)
      d.cam([p.x + dir.x * dist / k, p.y + 2.6, p.z + dir.z * dist / k], [p.x, p.y + 0.4, p.z], 40); d.auto('click', t - d.u, `thing:${name}`); return g },   // from a little above: a seated person's own knees never cover it
    insert(kind, text, opts = {}) {
      // a sign held up in the world ONLY when someone holds it: opts.by, or the line says so ("Dad held up a sign");
      // otherwise the card pops in over the live picture (drawInsert)
      let who = opts.by ?? null
      if (!who && (kind === 'sign' || kind === 'note') && words.length) { const low = words.map((w) => w.word.toLowerCase().replace(/[^a-z]/g, ''))
        for (let v = 0; v < low.length; v++) if (/^(held|holds|holding|hold|raised|raises|lifted|lifts|showed|shows)$/.test(low[v]) && low.slice(v + 1, v + 5).some((w) => /^(sign|board|card|poster|note|paper|placard)$/.test(w))) {
          const nm = low[v - 1]; who = cast.find((c) => c.name.toLowerCase() === nm) ?? (/^(he|she|they)$/.test(nm) ? d.subject : null) ?? cast.find((c) => c.root.visible && !c.root.userData.extra && c === d.subject); break } }
      if (who && env.scene && globalThis.FK_FLAT_INSERTS !== true) {
        const B = (state.boards ??= {}), key = kind + '|' + text, note = kind === 'note'
        if (!B[key]) { const g = new T.Group(), face = sign(String(text), note ? 2.4 : 4.6, note ? 3 : 2.8, note ? '#fff6b8' : '#fbf8ee', '#c8392f', 150); face.position.y = 1.6; g.add(face); if (!note) { const stick = new T.Mesh(new T.BoxGeometry(0.22, 2.6, 0.22), new T.MeshStandardMaterial({ color: '#8a5a2c' })); stick.position.y = -0.2; g.add(stick) } g.userData.carried = true; env.scene.add(g); B[key] = g }
        // the camera works like an operator: angles round the holder (front first), the first with nothing between lens and sign
        if (who.facingItem) { const f = who.root.rotation.y; who.root.position.x -= Math.sin(f) * 2.8; who.root.position.z -= Math.cos(f) * 2.8; who.root.rotation.y = f + Math.PI }   // they were at a fridge, a stove, a desk: step back from it and turn round, the piece ends up behind them
        const base = who.root.position.clone(), face0 = who.root.rotation.y, wide = note ? 2.4 : 4.6, hf = Math.atan(Math.tan((40 * Math.PI) / 360) * (camera.aspect || 0.5625)), dist = (wide / 2) / Math.tan(hf) / 0.82
        const blockers = solids(env.scene).filter((b) => !b.cut), others = cast.filter((c) => c !== who && c.root.visible).map((c) => new T.Box3().setFromObject(c.root))
        const key2 = `${index}:${d.n}:${key}`, memo = (state.signAngle ??= {}); let ang = memo[key2]
        if (ang == null) { ang = face0; for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2, Math.PI]) { const a = face0 + off, dirv = new T.Vector3(Math.sin(a), 0, Math.cos(a)), sgn = new T.Vector3(base.x, base.y + 6.5 * who.root.scale.x, base.z), cp = sgn.clone().addScaledVector(dirv, dist), ray = new T.Ray(sgn, dirv), hit = new T.Vector3()
            const chest = new T.Vector3(base.x, base.y + 3.4 * who.root.scale.x, base.z), ray2 = new T.Ray(chest, dirv), hit2 = new T.Vector3()
            const hitBox = (b) => { const h = ray.intersectBox(b, hit), h2 = ray2.intersectBox(b, hit2); return (h && h.distanceTo(sgn) > 1.6 && h.distanceTo(sgn) < dist) || (h2 && h2.distanceTo(chest) > 1.9 && h2.distanceTo(chest) < dist) }   /* clear at the sign AND at the holder's chest */
            if (!blockers.some(hitBox) && !others.some(hitBox)) { ang = a; break } } memo[key2] = ang }
        who.root.rotation.y = ang; who.facingItem = false; if (kind === 'sign') who.pose({ armR: [168, 8] }); who.root.updateMatrixWorld(true)
        const at = who.parts.armR.localToWorld(new T.Vector3(0, -1.04, 0)); at.y += note ? 0.4 : 1.2
        const g = B[key]; g.visible = true; g.position.copy(at); g.rotation.set(0, ang, 0)
        const dir = new T.Vector3(Math.sin(ang), 0, Math.cos(ang)), k = 1 + 0.07 * Math.min(1, d.u / 1.2)
        d.camFree([at.x + dir.x * dist / k, at.y + 0.2, at.z + dir.z * dist / k], [at.x, at.y - 0.6, at.z], 40); state.dof = dist
        d.auto('click', t - d.u, `insert:${kind}:${text}`); return }
      if (!d.camSet && state.lastCam) d.camFree(...state.lastCam)   // the card pops over the shot before it: the scene keeps playing behind
      state.insert = { kind, text, u: d.u, ...opts }; d.auto('click', t - d.u, `insert:${kind}:${text}`) },
    /** (engine) log a sound at a time in the video: the planner places it (Mr omi: every visible event sounds). */
    auto(name, atG, key, gain = 0) { if (atG < 1e8) log.push({ kind: 'sfx', key: `auto:${key}`, at: atG, name, gain, pitch: 0, what: key }) },
    /** Someone sitting on a seat (a sofa, a chair, a bench, a car seat) whose top is at y: legs forward, body on the seat. */
    sit(c, x, y, z, turn = 0, face = 'neutral') { d.show(c, x, y - 2.45 * c.root.scale.x, z, turn, face); c.pose({ legL: [90, 4], legR: [90, 4] }); c.touching = true; c.airborne = true; c.sitting = true; return c },
    /**
     * A game emote: wave, point, cheer, laugh, dance, dance2, shrug, facepalm, clap, nod, no, think, cry, stomp, flex, bow,
     * scratch, salute, jacks, look. Starts at a word of this line or seconds into it ({ global: s } for the video's clock),
     * eases in and back out by itself. dur: seconds (dance, dance2 and jacks keep going as long as you give them).
     * Call it every frame, after d.show(c, ...). Returns true while it plays.
     */
    emote(c, name, at = 0, dur) { if (!EMOTES[name]) throw new Error(`d.emote: unknown "${name}". Use ${Object.keys(EMOTES).join(', ')}.`)
      const t0 = typeof at === 'object' ? at.global : lineStart + (typeof at === 'string' ? d.at(at) : at); return playEmote(c, name, t - t0, dur) },
    /** Hold this person exactly as posed this frame: no automatic acting on them (a frozen moment, a statue, a dead faint). */
    still(c) { c.still = true },
    /** Cards the top series use (drawn over the picture, under nothing else). Call them in the shot they belong to.
     * d.title('THE FINISH LINE', 'PART 1')  the series title, top of the first 2-3 s
     * d.tag(c, 'MRS. PIKE', 'since 1994')   a name tag over someone when they are introduced (follows them)
     * d.label('EVERY NIGHT AT', '11:58')     a glowing in-world label: a time, a count ("PILES", "212"), a place name
     * d.end('PART 2', 'FOLLOW SO YOU DON\'T MISS IT')   the last 1.5 s: the series hook */
    title(text, sub) { state.cards.push({ k: 'title', text, sub, u: raw }) },
    tag(c, text, sub) { state.cards.push({ k: 'tag', c, text, sub, u: d.u }) },
    label(text, big) { state.cards.push({ k: 'label', text, big, u: d.u }) },
    end(text, sub) { state.cards.push({ k: 'end', text, sub, u: d.u }) },
    /** Seconds of the video for a word of this line, seconds into it, or { global: seconds } (for things that span lines). */
    when(at) { return typeof at === 'object' && at ? at.global : lineStart + (typeof at === 'string' ? d.at(at) : at ?? 0) },
    /** A one-shot effect at [x, y, z] when `at` comes: 'sparkle' | 'puff' | 'debris' | 'notes' | 'feathers' | 'confetti'.
     * opts: { n, size, color, spread, floor, seed } (burst.js). Call it every frame of the shot, like everything else. */
    burst(kind, at, pos, opts = {}) { const g = d.when(at); burstAt(env.scene, kind, t - g, pos, opts); if (t >= g) d.auto({ sparkle: 'ting', puff: 'pop', debris: 'drop', notes: 'pop', feathers: 'swoosh', confetti: 'pop', poof: 'pop', hearts: 'ting', dizzy: 'ting' }[kind], g, `burst:${kind}:${g.toFixed(2)}`, kind === 'feathers' ? -8 : kind === 'poof' ? -1 : -3) },
    /** Something appears: a white poof cloud covers the spot, it is there at full size when the cloud thins, glowing
     * yellow dots scatter (the game look; it never visibly scales up). obj: a group or model; size: its normal scale. */
    appear(obj, at, { size = 1, pos } = {}) {
      const a = t - d.when(at); if (pos) obj.position.set(...pos)
      if (a < 0.1) { obj.visible = false } else { obj.visible = true; const q = Math.min(1, (a - 0.1) / 0.18); obj.scale.setScalar(Math.max(0.001, size * (1 + 0.08 * Math.sin(q * Math.PI)))) }
      if (a < 0) return; d.auto('pop', d.when(at), `appear:${obj.uuid}`, -1)
      const p = obj.position; burstAt(env.scene, 'poof', a, [p.x, p.y + 1.1 * size, p.z], { size: 1.3 * size }); if (a < 0.1) return
      if (!obj.userData.ownMats) { obj.traverse((o) => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone() }); obj.userData.ownMats = true }   // its own materials: the glow lights only this one
      const glow = Math.max(0, 1 - a / 0.5); obj.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) m?.emissive?.setRGB(glow, glow, glow) })
    },
    /** Something vanishes: shrinks away in a puff of dust + a few sparkles. Hidden after. */
    vanish(obj, at, { size = 1 } = {}) {
      const a = t - d.when(at), p = obj.position; if (a < 0) { obj.visible = true; obj.scale.setScalar(size); return } d.auto('pop', d.when(at), `vanish:${obj.uuid}`)
      obj.visible = a < 0.1; obj.scale.setScalar(size)   // gone behind the poof cloud
      burstAt(env.scene, 'poof', a, [p.x, p.y + 1 * size, p.z], { size: 1.3 * size })
    },
    /** A quick camera shake when `at` comes (an impact, a slam): strength in studs (0.3 small, 0.8 big), dies in `dur` s. */
    shake(at, strength = 0.4, dur = 0.35) { state.shakes.push([d.when(at), strength, dur]) },
    /** Knock something over when `at` comes: mode 'tip' (falls over on its side, a small bounce) or 'fly' (thrown with
     * spin in direction dir [dx, dz], landing on the ground). obj: a group standing on y = its base. */
    knock(obj, at, { dir = [1, 0], mode = 'tip', dist = 6, height = 3 } = {}) {
      const a = t - d.when(at), L = Math.hypot(dir[0], dir[1]) || 1, ux = dir[0] / L, uz = dir[1] / L
      obj.userData.base ??= obj.position.clone(); const b = obj.userData.base; obj.position.copy(b); obj.rotation.set(0, obj.rotation.y, 0)
      if (a <= 0) return
      d.auto(mode === 'tip' ? 'drop' : 'break', d.when(at), `knock:${obj.uuid}`, mode === 'tip' ? 0 : -2)
      burstAt(env.scene, 'puff', a, [b.x, b.y + 0.8, b.z], { size: 1.2, n: 7 }); if (mode === 'fly') burstAt(env.scene, 'debris', a, [b.x, b.y + 1, b.z], { floor: b.y, n: 6, size: 0.8 })   // automatic dust (and bits)
      if (mode === 'tip') { const k = Math.min(1, a / 0.38), ang = (Math.PI / 2) * (k * k) - (a > 0.38 && a < 0.6 ? Math.sin(((a - 0.38) / 0.22) * Math.PI) * 0.12 : 0)
        obj.rotation.x = uz * ang; obj.rotation.z = -ux * ang; obj.position.x = b.x + ux * Math.sin(ang) * 0.6; obj.position.z = b.z + uz * Math.sin(ang) * 0.6 }
      else { const m = ballistic(a, { x: b.x, y0: b.y, z: b.z, vx: ux * dist, vz: uz * dist, vy: Math.sqrt(2 * 60 * height), g: 60, landY: b.y }); obj.position.set(m.x, m.y, m.z); const sp = m.landed ? Math.min(1, m.after * 3) : 1; obj.rotation.x = uz * (m.landed ? Math.PI / 2 : a * 9); obj.rotation.z = -ux * (m.landed ? Math.PI / 2 : a * 9) * sp }
    },
    /** A car driving a route [[x, z], ...] (keep to the road lanes), from `at`: speeds up (accel), turns smoothly at the
     * corners, brakes to a stop at the end; wheels spin if the model has them. y = road height (-0.2). Returns { stopped }. */
    drive(car, route, at, { speed = 10, accel = 8, y = -0.2 } = {}) {
      const a = Math.max(0, t - d.when(at)), total = route.slice(1).reduce((s_, p, i) => s_ + Math.hypot(p[0] - route[i][0], p[1] - route[i][1]), 0)
      const ta = speed / accel, da = (speed * ta) / 2, cruise = Math.max(0, total - 2 * da), tc = cruise / speed, T_ = 2 * ta + tc
      const dist = a < ta ? (accel * a * a) / 2 : a < ta + tc ? da + speed * (a - ta) : a < T_ ? total - (accel * (T_ - a) ** 2) / 2 : total
      const p = along(route, dist), q = along(route, Math.min(total, dist + 2.5)), yaw = Math.atan2(q.x - p.x, q.z - p.z) || p.yaw   // look ahead: turns ease in
      car.position.set(p.x, y, p.z); car.rotation.y = yaw
      { // the car feels driven: wheels roll with the distance, the front ones steer into the bend, the body squats when it
        // speeds up, dives when it brakes, leans out of corners and bobs a little (our cars; Polyfork wheels below)
        const U = car.userData, v = a < ta ? accel * a : a < ta + tc ? speed : a < T_ ? accel * (T_ - a) : 0, sm = (x) => Math.max(0, Math.min(1, x)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, x)))
        const lon = a < ta ? accel * (1 - sm((a - ta + 0.25) / 0.25)) : a < ta + tc ? -accel * sm((a - ta - tc + 0.3) / 0.3) : a < T_ ? -accel * (1 - sm((a - T_ + 0.15) / 0.3)) : 0
        const back = along(route, Math.max(0, dist - 2.5)), ahead = q, turn = Math.atan2(Math.sin(Math.atan2(ahead.x - p.x, ahead.z - p.z) - Math.atan2(p.x - back.x, p.z - back.z)), Math.cos(Math.atan2(ahead.x - p.x, ahead.z - p.z) - Math.atan2(p.x - back.x, p.z - back.z))), curv = dist > 0.1 ? turn / 2.5 : 0
        if (U.wheels) { const wb = (U.wheelbase || 4.7) * (U.scale || 1), steer = Math.max(-0.55, Math.min(0.55, Math.atan(wb * curv)))
          for (const w of U.wheels) { w.rotation.x = dist / ((U.scale || 1) * w.userData.rr); w.rotation.y = w.userData.front ? steer : 0 } }
        if (U.body) { const k = Math.min(1, v / 6); U.body.rotation.x = Math.max(-0.06, Math.min(0.06, -0.0065 * lon)); U.body.rotation.z = Math.max(-0.07, Math.min(0.07, 0.0022 * v * v * curv))  /* squat lifts the nose, braking dives it; a left turn leans the body right */; U.body.position.y = 0.035 * Math.sin(dist * 1.7) * k }
      }
      if (a > ta + tc && a < T_ + 0.2 && speed > 8) burstAt(env.scene, 'puff', a - (ta + tc), [p.x, y + 0.4, p.z - Math.cos(yaw) * 1.5], { size: 0.8, n: 5, life: 0.9, seed: 21 })   // automatic: tyre dust when it brakes
      for (const w of ['wheel-fl', 'wheel-fr', 'wheel-rl', 'wheel-rr']) car.userData.part?.(w, (dist / 1.1) * (180 / Math.PI))
      return { stopped: a >= T_ }
    },
    /**
     * Someone gets into a car: walks from `from` [x, z] to the driver's door, the door swings open (an arm reaches for
     * it), they slide into the seat sitting down, the door closes; then they ride along wherever the car is (call it
     * every frame, also while d.drive moves the car). at: a word of this line, seconds, or { global: s }.
     * Vans, pickups, buses and trucks have no opening door: they just climb in. Returns { seated }.
     */
    getIn(c, car, at, { from, face = 'neutral', speed = 3 } = {}) { const te = t - d.when(at); return seatTimeline(c, car, te, from, face, speed, false) },
    /** Someone gets out of a car (the reverse): door opens, they step out beside it, the door closes. They then stand
     * by the door (keep calling it, or take over with your own d.show / d.walk once it returns { out: true }). */
    getOut(c, car, at, { face = 'neutral' } = {}) { const te = t - d.when(at); return seatTimeline(c, car, te, null, face, 3, true) },
    /**
     * A close-up of a character that keeps the face in the upper half, clear of the captions.
     * side: degrees around them (0 = straight on, 30 = from their left); tight: 1 = normal, 0.8 = closer, 1.4 = medium;
     * low: camera height offset in studs (negative = low angle).
     */
    closeUp(c, { side = 0, tight = 1, low = 0, lens = 39 } = {}) {
      const s = c.root.scale.x, p = c.root.position, a = c.root.rotation.y + D(side), dist = 7.2 * s * tight, fy = p.y + 4.45 * s
      d.cam([p.x + Math.sin(a) * dist, fy + 0.2 * s + low, p.z + Math.cos(a) * dist], [p.x, fy - 0.75 * s * tight, p.z], lens, dist)
    },
    /** When a word of this line is spoken (seconds into the line). at('the', 2) = the second "the". Unknown word: never. */
    at(word, nth = 1) { const hits = words.filter((x) => bare(x.word) === bare(word)); return hits[nth - 1] ? hits[nth - 1].start : 1e9 },
    /**
     * Sub-shots inside one line: cut('laugh', 'balloon') is 0 before "laugh", 1 from "laugh", 2 from "balloon".
     * A word may be ['the', 2] for its second use. Afterwards d.u is the time since that sub-shot began.
     */
    cut(...ws) { d.cutByScene = true; let n = 0, t0 = 0, after = -1   /* a word listed again cuts on its NEXT time said: d.cut('huss', 'huss', 'huss') = each Huss */
      for (const w of ws) { const at0 = Array.isArray(w) ? d.at(...w) : (words.find((x) => bare(x.word) === bare(w) && x.start > after)?.start ?? d.at(w)); after = at0; const a = at0 - 0.06; if (raw >= a) { n++; t0 = a } } d.u = raw - t0; d.n = n; d.t0 = t0; return n },
    /** Bounce on the spot (laughing, excited, angry). Marks them airborne for the frame check. */
    hop(c, amt = 0.35, speed = 9) { c.root.position.y += Math.abs(Math.sin(t * speed)) * amt; c.airborne = true },
    /** Hands and head move, for someone who is talking or explaining. */
    gest(c) { c.pose({ armR: [58 + Math.sin(t * 7) * 26, 16], armL: [24 + Math.sin(t * 5 + 1) * 18, 10], head: [Math.sin(t * 8) * 4, Math.sin(t * 2.3) * 8, 0] }) },
    /** A quick squash and stretch in the first 0.2 s of a sub-shot. Call it after cut(). */
    pop(c) { log.push({ kind: 'pop', key: `pop:${index}:${d.n}:${c.name}`, at: lineStart + d.t0, name: c.name }); const q = cl(d.u / 0.2), b = c.root.scale.x; c.root.scale.y = b * (1 + 0.14 * Math.sin(q * Math.PI) * (1 - q)) },
    /** This character is the one speaking the line: their mouth follows the voice. */
    talk(c) { c.talking = true; c.speak(speaking ? mouthAt(state.mouth, t) : null) },
    /** The narrator's voice-over: their mouth follows the voice if they are on screen, without making them the shot's speaker (they may be turned away in a wide). */
    voice(c) { c.voicing = true; c.speak(speaking ? mouthAt(state.mouth, t) : null) },
    /** Laughing body: arms out, head bobbing. */
    laugh(c, amt = 1) { c.pose({ armL: [20 * amt, 30 * amt], armR: [20 * amt, 30 * amt], head: [-10 + Math.sin(t * 18) * 5 * amt, 0, 0], torso: [-6 * amt, 0, 0] }) },
    /** A big number or word at the top of the frame for this moment (it covers the top 30 %). */
    big(text) {
      const bl = (state.bigLines ??= {}); bl[index] = true
      if (!/\d/.test(String(text))) state.framing.push(`BIG: "${text}" is not a number; d.big is for a counted number the line says`)
      if (bl[index - 1]) state.framing.push(`BIG: line ${index} and line ${index + 1} both show a big number; keep them for the numbers that matter`)
      state.big = String(text); log.push({ kind: 'big', key: `big:${index}:${text}`, at: t, text: String(text) })
    },
    /** This shot shows a thing, not a person (a frog, a sign, an empty street): no one has to be in frame. */
    allowEmpty() { state.allowEmpty = true },
    /**
     * Shot presets that frame people correctly by themselves (heads never cut, the face in the upper half):
     *   d.shot('face', c, { side })     close-up              d.shot('medium', c, { side })  waist up
     *   d.shot('wide', c, { side })     whole body + place    d.shot('low', c, { side })     low hero angle
     *   d.shot('top', c)                looking down          d.shot('ots', a, { at: b })    over a's shoulder at b
     *   d.shot('two', a, { with: b })   both in frame
     * side: degrees around them (0 = from the front, the way they face). dof is set for a soft background.
     */
    /** (engine) which automatic sub-shot of this line we are in (0 = the first), or -1 when the scene cuts or holds it itself. */
    autoPart() { if (d.cutByScene || d.holdShot || d.free) return -1
      if (!d.autoCuts) { const b = [0]; let last = 0; const end = words.length ? words[words.length - 1].end : 0
        for (const w of words) if (w.start - last >= 1.0 && end - w.start >= 0.6) { b.push(w.start - 0.06); last = w.start }
        d.autoCuts = b }
      let n = 0; for (let i = 1; i < d.autoCuts.length; i++) if (raw >= d.autoCuts[i]) n = i
      if (n > 0) { d.n = n; d.u = raw - d.autoCuts[n]; d.t0 = d.autoCuts[n] } return n },
    shot(kind, c, { side = 0, at: other, with: pal, lens } = {}) {
      d.inShot = true; d.subject = c
      // the playbook's framing rule, whoever wrote the shot: never two close-ups in a row unless the face is shock, fear or
      // defeat (a run of close-ups reads as 'zoomed in all the time'); d.closeUp(c) when you really mean it
      { const key = `${index}:${d.n}`, L = (globalThis.FK_SHOTLOG ??= { cur: null, curKind: null, prevKind: null })
        if (L.cur !== key) { L.prevKind = L.curKind; L.prevSubject = L.curSubject; L.prevSide = L.curSide; L.curSubject = null; L.cur = key }
        if (kind === 'face' && L.prevKind === 'face' && !['shock', 'sad', 'worried'].includes(familyOf(c.face))) kind = 'medium'
        // no jump cuts: a cut to the same person in the same framing as the shot before reads as the camera jerking.
        // Make it a clearly new picture: the other side, and a low angle instead of a second medium.
        if (L.cur === key && L.curSubject == null) L.curSubject = c.name
        if (L.prevSubject === c.name && L.prevKind === kind && L.prevKind != null) { side = (L.prevSide ?? 0) > 0 ? -38 : 38; if (kind === 'medium') kind = 'low'; else if (kind === 'low') kind = 'medium' }
        L.curKind = kind; L.curSide = side }
      // Playbook pacing by default: a line the scene did not cut with d.cut is cut here, about once a second on a spoken
      // word, and every part gets a different framing and side (the scene's own kind first). d.cut(...) or
      // d.hold() in the scene turns this off for that line.
      { const n = d.autoPart()
        if (n > 0) {
          // framing by emotion, like the playbook: shock / defeat close-up, anger low angle, a group wide, otherwise medium
          const fam = familyOf(c.face), many = cast.filter((x) => x.root.visible).length >= 3
          kind = fam === 'shock' || fam === 'sad' ? 'face' : fam === 'angry' ? 'low' : many && n % 2 === 0 ? 'wide' : 'medium'; side = side + (n % 2 ? 24 : -20) }
      }
      if (c.facingItem && !c.sitting && Math.abs(side) < 60 && kind !== 'ots') side = (side >= 0 ? 1 : -1) * 78   // facing a fridge, a stove, a desk: film them in profile, never from behind
      if (c.sitting && kind !== 'ots') side = Math.max(-32, Math.min(32, side))   // v3.8: seated at a table: filmed from the front, across the table (from the side the chair back blocked the face)
      if (side === 0 && kind !== 'ots' && kind !== 'two') { const hh = Math.abs(Math.sin((index + 1) * 91.7 + (d.n + 1) * 37.3 + c.name.length * 13.1) * 9973) % 1; side = [34, -34, 48, -48, 22, -22, 40, -40][Math.floor(hh * 8)]
        // nobody else may stand between the lens and the subject: try this side, the other side, then straighter
        const P0 = c.root.position, R = ({ face: 7, medium: 15, wide: 25, low: 12.5, top: 3 }[kind] ?? 15) * c.root.scale.x
        const blocked = (sd) => { const aa = c.root.rotation.y + D(sd), cx = P0.x + Math.sin(aa) * R, cz = P0.z + Math.cos(aa) * R
          return cast.some((q) => { if (q === c || !q.root.visible) return false; const qx = q.root.position.x - P0.x, qz = q.root.position.z - P0.z, vx = cx - P0.x, vz = cz - P0.z, L2 = vx * vx + vz * vz, t = (qx * vx + qz * vz) / L2
            if (t < 0.12 || t > 1.05) return false; const ex = qx - vx * t, ez = qz - vz * t, far = (1 - t) * Math.sqrt(L2); return Math.hypot(ex, ez) < 1.9 * q.root.scale.x + far * 0.45 * Math.min(1, q.root.scale.x / c.root.scale.x - 0.4) }) }   // anyone nearer the lens than the subject and inside the picture (a big person beside a small one counts)
        side = [side, -side, side / 2, -side / 2, 0].find((sd) => !blocked(sd)) ?? side }   // a three-quarter angle by default, a different one each shot (the OG shorts are almost never straight from the front)
      const s = c.root.scale.x, p = c.root.position, a = c.root.rotation.y + D(side), head = p.y + 4.45 * s
      const around = (dist, h, lookY, fov) => d.cam([p.x + Math.sin(a) * dist, h, p.z + Math.cos(a) * dist], [p.x, lookY, p.z], lens ?? fov, dist)
      if (kind === 'face') return d.closeUp(c, { side, tight: 1.15 })
      if (kind === 'medium') { const vh = [-2.2, 0, 2.6, -1, 1.4][Math.floor(Math.abs(Math.sin((index + 1) * 12.9 + (d.n + 1) * 78.2) * 4375.5) % 1 * 5)]   // camera height varies shot to shot: a bit low, eye level, a bit high (the OG never sits at one height)
        return around(15 * s, head - 0.6 * s + vh * s, head - 1.8 * s, 44) }
      if (kind === 'wide') return around(25 * s, p.y + 5 * s, p.y + 2.6 * s, 50)
      if (kind === 'low') return around(12.5 * s, p.y + 1.1 * s, head - 0.8 * s, 48)
      if (kind === 'top') return d.cam([p.x + Math.sin(a) * 2 * s, p.y + 15 * s, p.z + Math.cos(a) * 2 * s], [p.x, p.y + 1.5 * s, p.z], lens ?? 46, 15 * s)
      if (kind === 'ots' && other) { const q = other.root.position, qs = other.root.scale.x, dx = p.x - q.x, dz = p.z - q.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L
        d.subject = other; c.facesAway = true; c.root.rotation.y = Math.atan2(q.x - p.x, q.z - p.z)   // the shoulder turns to the one we look at; that one is the subject (faces the lens)
        return d.cam([p.x + ux * 3.2 * s - uz * 1.4 * s, head + 0.4 * s, p.z + uz * 3.2 * s + ux * 1.4 * s], [q.x, q.y + 4.3 * qs, q.z], lens ?? 42, L + 3.2 * s) }
      if (kind === 'two' && pal) { const q = pal.root.position, mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, sep = Math.hypot(p.x - q.x, p.z - q.z), dist = Math.max(10, sep * 2.1) * s, aa = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI / 2 + D(side)
        return d.cam([mx + Math.sin(aa) * dist, head - 0.4 * s, mz + Math.cos(aa) * dist], [mx, head - 1.2 * s, mz], lens ?? 46, dist) }
      throw new Error(`d.shot: unknown kind "${kind}" (face, medium, wide, low, top, ots, two)`)
    },
    /**
     * A sound for a story moment: d.sfx('hit', 'door') plays it when "door" is said, d.sfx('whoosh', 1.2) 1.2 s into the line.
     * Sounds: whoosh, whoosh2, swoosh, click, pop, ting, camera, snap, break, hit, drop. opts: { gain (dB), pitch (semitones) }.
     */
    sfx(name, at, { gain = 0, pitch = 0 } = {}) { const s = typeof at === 'string' ? d.at(at) : at ?? d.t0; if (s < 1e8) log.push({ kind: 'sfx', key: `sfx:${index}:${name}:${at}`, at: lineStart + s, name, gain, pitch }) },
    /** Call last in update(): runs the frame check on everyone visible who is standing on the floor at height floorY. */
    done(floorY = 0) {
      // quoted speech in the narration ("Mom said, take out the trash", "the teacher yelled, sit down", "I asked, why")
      // makes that character lip-sync from the quote to the end of the line, without the scene asking
      if (words.length && !cast.some((c) => c.talking)) { const said = /^(said|says|yelled|yells|screamed|screams|asked|asks|shouted|shouts|whispered|whispers|replied|replies|told|tells|goes|went|cried|cries)[,.:]?$/i, low = words.map((w) => w.word.toLowerCase().replace(/[^a-z']/g, ''))
        for (let v = 1; v < words.length - 1; v++) { if (!said.test(words[v].word)) continue
          const who = low[v - 1] === 'i' ? cast.find((c) => /^(me|i|narrator)$/i.test(c.name)) : cast.find((c) => c.name.toLowerCase() === low[v - 1] || c.name.toLowerCase().replace(/\s+/g, '') === low[v - 1])
          if (who && who.root.visible && raw >= words[v + 1].start - 0.05) { if (!d.subject || d.subject === who) d.talk(who); else d.voice(who) } break } }   // the shot is on someone else: their mouth still moves, the framing stays with the shot's own subject
      // safeguard 1: a scene with no daylight or room light (only small lamps) is lit with a bright default, once
      if (env.scene && !env.scene.userData.lightChecked) { env.scene.userData.lightChecked = true; let base = false
        env.scene.traverse((o) => { if (o.isHemisphereLight || o.isAmbientLight || (o.isDirectionalLight && o.intensity > 0.3)) base = true })
        if (!base) { const h = new T.HemisphereLight('#dfe9ff', '#b8b0a0', 1.15), sun = new T.DirectionalLight('#fff4e0', 1.6); sun.position.set(-30, 60, 40); env.scene.add(h, sun); console.log('LIGHT: the scene had no daylight or room light, so a bright default light was added (use mood() or a room from indoor() for your own).') } }
      // safeguard 3 (before the facing rule): nobody stays planted on one spot. When a new person becomes the focus of a
      // line (or the place changes), they walk into their spot from the side over the first 0.7 s, then turn to the camera.
      // Only when the path is clear and the scene isn't moving them itself; d.still(c) or d.hold() keeps them planted.
      { const lead = d.subject ?? cast.find((x) => x.talking), log = (globalThis.FK_LEADLOG ??= {}), kind = env.story?.kind ?? 'comedy'
        if (kind !== 'chant' && globalThis.FK_DIRECTED !== true && lead && lead.root.visible && !d.holdShot && !lead.walking && !lead.riding && !lead.sitting && !lead.airborne && !lead.still && !lead.emoting && env.scene) {
          const p = lead.root.position, here = `${lead.name}@${Math.round(p.x / 40)},${Math.round(p.z / 40)}`
          if (raw < 0.05 || !(index in log)) log[index] = here
          const prev = log[index - 1], fresh = log[index] === here && prev !== here, W = kind === 'scary' ? 1.3 : 0.7
          if (fresh && raw < W) {
            camera.updateMatrixWorld(true); const cr = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0); cr.y = 0; cr.normalize()
            const s = lead.root.scale.x, dist = (kind === 'scary' ? 1.6 : 2.4) * s, pick = [index % 2 ? 1 : -1, index % 2 ? -1 : 1].find((sd) => { for (const f of [1, 0.66, 0.33]) if (!fits(env.scene, p.x + cr.x * dist * sd * f, p.y, p.z + cr.z * dist * sd * f, s)) return false; return true })
            if (pick) { const u = raw / W, e = kind === 'scary' ? u : 1 - (1 - u) ** 2, k = (1 - e) * dist * pick, faceTo = lead.root.rotation.y
              p.x += cr.x * k; p.z += cr.z * k
              lead.walkingIn = true; (lead.allow ??= []).push(`${lead.name}: armR in torso`, `${lead.name}: armL in torso`)   /* a walk-in may start out of frame (the framing check skips it) and swings an arm past its own body */
              { const wy = Math.atan2(-cr.x * pick, -cr.z * pick), dy = Math.atan2(Math.sin(faceTo - wy), Math.cos(faceTo - wy)), st = Math.min(1, Math.max(0, (u - 0.6) / 0.4)), ss = st * st * (3 - 2 * st)
                lead.root.rotation.y = wy + dy * (0.55 + 0.45 * ss)   /* walking in turned three-quarters to the camera (never a back), easing round to face it */
                if (ss < 1) { lead.walk(raw * 9, 34 * (1 - ss)); lead.walking = true } } } } } }   /* the stride shortens to a stop, no snap */
      // safeguard 2: the speaker and the person the shot is aimed at face the camera at least three-quarters (never a talking back)
      { camera.updateMatrixWorld(true); const cp = camera.position
        for (const c of new Set([d.subject, ...cast.filter((x) => x.talking)])) { if (!c || !c.root.visible || c.walking || c.riding || c.sitting || c.airborne || c.still || c.facesAway) continue
          const p = c.root.position, toCam = Math.atan2(cp.x - p.x, cp.z - p.z), yaw = c.root.rotation.y, diff = Math.atan2(Math.sin(toCam - yaw), Math.cos(toCam - yaw)), lim = D(55)
          if (Math.abs(diff) > lim) c.root.rotation.y = toCam - Math.sign(diff) * lim } }
      { const cp = camera.position, pc = state.prevCam, dt = pc ? t - pc[3] : 1   // a cut the scene made without d.cut (a camera jump between two frames): log it like a shot
        if (pc && dt > 0 && dt < 0.1 && Math.hypot(cp.x - pc[0], cp.y - pc[1], cp.z - pc[2]) > 1.5 && !state.insert) log.push({ kind: 'shot', key: `jump:${t.toFixed(2)}`, at: t, cam: [cp.x, cp.y, cp.z] })
        state.prevCam = [cp.x, cp.y, cp.z, t]; state.cutNow = !pc || (dt > 0 && dt < 0.1 && Math.hypot(cp.x - pc[0], cp.y - pc[1], cp.z - pc[2]) > 1.5) }
      for (const { c, m, tt, drop } of state.alive ?? []) { const J = c.joints; if (!J) continue   // a fall stays alive whatever pose the scene set
        if (m.air && !m.landed) { const f = Math.min(1, tt / 0.25)
          J.sh.L.rotation.x += Math.sin(t * 19) * 0.7 * f; J.sh.R.rotation.x -= Math.sin(t * 19 + 0.8) * 0.7 * f; J.sh.L.rotation.z += Math.abs(Math.sin(t * 11)) * 0.4 * f; J.sh.R.rotation.z -= Math.abs(Math.sin(t * 11 + 1)) * 0.4 * f
          J.hip.L.rotation.x += Math.sin(t * 15) * 0.6 * f; J.hip.R.rotation.x -= Math.sin(t * 15) * 0.6 * f
          if (drop > 4) { c.root.rotation.z += Math.sin(tt * 4.5) * 0.35 * f; c.root.rotation.x += Math.sin(tt * 3.1 + 1) * 0.25 * f } }   // a long drop tumbles
        else if (m.landed && m.after < 0.6) { const k = 1 - m.after / 0.6; J.sh.L.rotation.z += 0.9 * k; J.sh.R.rotation.z -= 0.9 * k; J.hip.L.rotation.x -= 0.35 * k; J.hip.R.rotation.x -= 0.35 * k }   // arms out, knees soft on landing
      }
      window.FK_SHOT = globalThis.FK_TAKENAME ? `take:${globalThis.FK_TAKENAME}` : `${index}:${d.n}:${state.insert ? 'card' : ''}`; window.FK_CUT = !!state.cutNow && !globalThis.FK_TAKENAME;   /* v3.8: inside a one take every per-shot decision (who sits out, what is lifted, which car waits) is made once for the whole take: no pops at its inner shot changes */ window.FK_CAMAT = [camera.position.x, camera.position.z]; window.FK_CAMT = globalThis.FK_T
      { camera.updateMatrixWorld(true); const v = new T.Vector3(); window.FK_INSHOT = cast.filter((c) => { if (!c.root.visible) return false; const q = c.parts.head.getWorldPosition(v).project(camera), b = c.parts.torso.getWorldPosition(new T.Vector3()).project(camera); return (q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1) || (b.z < 1 && Math.abs(b.x) < 1 && Math.abs(b.y) < 1) }).map((c) => c.name) }   // who is in this frame (the shot plan's "who")   // for the pace check (render.mjs)
      act(env, cast, state, d.u, d.n)   // everyone keeps moving: gestures on the words, listeners look at the speaker, idle variety, word emotes
      smooth(cast, state, t, window.FPS, state.cutNow)   // poses that jump inside a shot ease instead of snapping
      unclip(cast)   // an automatic gesture never hits anyone
      // nobody stands inside anybody: standing people whose bodies overlap are nudged apart (big bodies, arms out); people
      // sitting, lying, riding or allowed to touch are left where the scene put them
      { const free = cast.filter((c) => c.root.visible && !c.touching && !c.sitting && !c.riding && !c.airborne && !c.allowTouch)
        for (let pass = 0; pass < 3; pass++) for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) { const A = free[i], B = free[j]; A.root.updateMatrixWorld(true); B.root.updateMatrixWorld(true)
          const a = new T.Box3().setFromObject(A.root), b = new T.Box3().setFromObject(B.root); if (!a.intersectsBox(b) || Math.abs(A.root.position.y - B.root.position.y) > 3) continue
          const dx = B.root.position.x - A.root.position.x, dz = B.root.position.z - A.root.position.z, L = Math.hypot(dx, dz) || 1, ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x), oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z), push = (Math.abs(dx) >= Math.abs(dz) ? ox : oz) / 2 + 0.15
          const ux = Math.abs(dx) >= Math.abs(dz) ? Math.sign(dx || 1) : 0, uz = Math.abs(dx) >= Math.abs(dz) ? 0 : Math.sign(dz || 1)
          A.root.position.x -= ux * push; A.root.position.z -= uz * push; B.root.position.x += ux * push; B.root.position.z += uz * push } }
      // nothing moves backwards: a moving vehicle faces the way it travels (cars never slide sideways or reverse unless the
      // scene sets car.userData.reversing); a person moving against the way they face is turned to face where they go
      // (c.backing = true for a deliberate step back). Measured frame to frame, so every scene and helper gets it.
      if (env.scene) { const fps = window.FPS || 30, M = (state.motion ??= new Map())
        const vehs = (env.scene.userData.vehList ??= (() => { const a = []; env.scene.traverse((o) => { if (o.userData.vehicle || (o.userData.real && o.userData.kind)) a.push(o) }); return a.filter((v) => { for (let q = v.parent; q; q = q.parent) if (a.includes(q)) return false; return true }) })())
        const track = (o, fix) => { const p = o.position, prev = M.get(o); if (prev && t > prev.t && t - prev.t < 2.5 / fps) { const dx = p.x - prev.x, dz = p.z - prev.z, dist = Math.hypot(dx, dz), sp = dist / (t - prev.t); if (sp > 0.8 && dist < 6) fix(dx, dz, dist, sp) } M.set(o, { x: p.x, z: p.z, t }) }
        for (const v of vehs) if (v.visible) track(v, (dx, dz, dist, sp) => { if (sp > 1 && !v.userData.reversing) v.rotation.y = Math.atan2(dx, dz) })   /* vehicles: front toward +z */
        for (const c of cast) if (c.root.visible) track(c.root, (dx, dz, dist) => { if (c.backing || c.riding || c.airborne || c.sitting || c.root.userData.base) return; const ry = c.root.rotation.y; if ((dx * Math.sin(ry) + dz * Math.cos(ry)) / dist < -0.2) c.root.rotation.y = Math.atan2(dx, dz) }) }
      { const AP = globalThis.FK_AFTERPOSE ?? []; globalThis.FK_AFTERPOSE = []; for (const f of AP) f() }   // things in hands follow the final pose (after easing, acting and spacing moved the arms)
      // AUTO-CORRECT, before anything is checked: the engine fixes what it can in this frame; the check only refuses what it can't
      if (env.scene) env.scene.userData.frameT = t   // vehicles are measured once per frame (game.js movingSolids)
      const fixP0 = camera.position.clone(), fixQ0 = camera.quaternion.clone()   // the camera before auto-correct (to ease the correction in)
      if (env.scene && globalThis.FK_AUTOFIX !== false) {
        const visA = cast.filter((c) => c.root.visible), lookV = new T.Vector3(...(state.look ?? [camera.position.x, camera.position.y, camera.position.z - 6])), aim = (pt) => { camera.lookAt(pt); camera.updateMatrixWorld(true) }
        // feet: nobody's soles below the floor they stand on
        for (const c of visA) { if (c.airborne || c.sitting || c.riding) continue; c.root.updateMatrixWorld(true); let low = Infinity; for (const sname of ['soleL', 'soleR']) if (c.parts[sname]) low = Math.min(low, new T.Box3().setFromObject(c.parts[sname]).min.y); const fl = c.root.position.y > floorY + 1 ? Math.round(c.root.position.y / 12) * 12 : floorY; if (low < fl - 0.04 && low > fl - 2) c.root.position.y += fl - low + 0.01 }   /* upstairs: the floor of that storey */
        // arms: an arm inside someone else drops to the side (whoever posed it)
        for (const x of collisionsOf(visA, -1e9)) { const m = /^(\S+): (arm[LR]|hand[LR]) in (\S+)$/.exec(x); if (!m) continue; const c = visA.find((v2) => v2.name === m[1]); if (!c || c.allowTouch || m[3] === m[1] || (c.allow ?? []).includes(x)) continue; const g = m[2].endsWith('L') ? c.joints.sh.L : c.joints.sh.R; g.rotation.set(-D(3), 0, (m[2].endsWith('L') ? 1 : -1) * D(6)) }
        if (!state.insert) {
          camera.updateMatrixWorld(true)
          // arms never cover the face the shot is about, or sit against the lens (a giant block filling the picture):
          // someone else's -> they're cheated out of the shot; the subject's own -> that arm drops to their side
          { const named = visA.filter((c) => c.root.visible && !c.root.userData.extra && !/^(npc|someone)/.test(c.name)), cen = (c) => { const q = c.parts.torso.getWorldPosition(new T.Vector3()).project(camera); return q.z < 1 ? Math.hypot(q.x, q.y) : 9 }
            const lead0 = cast.find((c) => c.root.visible && c.talking) ?? (d.subject?.root.visible ? d.subject : null) ?? (named.length ? named.sort((a1, b1) => cen(a1) - cen(b1))[0] : null)   /* a wide shot with no subject: the story person nearest the middle is the one kept */
            const scr = (bx) => { const r = [Infinity, Infinity, -Infinity, -Infinity]; let front = false; for (let i = 0; i < 8; i++) { const v = new T.Vector3(i & 1 ? bx.max.x : bx.min.x, i & 2 ? bx.max.y : bx.min.y, i & 4 ? bx.max.z : bx.min.z).project(camera); if (v.z < 1) front = true; r[0] = Math.min(r[0], v.x); r[1] = Math.min(r[1], v.y); r[2] = Math.max(r[2], v.x); r[3] = Math.max(r[3], v.y) } return front ? r : null }
            const hb = lead0 ? new T.Box3().setFromObject(lead0.parts.head) : null, hs = hb && scr(hb), hd = hb ? hb.getCenter(new T.Vector3()).distanceTo(camera.position) : 0
            const bad = (c) => { for (const k of ['armL', 'armR', 'handL', 'handR']) { const pp = c.parts[k]; if (!pp) continue; const bx = new T.Box3().setFromObject(pp); if (bx.isEmpty()) continue; const r = scr(bx); if (!r || r[2] < -1 || r[0] > 1 || r[3] < -1 || r[1] > 1) continue; const dist = bx.distanceToPoint(camera.position)
                if (dist < 3.2 * c.root.scale.x) return k
                if (hs && bx.getCenter(new T.Vector3()).distanceTo(camera.position) < hd - 0.4) { const ox = Math.min(r[2], hs[2]) - Math.max(r[0], hs[0]), oy = Math.min(r[3], hs[3]) - Math.max(r[1], hs[1]); if (ox > 0 && oy > 0 && ox * oy > 0.25 * (hs[2] - hs[0]) * (hs[3] - hs[1])) return k }
                if (Math.max(-1, Math.min(1, r[2])) - Math.max(-1, Math.min(1, r[0])) > 0.6 && Math.max(-1, Math.min(1, r[3])) - Math.max(-1, Math.min(1, r[1])) > 0.6) return k }   /* one arm filling a quarter of the picture */
              return null }
            if (!globalThis.FK_TAKE) for (const c of visA) { if (c === lead0 || !c.root.visible || c.talking || c.voicing || c.planned) continue; if (bad(c)) (c.root.visible = false, c.root.userData.lensOut = true) }   /* in a one take the lens moves: people drift in and out of the edge, and cheating them out made them blink */
            /* someone cut by the frame edge (head out, only an arm or shoulder poking in) is cheated out too */
            if (!globalThis.FK_TAKE) for (const c of visA) { if (c === lead0 || !c.root.visible || c.talking || c.voicing || c.planned || c.walkingIn || c.walking || c.leaving || c.root.userData.extra) continue;   /* a seated background crowd at the frame edge is the room, not a mistake */   /* anyone walking (arriving, leaving, passing by) is filmed as is: they walk out of the frame, never vanish */ const h = c.parts.head.getWorldPosition(new T.Vector3()).project(camera);   /* a passer-by walking in or out of the frame is filmed as is */ if (h.z < 1 && Math.abs(h.x) < 0.8 && Math.abs(h.y) < 0.95) continue
              if (['armL', 'armR', 'torso'].some((k) => { const pp = c.parts[k]; if (!pp) return false; const r = scr(new T.Box3().setFromObject(pp)); return r && r[2] > -0.92 && r[0] < 0.92 && r[3] > -0.95 && r[1] < 0.95 })) (c.root.visible = false, c.root.userData.lensOut = true) }
            if (lead0?.authored) for (let k = 0; k < 3; k++) { const k2 = bad(lead0); if (!k2) break; const g = k2.endsWith('L') ? lead0.joints.sh.L : lead0.joints.sh.R; g.rotation.z += (k2.endsWith('L') ? 1 : -1) * D(22); lead0.root.updateMatrixWorld(true) }   // an authored pose (anim.js) keeps its arm: swung out to the side until the face shows, before the last resort below
            if (lead0) for (let k = 0; k < 2; k++) { const k2 = bad(lead0); if (!k2) break; const g = k2.endsWith('L') ? lead0.joints.sh.L : lead0.joints.sh.R; g.rotation.set(-D(3), 0, (k2.endsWith('L') ? 1 : -1) * D(6)); if (lead0.joints.el) for (const e of Object.values(lead0.joints.el)) e.rotation?.set?.(0, 0, 0); lead0.root.updateMatrixWorld(true) }
            if (lead0 && !state.camSmart) { const hc = lead0.parts.head.getWorldPosition(new T.Vector3()); for (let k = 0; k < 5 && bad(lead0); k++) { const back = camera.position.clone().sub(hc); back.y = Math.max(back.y, back.length() * 0.12); camera.position.copy(hc.clone().addScaledVector(back, 1.18)); aim(lookV) } } }
          // the lens is inside or against something: step forward toward what it films until it's clear
          for (let k = 0; k < 10; k++) { const cp = camera.position, dv = camera.getWorldDirection(new T.Vector3()), st = camInside(env.scene, [cp.x, cp.y, cp.z], [cp.x + dv.x * 6, cp.y + dv.y * 6, cp.z + dv.z * 6]); if (!st) break; const to = lookV.clone().sub(cp); if (to.length() < 3) break; cp.addScaledVector(to.normalize(), 1.2); aim(lookV) }
          // someone who isn't the subject standing right in front of the lens is cheated out of the shot
          for (const c of visA) { if (c === d.subject || c.talking || c.voicing || c.planned) continue; const tp = c.parts.torso.getWorldPosition(new T.Vector3()), q = tp.clone().project(camera); if (q.z < 1 && Math.abs(q.x) < 1.2 && (camera.position.distanceTo(tp) < 5 * c.root.scale.x || (c.root.userData.extra && Math.abs(q.x) < 0.85 && camera.position.distanceTo(tp) < 0.62 * camera.position.distanceTo(d.subject ? d.subject.root.position : lookV))))   /* a background student between the lens and the person filmed steps out for the shot (decided at the cut) */ (c.root.visible = false, c.root.userData.lensOut = true) }
          // the subject (or whoever talks) must show their face: re-aim, then pull back along the line until the head is in
          const lead = cast.find((c) => c.root.visible && c.talking) ?? (d.subject?.root.visible ? d.subject : null)
          if (lead && !lead.walkingIn && !state.camSmart) { const head = () => lead.parts.head.getWorldPosition(new T.Vector3()), inFrame = () => { const h = head().project(camera), top = head().add(new T.Vector3(0, 0.75 * lead.root.scale.x, 0)).project(camera); return h.z < 1 && Math.abs(h.x) < 0.9 && h.y > -0.75 && h.y < 0.88 && top.y < 1.02 }
            if (!inFrame()) { const mid = head().clone().lerp(lead.parts.torso.getWorldPosition(new T.Vector3()), 0.35); aim(mid); state.look = [mid.x, mid.y, mid.z]
              for (let k = 0; k < 5 && !inFrame(); k++) { const back = camera.position.clone().sub(mid); camera.position.copy(mid.clone().addScaledVector(back, 1.18)); aim(mid) } } }
          // nobody in the picture (and it isn't a shot of a thing): aim at the nearest person
          if (!state.allowEmpty && !state.camSmart && !visA.some((c) => c.root.visible && (() => { const q = c.parts.torso.getWorldPosition(new T.Vector3()).project(camera); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1 })())) {
            const near = visA.filter((c) => c.root.visible).sort((a1, b1) => a1.root.position.distanceTo(camera.position) - b1.root.position.distanceTo(camera.position))[0]; if (near) { const tp = near.parts.head.getWorldPosition(new T.Vector3()).lerp(near.parts.torso.getWorldPosition(new T.Vector3()), 0.4); aim(tp); state.look = [tp.x, tp.y, tp.z] } } }
      }
      { const key = globalThis.FK_TAKENAME ? `take:${globalThis.FK_TAKENAME}` : `${index}:${d.n}`, St = (state.outSticky ??= { key: '', set: new Set() }); if (St.key !== key || (state.cutNow && !globalThis.FK_TAKENAME) || globalThis.FK_STILLS) { St.key = key; St.set = new Set() }
        // who is taken out for the lens is decided once, in the shot's first frames, and kept for the whole shot (remembered
        // by shot for the drawing pass): nobody pops back, and nobody vanishes in the middle of a shot because a gesture
        // moved them over the frame's edge
        const LO = (globalThis.FK_LENSOUT ??= {}), fixed = !globalThis.FK_STILLS && LO[key]
        if (fixed) { for (const c of cast) if (c.root.userData.lensOut) { c.root.userData.lensOut = false; if (!fixed.includes(c.name)) c.root.visible = true } for (const c of cast) if (fixed.includes(c.name)) c.root.visible = false }
        else { for (const c of cast) if (c.root.userData.lensOut) { St.set.add(c); c.root.userData.lensOut = false } for (const c of St.set) c.root.visible = false
          if (!globalThis.FK_STILLS && d.u >= 0.1) LO[key] = [...St.set].map((c) => c.name) } }
      { // the camera never fixes itself mid-shot: the check pass (every frame, before anything is drawn) records the biggest
        // correction each shot needs, and the drawing pass applies it from the shot's first frame (a steady, planned framing).
        // Without a check pass (stills) a mid-shot correction eases in over ~0.3 s instead of snapping.
        const key = `${index}:${d.n}`, dp = camera.position.clone().sub(fixP0), dq = camera.quaternion.clone().multiply(fixQ0.clone().invert()), M = (window.FK_FIXMAX ??= {}), score = dp.length() + 20 * 2 * Math.acos(Math.min(1, Math.abs(dq.w)))
        const rec = window.FK_CHECK_ONLY && !window.FK_REPLAN && !state.camSmart; if (rec) { (window.FK_FRAMEKEY ??= {})[Math.round(t * (window.FPS || 30))] = key; if (!M[key] || score > M[key].score + 0.01) M[key] = { dp: dp.clone(), dq: dq.clone(), score } }
        { const S = state.fixEase, fps = window.FPS || 30, cont = S && S.key === key && t > S.t && t - S.t < 1.6 / fps, plan = !rec && !globalThis.FK_STILLS && !state.camSmart && M[key] && !M[key].off   /* a shot the plan would break (render.mjs re-check) keeps the eased per-frame correction */
          // position: the shot's planned back-off from its first frame (no mid-shot lurch); aim: follows the subject, eased
          if (plan && !M[key].dp.isVector3) { const v = M[key].dp; M[key].dp = Array.isArray(v) ? new T.Vector3(...v) : new T.Vector3(v.x, v.y, v.z) }   // a plan handed to another drawing page arrives as plain numbers
          const ep = plan ? M[key].dp.clone() : cont ? S.dp.lerp(dp, 0.07) : dp, eq = cont ? S.dq.slerp(dq, 0.07) : dq   /* a mid-shot correction glides in over about half a second (0.2 a frame read as a jolt) */
          camera.position.copy(fixP0).add(ep); camera.quaternion.copy(eq.clone().multiply(fixQ0)); camera.updateMatrixWorld(true)
          state.fixEase = { key, t, dp: ep, dq: eq } } }
      // the last word on the lens, after every correction: a sight line from what the shot films back to the lens; if a wall,
      // a door or anything solid of a building (even one cut away) is on it, the lens comes forward to the near side of it
      if (env.scene && !d.free) { const Lk = new T.Vector3(...(state.look ?? [camera.position.x, camera.position.y, camera.position.z])), cp = camera.position.clone(), dir = cp.clone().sub(Lk), len = dir.length()
        if (len > 1.5) { dir.normalize(); const rc = new T.Raycaster(Lk.clone().addScaledVector(dir, 0.6), dir, 0, len - 0.6 + 0.3); rc.camera = camera; let hitD = null
          for (const h of rc.intersectObject(env.scene, true)) { const o = h.object; if (!o.isMesh || o.userData.skyDome || o.userData.backdrop) continue; let solid = false, person = false; for (let q = o; q; q = q.parent) { if (q.userData.castRoot) person = true; if (q.userData.building || q.userData.cut) solid = true } if (person || !solid) continue; if (o.material?.transparent && (o.material.opacity ?? 1) < 0.6) continue; hitD = h.distance + 0.6; break }
          if (hitD != null && hitD < len) { const sp = state.camSmart; if (sp) { camera.position.set(...sp.pos); camera.lookAt(...sp.look); camera.updateMatrixWorld(true) } else { camera.position.copy(Lk.clone().addScaledVector(dir, Math.max(4.5, hitD - 0.8))); camera.updateMatrixWorld(true) } } } }   // a later correction pushed the lens into a wall: back to the place the smart camera verified with its sight lines
      { camera.updateMatrixWorld(true); const vis = cast.filter((c) => c.root.visible), v = new T.Vector3()   // framing: the speaker's face in shot; someone or something in every shot
        const walkIn = vis.some((c) => c.walkingIn)
        if (env.scene && !state.insert) { const cp = camera.position, dirv = camera.getWorldDirection(new T.Vector3()), look = [cp.x + dirv.x * 6, cp.y + dirv.y * 6, cp.z + dirv.z * 6], st = camInside(env.scene, [cp.x, cp.y, cp.z], look)
          if (st) state.framing.push(st === 'inside' ? 'FRAME: the camera is inside a wall, a prop or a tree (the picture is one flat colour): move the camera out' : 'FRAME: something is right against the camera lens (it fills the picture): move the camera or that thing') }
        for (const c of vis) if ((c.talking || c === d.subject) && !c.walkingIn && !state.insert && !state.allowEmpty) { const h = c.parts.head.getWorldPosition(v).project(camera), top = c.parts.head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.75 * c.root.scale.x, 0)).project(camera)
          if (h.z > 1 || Math.abs(h.x) > 0.95 || h.y < -0.8 || h.y > 0.95) state.framing.push(`FRAME: ${c.name} is ${c.talking ? "talking" : "the one this shot is aimed at"} but their face is out of the shot: in story.json, give this shot a medium or top frame, or another who`)
          else if (top.y > 1.05 && h.y > 0.6) state.framing.push(`FRAME: ${c.name}'s head is cut off at the top: use d.shot('medium', ${c.name})`) }
        // the readability gate (v3.8): would a viewer who never read the script understand this shot? (READ: lines refuse the video)
        if (!state.insert && !state.allowEmpty && globalThis.FK_READ !== false) { const S0 = d.subject, cp = camera.position, rc = Object.assign(new T.Raycaster(), { camera })   /* sprites (a medal's shine, a bubble) need the camera to be ray-tested: without it the line preview crashed */
          if (S0?.root.visible && !S0.walkingIn && !S0.leaving && !S0.lying) {
            const head = S0.parts.head.getWorldPosition(new T.Vector3()), f = [Math.sin(S0.root.rotation.y), Math.cos(S0.root.rotation.y)], tc = [cp.x - head.x, cp.z - head.z], tl = Math.hypot(...tc) || 1, front = (f[0] * tc[0] + f[1] * tc[1]) / tl
            if (front < 0.3 && !d.wideShot) state.framing.push(`READ: ${S0.name}'s face can't be read: the camera sees their ${front < -0.3 ? 'back' : 'side'}`)
            const hTop = head.clone().add(new T.Vector3(0, 0.6 * S0.root.scale.x, 0)).project(camera), hBot = head.clone().add(new T.Vector3(0, -0.6 * S0.root.scale.x, 0)).project(camera), hh = (hTop.y - hBot.y) / 2
            if (hh < 0.035 && !d.wideShot) state.framing.push(`READ: ${S0.name}'s face is too small to read (${Math.round(hh * 100)}% of the picture)`)
            // anything between the lens and the face (a chair back, a table, a bowl, someone else)
            const dir = head.clone().sub(cp), len = dir.length(); rc.set(cp.clone(), dir.normalize()); rc.near = 0.4; rc.far = len - 0.7
            const hit = rc.intersectObjects(env.scene.children, true).find((x) => { if (!x.object.visible || x.object.isSprite || x.object.material?.transparent) return false; for (let q = x.object; q; q = q.parent) { if (q === S0.root) return false; if (!q.visible) return false } return true })
            if (hit) { let nm = hit.object.name || 'something'; for (let q = hit.object; q; q = q.parent) { if (q.userData.castRoot) { nm = q.userData.name ?? 'someone'; break } if (q.userData.storyThing) { nm = 'the ' + q.userData.storyThing; break } if (q.userData.real) { nm = q.userData.real; break } } state.framing.push(`READ: ${nm} blocks ${S0.name}'s face from the camera`) } }
          // nobody inside anybody (seated people too)
          const ppl = vis.filter((c) => !c.root.userData.extra && !/^(npc|walker|someone)/.test(c.name))
          for (let i = 0; i < ppl.length; i++) for (let j = i + 1; j < ppl.length; j++) { const a = ppl[i].root.position, b = ppl[j].root.position; if (Math.hypot(a.x - b.x, a.z - b.z) < 2.2 * Math.max(ppl[i].root.scale.x, ppl[j].root.scale.x) && !ppl[i].touching && !ppl[j].touching) state.framing.push(`READ: ${ppl[i].name} and ${ppl[j].name} stand inside each other`) }
          // what the line names is in the picture
          for (const g of globalThis.FK_NEED ?? []) { let shown = g.visible; for (let q = g.parent; q && shown; q = q.parent) if (!q.visible) shown = false; if (!shown) { state.framing.push(`READ: the ${g.userData.storyThing ?? 'thing'} this line is about is not shown at all`); continue } const c0 = new T.Box3().setFromObject(g).getCenter(new T.Vector3()).project(camera); if (c0.z > 1 || Math.abs(c0.x) > 1 || Math.abs(c0.y) > 1) state.framing.push(`READ: the ${g.userData.storyThing ?? 'thing'} this line is about is not in the picture`) } }
        if (!state.insert) for (const c of vis) { const tp = c.parts.torso.getWorldPosition(new T.Vector3()), dist = camera.position.distanceTo(tp), q = tp.clone().project(camera), hq = c.parts.head.getWorldPosition(new T.Vector3()).project(camera)
          const tTop = tp.clone().add(new T.Vector3(0, c.root.scale.x, 0)).project(camera), tBot = tp.clone().add(new T.Vector3(0, -c.root.scale.x, 0)).project(camera)
          if (q.z < 1 && Math.abs(q.x) < 1.6 && (dist < 5.5 * c.root.scale.x || tTop.y - tBot.y > 0.45) && hq.y > 0.95) state.framing.push(`FRAME: ${c.name} stands right in front of the camera (only their body shows): move them or the camera`) }
        if (!walkIn && !state.insert && !state.allowEmpty && !vis.some((c) => { const q = c.parts.torso.getWorldPosition(new T.Vector3()).project(camera); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1 }))
          state.framing.push(`FRAME: nobody is in this shot: in story.json, put someone in this shot's who (or make it an insert of a thing)`) }
      { const on = cast.filter((c) => c.root.visible && !c.airborne && !c.touching && !c.riding && !c.standOn)   // crowd push-apart: bodies that overlap step aside
        for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) { const A = on[i].root.position, B = on[j].root.position, need = 2.3 * (on[i].root.scale.x + on[j].root.scale.x) / 2, dx = B.x - A.x, dz = B.z - A.z, dd = Math.hypot(dx, dz)
          if (dd < need && Math.abs(A.y - B.y) < 2) { const push = (need - dd) / 2, ux = dd ? dx / dd : 1, uz = dd ? dz / dd : 0; A.x -= ux * push; A.z -= uz * push; B.x += ux * push; B.z += uz * push } } }
      // a soft background on medium and close shots: focus on the face of the person the shot is about (the shorts' look:
      // the character pops off a gently blurred world); FK_SOFTBG = false turns it off
      if (globalThis.FK_SOFTBG !== false && state.dof == null && !state.insert) { const lead = cast.find((c) => c.root.visible && c.talking) ?? (d.subject?.root.visible ? d.subject : null)
        if (lead) { const dist = camera.position.distanceTo(lead.parts.head.getWorldPosition(new T.Vector3())); if (dist < 17 * lead.root.scale.x) state.dof = dist } }
      globalThis.FK_TONE = { look: state.tone, amount: state.toneAmount ?? 1 }   // the frame's colour mood, for the grade on the graphics card
      for (const [s0, st, du] of state.shakes) { const a = t - s0; if (a >= 0 && a < du) { const k = st * (1 - a / du); camera.position.x += Math.sin(a * 83) * k; camera.position.y += Math.sin(a * 97 + 1) * k * 0.7; camera.position.z += Math.sin(a * 71 + 2) * k * 0.5 } }
      const lookAt0 = new T.Vector3(...(state.look ?? [camera.position.x, camera.position.y, camera.position.z])), lead0 = (d.subject?.root.visible ? d.subject : null) ?? cast.filter((c) => c.root.visible).sort((a, b) => Math.hypot(a.root.position.x - lookAt0.x, a.root.position.z - lookAt0.z) - Math.hypot(b.root.position.x - lookAt0.x, b.root.position.z - lookAt0.z))[0]
      if (env.scene) for (const c of cast) { if (!c.root.visible || c.airborne || c.touching || c.riding || c.sitting || c.lying) continue
        const p = c.root.position, [nx, nz] = clearSpot(env.scene, p.x, p.y, p.z, c.root.scale.x, c.root.rotation.y)
        if (Math.abs(nx - p.x) + Math.abs(nz - p.z) > 0.01) { if (c === lead0 && !d.free) { camera.position.x += nx - p.x; camera.position.z += nz - p.z; camera.updateMatrixWorld(true); if (Array.isArray(globalThis.FK_LOOK)) { globalThis.FK_LOOK[0] += nx - p.x; globalThis.FK_LOOK[2] += nz - p.z } }   // the person the shot is about stepped out of a desk or a chair: the camera follows, so it never films the empty spot
          p.x = nx; p.z = nz; if (globalThis.FK_DIRECTED === true && !/^(npc|walker|someone)/.test(c.name) && !c.root.userData.extra && Math.hypot(nx - p.x, nz - p.z) >= 0) state.framing.push(`DIRECT: ${c.name}'s mark is inside a piece of furniture or a wall (moved out by the engine): pick another mark (node render.mjs world)`); const k = `moved:${c.name}:${index}`; if (!(state.movedLog ??= {})[k] && !/^npc/.test(c.name)) { state.movedLog[k] = 1; console.log(`MOVED: ${c.name} was inside a prop in line ${index + 1}; moved to a clear spot (${nx.toFixed(1)}, ${nz.toFixed(1)})`) } } } log.push({ kind: 'shot', key: `shot:${index}:${d.n}`, at: lineStart + d.t0, cam: [camera.position.x, camera.position.y, camera.position.z] }); { const isExtra = (c) => c.root.userData.extra || /^(npc|walker)\d/.test(c.name), vis = cast.filter((c) => c.root.visible && !c.airborne && !c.standOn)   // extras (passers-by) never block a video: one that walks into anybody is left out of those frames, like cutting an extra from a take
          if (vis.some(isExtra)) for (const x of collisionsOf(vis, -1e9)) { const m = /^(\S+): \S+ in (\S+)$/.exec(x); if (!m) continue; const a = vis.find((c) => c.name === m[1]), b = vis.find((c) => c.name === m[2]); if (!a || !b) continue; const out = isExtra(b) ? b : isExtra(a) ? a : null; if (out) out.root.visible = false } }
      // the turn rule (v3.8): inside a shot nobody turns faster than 12 degrees a frame (360 a second at 30 fps): quick
        // turns stay quick, snaps (a rule flipping someone round in one frame) become a turn. A cut is free.
        { const TM = (state.turnMem ??= {}), shotK = `${index}:${d.n}`, fps = window.FPS || 30, maxT = (12 * 30 / fps) * Math.PI / 180
          for (const c of cast) { if (!c.root.visible) { delete TM[c.name]; continue } const m = TM[c.name], y = c.root.rotation.y
            if (m && m.shot === shotK && !state.cutNow && Math.abs(t - m.t - 1 / fps) < 0.5 / fps && !c.lying && !c.sitting) { let dy = Math.atan2(Math.sin(y - m.y), Math.cos(y - m.y)); if (Math.abs(dy) > maxT) { c.root.rotation.y = m.y + Math.sign(dy) * maxT; c.root.updateMatrixWorld(true); const near = cast.filter((o) => o !== c && o.root.visible && o.root.position.distanceTo(c.root.position) < 7); if (near.length && collisionsOf([c, ...near], -1e9).some((x) => { const m = /^(\S+): \S+ in (\S+)$/.exec(x); return m && m[1] !== m[2] && near.some((o) => o.name === m[2] || o.name === m[1]) && (m[1] === c.name || m[2] === c.name) })) { c.root.rotation.y = y; c.root.updateMatrixWorld(true) } } }   /* a slowed turn that would put an arm into a neighbour keeps the original turn */
            // the move rule: a background person (crowd, walkers, street people) never slides more than 0.5 studs in a frame
          // (the push-apart nudged them in jumps); story cast move as the story says
          if (m && m.p && m.shot === shotK && !state.cutNow && Math.abs(t - m.t - 1 / fps) < 0.5 / fps && (c.root.userData.extra || /^(npc|walker|someone)/.test(c.name))) { const P = c.root.position, dx = P.x - m.p[0], dz = P.z - m.p[2], dl = Math.hypot(dx, dz), lim = 0.5 * 30 / fps
            if (dl > lim) { const k = lim / dl, ox = P.x, oz = P.z; P.x = m.p[0] + dx * k; P.z = m.p[2] + dz * k; c.root.updateMatrixWorld(true); const near = cast.filter((o) => o !== c && o.root.visible && o.root.position.distanceTo(P) < 7); if (near.length && collisionsOf([c, ...near], -1e9).some((x) => { const q = /^(\S+): \S+ in (\S+)$/.exec(x); return q && q[1] !== q[2] && (q[1] === c.name || q[2] === c.name) })) { P.x = ox; P.z = oz; c.root.updateMatrixWorld(true) } } }
          TM[c.name] = { shot: shotK, t, y: c.root.rotation.y, p: [c.root.position.x, c.root.position.y, c.root.position.z] } } }
        state.issues = state.framing.concat(seatIssues(cast)).concat(thingClips(env.scene, cast)).concat(report(cast.filter((c) => c.root.visible && !c.airborne && !c.standOn), floorY)).concat(vehicleClips(env.scene, cast, camera, `${index}:${d.n}`), propClips(env.scene, cast, camera), onTheSpot(cast, t, `${index}:${d.n}`)); window.FK_ISSUES = state.issues /* every issue (bodies, props, vehicles, walking on the spot, framing) blocks the video */ },
  }
  return d
}

/**
 * The captions of this look, plus the big number and the frame-check banner. Call from overlay(env).
 * 1-2 lowercase words low in the frame, key words (story.json "keys") in yellow.
 */
/** The insert cards of d.insert(): a clock, a phone timer, a note, a sign. A small pop in on the first 0.2 s. */
function drawInsert(ctx, W, H, I) {
  const k = Math.min(1, (I.u ?? 1) / 0.2), sc = 0.92 + 0.08 * k
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2)
  if (I.kind === 'clock') { ctx.fillStyle = '#050505'; ctx.fillRect(-W, -H, 3 * W, 3 * H); ctx.font = `700 ${Math.round(W * 0.3)}px "Courier New", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(255,40,30,0.85)'; ctx.shadowBlur = W * 0.04; ctx.fillStyle = I.color ?? '#ff2a1f'; ctx.fillText(I.text, W / 2, H * 0.45) }
  else if (I.kind === 'phone') { ctx.fillStyle = '#e9edf2'; ctx.fillRect(-W, -H, 3 * W, 3 * H); const w = W * 0.78, h = W * 0.2, x = (W - w) / 2, y = H * 0.4
    ctx.fillStyle = 'rgba(30,40,48,0.92)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, h * 0.25); ctx.fill(); ctx.font = `600 ${Math.round(h * 0.55)}px Montserrat`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = I.color ?? '#7ff0c8'; ctx.fillText(I.text, W / 2, y + h / 2) }
  else if (I.kind === 'note' || I.kind === 'sign') {   // a card that pops in over the live picture (the world keeps moving behind it), never a flat blank screen
    const u = I.u ?? 1, e = Math.min(1, u / 0.22), pop = 1 + 1.7 * Math.pow(e - 1, 3) + 0.7 * Math.pow(e - 1, 2), note = I.kind === 'note'
    ctx.restore(); ctx.save(); ctx.fillStyle = `rgba(0,0,0,${0.22 * e})`; ctx.fillRect(0, 0, W, H)
    const w = W * (note ? 0.7 : 0.8), lines = String(I.text).split('\n'), h = Math.min(H * 0.3, w * (0.28 + 0.14 * lines.length)), cy = H * 0.4 + Math.sin(u * 2.2) * H * 0.004
    ctx.translate(W / 2, cy); ctx.rotate((-2.5 + Math.sin(u * 1.7) * 0.6) * Math.PI / 180); ctx.scale(pop, pop)
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = W * 0.04; ctx.shadowOffsetY = W * 0.012; ctx.fillStyle = note ? '#fff6b8' : '#ffffff'; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, W * 0.03); ctx.fill()
    ctx.shadowColor = 'transparent'; ctx.lineWidth = W * 0.012; ctx.strokeStyle = note ? '#e0c96a' : '#22242c'; ctx.stroke()
    const fs = Math.min(w / 8.5, h / (lines.length * 1.25)); ctx.font = `900 ${Math.round(fs)}px Montserrat`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = I.color ?? (note ? '#2a2016' : '#d8322c')
    lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * fs * 1.15))
  }
  ctx.restore()
}
/** (engine) draws d.title / d.tag / d.label / d.end cards */
function drawCards(env) {
  const { ctx, W, H, state, camera } = env, cards = state?.cards ?? []; if (!cards.length) return
  const pop = (u) => 1 + 0.18 * Math.sin(Math.min(1, u / 0.22) * Math.PI) * (u < 0.22 ? 1 : 0), font = (px, w = 900) => `${w} ${Math.round(px)}px "Lilita One", Montserrat, sans-serif`
  const box = (x, y, w, h, fill, stroke) => { ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h * 0.18); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.lineWidth = H * 0.004; ctx.strokeStyle = stroke; ctx.stroke() } }
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  for (const c of cards) {
    const k = pop(Math.max(0, c.u ?? 1))
    if (c.k === 'title') {   // a long title never runs off the screen: it breaks into two lines at the middle space and shrinks to fit 86 % of the width
        let s = W * 0.072 * k; ctx.font = font(s); const words = String(c.text).split(' '); let lines = [c.text]
        if (ctx.measureText(c.text).width > W * 0.86 && words.length > 1) { let best = 1, bw = 1e9; for (let i = 1; i < words.length; i++) { const w = Math.max(ctx.measureText(words.slice(0, i).join(' ')).width, ctx.measureText(words.slice(i).join(' ')).width); if (w < bw) { bw = w; best = i } } lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')] }
        const widest = Math.max(...lines.map((l) => ctx.measureText(l).width)); if (widest * 1.12 > W * 0.8) { s *= (W * 0.8) / (widest * 1.12); ctx.font = font(s) }   /* measured text runs a little narrow next to the drawn, outlined text: keep a margin */
        ctx.lineWidth = s * 0.18; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff'; lines.forEach((l, i) => { const y = H * 0.07 + i * s * 1.08; ctx.strokeText(l, W / 2, y); ctx.fillText(l, W / 2, y) })
      if (c.sub) { ctx.font = font(W * 0.035); box(W / 2, H * 0.115, ctx.measureText(c.sub).width + W * 0.05, W * 0.06, '#d8322c'); ctx.fillStyle = '#fff'; ctx.fillText(c.sub, W / 2, H * 0.116) } }
    else if (c.k === 'label') { const s1 = W * 0.04, s2 = W * 0.1 * k; ctx.font = font(s2); const w = Math.max(ctx.measureText(c.big ?? '').width, W * 0.3) + W * 0.08, y = H * 0.25
      box(W / 2, y, w, s2 + s1 + W * 0.06, 'rgba(18,20,28,0.88)', '#ffcf3a'); ctx.fillStyle = '#ffcf3a'; ctx.font = font(s1); ctx.fillText(c.text ?? '', W / 2, y - s2 * 0.48); ctx.fillStyle = '#fff'; ctx.font = font(s2); ctx.fillText(c.big ?? '', W / 2, y + s1 * 0.35) }
    else if (c.k === 'tag' && camera && c.c?.root?.visible) { const v = new T.Vector3(); c.c.parts.head.getWorldPosition(v); v.y += 1.6 * c.c.root.scale.x; v.project(camera); if (v.z > 1) continue
      const x = (v.x * 0.5 + 0.5) * W, y = Math.max(H * 0.2, (-v.y * 0.5 + 0.5) * H), s = W * 0.045 * k; ctx.font = font(s); const w = ctx.measureText(c.text).width + W * 0.05
      box(x, y, w, s * 1.5, '#d8322c'); ctx.fillStyle = '#fff'; ctx.fillText(c.text, x, y + s * 0.05); if (c.sub) { ctx.font = font(s * 0.62, 700); box(x, y + s * 1.25, ctx.measureText(c.sub).width + W * 0.04, s * 0.95, '#fff'); ctx.fillStyle = '#d8322c'; ctx.fillText(c.sub, x, y + s * 1.27) } }
    else if (c.k === 'end') { const s = W * 0.12 * k; ctx.font = font(s); ctx.lineWidth = s * 0.16; ctx.strokeStyle = '#000'; ctx.strokeText(c.text, W / 2, H * 0.62); ctx.fillStyle = '#ff6a4d'; ctx.fillText(c.text, W / 2, H * 0.62)
      if (c.sub) { ctx.font = font(W * 0.04); ctx.lineWidth = W * 0.008; ctx.strokeText(c.sub, W / 2, H * 0.67); ctx.fillStyle = '#fff'; ctx.fillText(c.sub, W / 2, H * 0.67) } }
  }
  ctx.restore()
}
export function captions(env) {
  globalThis.FK_SCENE_CAPTIONS = true
  drawCards(env)
  if (env.state?.cards?.some((c) => c.k === 'end')) return   // the end card speaks for itself: no caption over it
  const { ctx, W, H, raw, words, story, state } = env
  if (state.insert) drawInsert(ctx, W, H, state.insert)
  const edge = (text, x, y, size, fill, lw) => { ctx.font = `700 ${size}px Montserrat`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = size * 0.16; ctx.shadowOffsetY = size * 0.04; ctx.strokeStyle = '#0a0706'; ctx.lineWidth = lw; ctx.strokeText(text, x, y); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.fillStyle = fill; ctx.fillText(text, x, y) }
  ctx.save()
  if (words.length) {
    const keys = new Set((story.keys ?? []).map((w) => w.toLowerCase())), bare = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '')
    // story.caption (optional): { words: 1-3 per caption, keyColors: ['#ffd21f', ...] (rotates per line), keyCase: 'upper' | 'lower', y: 0.66 }
    const cs = story.caption ?? globalThis.FK_CAPTION ?? (story.look === 'natural' ? { style: 'low', words: 1, keyColors: ['#ffffff'], y: 0.6 } : {}), game = (cs.style ?? 'game') === 'game'
    const titleUp = env.state?.cards?.some((c) => c.k === 'title'), per = cs.words ?? (game ? 1 : 2), cols = cs.keyColors ?? (game ? ['#ffffff'] : ['#ffd21f']), up = game || cs.keyCase === 'upper', cy = cs.y ?? (game ? (titleUp ? 0.2 : 0.15) : 0.66)
    const chunks = []; let cur = []
    for (const w of words) { cur.push(w); if (cur.length >= per || /[.,!?"]$/.test(w.word)) { chunks.push(cur); cur = [] } }
    if (cur.length) chunks.push(cur)
    let c = chunks[0]; for (const ch of chunks) if (raw >= ch[0].start - 0.05) c = ch
    const parts = c.map((w) => { const key = keys.has(bare(w.word)), t = w.word.replace(/[.,!?"“”‘’]/g, '').replace(/^'|'$/g, ''); return { text: game ? t.toUpperCase() : key && up ? t.toUpperCase() : t.toLowerCase(), key } })
    if (game) {   // the game look: one word, ALL CAPS, white, thick black outline, a heavy rounded font, high in the frame, hard cut per word
      const size = Math.round(W * 0.085 * Math.min(1.4, Math.max(0.5, cs.size ?? 1))), text = parts.map((q) => q.text).join(' '); ctx.font = `${size}px "Lilita One", Montserrat`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
      const gy = captionY(env, cy, (size * 0.7) / H, Math.min(0.5, (ctx.measureText(text).width / 2 + size * 0.2) / W))
      ctx.lineWidth = size * 0.2; ctx.strokeStyle = '#000'; ctx.strokeText(text, W / 2, H * gy); ctx.fillStyle = parts.some((q) => q.key) ? cols[((env.index ?? 0) * 3 + chunks.indexOf(c)) % cols.length] : '#fff'; ctx.fillText(text, W / 2, H * gy)
      if (state.big) edge(state.big, W / 2, H * 0.32, 300, '#fff', 30); ctx.restore(); banner(ctx, W, state.issues); return }
    const kc = cols[((env.index ?? 0) * 3 + chunks.indexOf(c)) % cols.length]
    ctx.font = '700 84px Montserrat'; const sp = ctx.measureText(' ').width, ws = parts.map((q) => ctx.measureText(q.text).width), tw = ws.reduce((a, b) => a + b, 0) + sp * (parts.length - 1); let x = W / 2 - tw / 2
    const ly = captionY(env, cy, 60 / H, Math.min(0.5, (tw / 2 + 20) / W))
    parts.forEach((q, i) => { edge(q.text, x + ws[i] / 2, H * ly, 84, q.key ? kc : '#fff', 12); x += ws[i] + sp })
  }
  if (state.big) edge(state.big, W / 2, H * 0.2, 300, '#fff', 30)
  ctx.restore()
  banner(ctx, W, state.issues)
}
