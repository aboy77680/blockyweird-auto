// Camera grammar of the reference look (pack v3 look-reference.md): close and low, wide lens feel, push-ins on ~40 %
// of shots, shake on impacts / runs / power moments, a roll on hits, soft background on close-ups (depth of field).
import { batchScene } from './batch.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'

// The colour grade on the graphics card (the same maths as finish.js grade(), which used to walk 2 million pixels in
// JavaScript every frame): shadow lift, saturation, contrast, the colour moods, a soft vignette.
const LOOKS = ['none', 'night', 'danger', 'memory', 'grey', 'warm', 'cold']
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 0.94 }, lift: { value: 0.88 }, contrast: { value: 1.1 }, wb: { value: null }, amount: { value: 1 }, look: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, lift, contrast, amount; uniform vec3 wb; uniform int look; varying vec2 vUv;
    void main() { vec4 c = texture2D(tDiffuse, vUv); vec3 x = pow(clamp(c.rgb * wb, 0.0, 1.0), vec3(lift));   /* wb: white balance, the OG's clean daylight (measured: warm R-B +0.05, ours was +0.18) */
      float m = (x.r + x.g + x.b) / 3.0; x = ((m + (x - m) * sat) - 0.486) * contrast + 0.486;
      if (look > 0) { float l = dot(x, vec3(0.3, 0.59, 0.11)); vec3 L;
        if (look == 1) L = vec3(x.r * 0.5 + l * 0.08, x.g * 0.5 + l * 0.06, x.b * 0.78 + l * 0.2 + 0.055);
        else if (look == 2) L = vec3(l * 1.25 + 0.102, l * 0.07, l * 0.07);
        else if (look == 3) L = vec3((l - 0.463) * 1.12 + 0.494);
        else if (look == 4) L = vec3(l) + (x - l) * 0.22;
        else if (look == 5) L = vec3(x.r * 1.1 + 0.0235, x.g, x.b * 0.84);
        else L = vec3(x.r * 0.9, x.g * 0.98, x.b * 1.1 + 0.0235);
        x = mix(x, L, amount); }
      float r = length((vUv - 0.5) * 2.0) / 1.414; x *= 1.0 - 0.05 * pow(clamp((r - 0.45) / 0.55, 0.0, 1.0), 1.5);
      gl_FragColor = vec4(clamp(x, 0.0, 1.0), c.a); }`,
}
import { T, D } from './core.js'

/** Vertical field of view (camera.fov) per shot size: close-up, medium, wide. Never 70 on a close-up (bends blocky heads). */
export const LENS = { cu: 35, ms: 48, ws: 62 }

/**
 * The close-up: the camera straight in front of a character's face, a little below the eyes, looking up a touch.
 * fill = share of the frame width the head fills (0.5-0.7 for a close-up, 0.3-0.4 medium close).
 * side moves the camera to the character's left (+) or right (-) in units; turn swings it around the face in degrees.
 * Returns the distance from the camera to the face (use it as the focus distance).
 */
export function faceCam(camera, C, { fill = 0.55, fov = LENS.cu, height = -0.35, side = 0, turn = 0, look = [0, -0.1, 0] } = {}) {
  C.root.updateMatrixWorld(true)
  const head = C.head.getWorldPosition(new T.Vector3()), s = C.root.scale.x, yaw = C.root.rotation.y + D(turn)
  const fwd = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
  const dist = (C.size.HW * s / fill) * (16 / 9) / (2 * Math.tan(D(fov / 2))) + C.size.HD * s / 2
  camera.fov = fov; camera.near = 0.3; camera.far = 600;   /* v3.8: near 0.3 (the lens is never closer than ~2 studs): 3x the depth precision, less z-fighting shimmer */ camera.updateProjectionMatrix()
  camera.position.copy(head).addScaledVector(fwd, dist).addScaledVector(right, side).add(new T.Vector3(0, height * s, 0))
  camera.lookAt(head.x + look[0], head.y + look[1] * s, head.z + look[2])
  return dist
}

const n3 = (t, a, b, c) => (Math.sin(t * a) + 0.6 * Math.sin(t * b + 1.3) + 0.35 * Math.sin(t * c + 2.1)) / 1.95
/** Screen shake: call after the camera is placed and aimed. amt 1 = a run, 2-3 = an impact (let it decay with the shot time). */
export function shake(camera, t, amt = 1) {
  camera.rotateX(D(0.7 * amt * n3(t, 31, 47, 73))); camera.rotateY(D(0.7 * amt * n3(t, 37, 53, 61))); camera.rotateZ(D(0.35 * amt * n3(t, 29, 43, 67)))
}
/** A roll on a hit or a fall: deg of dutch tilt (≤5, never two shots in a row). */
export const roll = (camera, deg) => camera.rotateZ(D(deg))

let CMP = null
/**
 * Render the shot. dof = the focus distance in units (faceCam returns it) for a soft background on close-ups, or null
 * for a sharp frame (wides, inserts, signs). Tone mapping and exposure come from the renderer as usual.
 */
/** Buildings (building.js): every wall, ceiling or roof part marked userData.cut that stands between the camera and the
 * point it looks at is hidden for this frame, like a sitcom set with the fourth wall taken away. */
/** Any still thing of the world (a tree, a pole, a sign, a fence, a wall of a hand-built set) that the lens is inside or
 * right against, or that stands between the lens and the person filmed, is cheated out of that frame, like moving a
 * plant off a film set. Ground, roads, rugs and floors, the sky and horizon, people, vehicles and small carried things
 * stay. Runs for every scene (worlds, hand-built sets, buildings); FK_WORLDCUT = false turns it off. */
/** Things lifted out of the shot fade out over about a fifth of a second and fade back the same way, never a one-frame
 * pop (in a still or after a cut they go at once). The deciding rules set visible = false; this turns that into a fade. */
function fadeLifted(scene, lifted) {
  const F = (scene.userData.fade ??= new Map()), t = scene.userData.frameT ?? 0, lastT = scene.userData.fadeT, cont = lastT != null && t > lastT && t - lastT < 0.1 && !globalThis.FK_STILLS && !globalThis.FK_CUT
  scene.userData.fadeT = t
  const setA = (o, a) => o.traverse((m) => { if (!m.isMesh || !m.material || Array.isArray(m.material)) return
    if (a >= 0.999) { if (m.userData.fadeOrig) { m.material = m.userData.fadeOrig; delete m.userData.fadeOrig; delete m.userData.fadeMat } return }
    if (!m.userData.fadeOrig) { m.userData.fadeOrig = m.material; const c = m.material.clone(); c.transparent = true; c.depthWrite = false; m.userData.fadeMat = c }
    m.material = m.userData.fadeMat; m.material.opacity = (m.userData.fadeOrig.opacity ?? 1) * a })
  for (const o of lifted) { o.visible = true; if (!F.has(o)) F.set(o, 1) }
  for (const [o, a0] of F) { const target = lifted.has(o) ? 0 : 1, a = cont ? (target < a0 ? Math.max(0, a0 - 0.22) : target > a0 ? Math.min(1, a0 + 0.22) : a0) : target   /* already there: stay (a lifted thing at 0 used to step back up to 0.22 and down again: an every-other-frame flicker) */
    if (a <= 0.01) { o.visible = false; setA(o, 1); F.set(o, 0); continue } o.visible = true; setA(o, a); if (a >= 0.999) F.delete(o); else F.set(o, a) }
}
function worldCut(scene, camera) {
  if (globalThis.FK_WORLDCUT === false) return
  worldCut0(scene, camera)
  const lifted = new Set(); for (const x of scene.userData.worldCutList ?? []) if (x.o.userData.worldCut) lifted.add(x.o)
  for (const v of scene.userData.vehList ?? []) if (v.userData.camCut) lifted.add(v)
  // sticky for the whole shot: once lifted, it stays out until the next cut (never in, out, in as the camera drifts past
  // the line); a new shot starts fresh
  const shot = String(globalThis.FK_SHOT ?? ''), cut = !!globalThis.FK_CUT || globalThis.FK_STILLS
  if (scene.userData.liftShot !== shot || cut) { scene.userData.liftShot = shot; scene.userData.liftSticky = new Set() }
  for (const o of lifted) scene.userData.liftSticky.add(o); for (const o of scene.userData.liftSticky) lifted.add(o)
  fadeLifted(scene, lifted)
}
function worldCut0(scene, camera) {
  const list = (scene.userData.worldCutList ??= (() => { const a = []; scene.updateMatrixWorld(true)
    scene.traverse((o) => { if (!o.isMesh || o.userData.skyDome) return; let skip = false, nb = false; for (let q = o; q; q = q.parent) { const u = q.userData; if (u.surround) nb = true; if ((u.building && !nb) || u.person || u.carried || u.vehicle || u.prop) { skip = true; break } } if (skip) return
      const b = new T.Box3().setFromObject(o); if (b.isEmpty()) return; const sz = b.getSize(new T.Vector3()), big = Math.max(sz.x, sz.z)
      if (big > 280 || sz.y > 200) return            /* sky dome, merged horizon rows, the whole ground */
      if (sz.y < 1.2 && big > 6) return              /* floors, roads, pavements, rugs */
      a.push({ o, b, small: Math.max(sz.x, sz.y, sz.z) < 1.6 }) }); return a })())   /* small things only matter right at the lens */
  for (const x of list) if (x.o.userData.worldCut) { x.o.visible = true; x.o.userData.worldCut = false }
  const P = camera.position, look = globalThis.FK_LOOK, L = look ? new T.Vector3(...look) : P.clone().add(camera.getWorldDirection(new T.Vector3()).multiplyScalar(12)), len = L.distanceTo(P)
  const people = (scene.userData.peopleRoots ??= (() => { const a = []; scene.traverse((o) => { if (o.userData.person) a.push(o) }); return a })())
  const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true }, spots = people.filter(shown).map((o) => o.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 2, 0)))
  // 1. the horizon (rows of trees, hills, far houses) never stands where people act: a piece of it with someone inside or within 14 studs comes out
  for (const x of list) if (x.o.visible) { let bd = false; for (let q = x.o; q; q = q.parent) if (q.userData.backdrop) { bd = true; break } if (bd && spots.some((p) => x.b.distanceToPoint(p) < 14)) { x.o.visible = false; x.o.userData.worldCut = true } }
  // 2. whatever really stands between the lens and the person filmed (tested on its real surfaces, from just behind the
  // lens so a lens inside a trunk counts) comes out; what the person stands at or right behind them stays
  // parked vehicles at the lens or between the lens and the person filmed come out (moving traffic never: it just drives
  // past the lens like in a real film; hiding it as it crosses the line made it blink)
  { const vs = (scene.userData.vehList ??= (() => { const a = []; scene.traverse((o) => { if (o.userData.vehicle) a.push(o) }); return a.filter((v) => { for (let q = v.parent; q; q = q.parent) if (a.includes(q)) return false; return true }) })())
    for (const v of vs) if (v.userData.camCut) { v.visible = true; v.userData.camCut = false }
    const dir0 = L.clone().sub(P).normalize(), ray0 = new T.Ray(P.clone().addScaledVector(dir0, -3), dir0), hv = new T.Vector3()
    for (const v of vs) { if (!v.userData.parked || !v.visible || people.some((p) => { for (let q = p; q; q = q.parent) if (q === v) return true; return false })) continue; const b = new T.Box3().setFromObject(v); if (b.containsPoint(L) || b.distanceToPoint(L) < 1.5) continue
      const h = ray0.intersectBox(b, hv); if (b.distanceToPoint(P) < 2.4 || (h && h.distanceTo(P) < len - 1.5 && hv.clone().sub(P).dot(dir0) > -3)) { v.visible = false; v.userData.camCut = true } } }
  // anything at all right against the lens (a flower basket, a sign, a post) comes out
  for (const x of list) if (x.o.visible && x.b.distanceToPoint(P) < 2.4 && x.b.distanceToPoint(L) > 1.5) { x.o.visible = false; x.o.userData.worldCut = true }
  const near = list.filter((x) => !x.small && x.o.visible && x.b.distanceToPoint(P) < len + 2); if (!near.length) return
  const rc = new T.Raycaster(), dir = L.clone().sub(P).normalize(), up = new T.Vector3(0, 1, 0), side = new T.Vector3().crossVectors(dir, up).normalize(), objs = near.map((x) => x.o)
  for (const [ox, oy] of [[0, 0], [-1.2, 0], [1.2, 0], [0, 1.6], [0, -1.6]]) { const tgt = L.clone().addScaledVector(side, ox).addScaledVector(up, oy), d = tgt.clone().sub(P), dl = d.length(); d.normalize()
    rc.set(P.clone().addScaledVector(d, -4), d); rc.far = dl + 4 - 1.6
    for (const h of rc.intersectObjects(objs, false)) { if (h.object.userData.worldCut) continue; const x = near.find((n) => n.o === h.object); if (x && x.b.distanceToPoint(L) < 1.2) continue; h.object.visible = false; h.object.userData.worldCut = true } }
}
function cutaway(scene, camera) {
  scene.userData.frameNo = (scene.userData.frameNo ?? 0) + 1
  const list = (scene.userData.cutList ??= (() => { const a = [], hb = new Map(); scene.updateMatrixWorld(true); scene.traverse((o) => { if (!o.isMesh || !o.userData.cut) return; let p = o; while (p && !p.userData.building) p = p.parent; if (p && !hb.has(p)) hb.set(p, (() => { const bx = new T.Box3(), B = p.userData.building; if (B?.rooms?.length) { for (const rm of B.rooms) for (const [x, z] of [[rm.x0, rm.z0], [rm.x1, rm.z1], [rm.x0, rm.z1], [rm.x1, rm.z0]]) for (const y of [rm.y, rm.y + 12]) bx.expandByPoint(new T.Vector3(x, y, z).applyMatrix4(p.matrixWorld)); return bx.expandByScalar(0.6) } for (const ch of p.children) if (!ch.userData.surround && !ch.userData.backdrop) bx.expandByObject(ch); return bx })())   /* 'inside' = within its rooms' walls (porches, wings, steps and signs are outside) */   /* the building itself, not its street and neighbours */; a.push({ o, b: new T.Box3().setFromObject(o).expandByScalar(0.05), home: p ? hb.get(p) : null }) }); return a })())
  if (!list.length) return
  // anything of a building right at the lens (a wall edge, a cabinet, a door frame) is cheated out of the shot, like on a TV set
  const near = (scene.userData.nearList ??= (() => { const a = []; scene.traverse((o) => { if (!o.isMesh) return; let p = o; while (p && !p.userData.building) p = p.parent; if (p) a.push({ o, b: new T.Box3().setFromObject(o) }) }); return a })())
  const look = globalThis.FK_LOOK, P = camera.position, L = look ? new T.Vector3(...look) : P.clone().add(camera.getWorldDirection(new T.Vector3()).multiplyScalar(12)), dir = L.clone().sub(P), len = dir.length(), ray = new T.Ray(P.clone(), dir.normalize()), hit = new T.Vector3()
  // filming a room from outside it (beyond its fourth wall): every wall, ceiling or facade piece standing between the camera and that room comes off
  const rooms = scene.userData.roomBoxes ?? [], film = rooms.find((rb) => rb.containsPoint(L)), dRoom = film ? film.distanceToPoint(P) : 0
  // furniture right at the lens, or standing in the line between the lens and the person filmed, is cheated out of the shot
  const seg = L.clone().sub(P), segLen = seg.length(), segDir = seg.clone().normalize(), sray = new T.Ray(P.clone(), segDir), hp = new T.Vector3()
  // decided once, on the shot's first frame, and kept for the whole shot (like moving a prop before the take): deciding
  // every frame made a desk vanish mid-shot as the camera crept in
  { const shotK = String(globalThis.FK_SHOT ?? ''), FC = (scene.userData.furnCut ??= { shot: null, set: new Set() })
    if (FC.shot !== shotK || globalThis.FK_CUT || globalThis.FK_STILLS) { FC.shot = shotK; FC.set = new Set()
      for (const { o, b } of near) if (!o.userData.cut) { let keep = false; for (let q = o; q; q = q.parent) if (q.userData.inUse === scene.userData.frameNo) keep = true   /* a table someone eats at, the bed they lie in: never cheated out */
        if (keep || b.distanceToPoint(L) < 3.5) continue
        let show = b.distanceToPoint(P) > 2.4; if (show && !b.containsPoint(L)) { const h = sray.intersectBox(b.clone().expandByScalar(1.2), hp); if (h && h.distanceTo(P) < segLen - 2.2) show = false } if (!show) FC.set.add(o) } }
    for (const { o } of near) if (!o.userData.cut) o.visible = !FC.set.has(o) }
  // the camera inside the room it films (the smart camera keeps it there): nothing of the building is cut away at all,
  // every wall, the ceiling and the roof stay (cutting them as if filming from outside left blank holes and no roof)
  if ((film && film.containsPoint(P)) || rooms.some((rb) => rb.containsPoint(P))) { for (const { o } of list) { o.visible = true; o.userData.filmCut = false } return }   // v3.8: the lens inside ANY room keeps every wall whole (filming someone in a doorway cut the wall above the door into a hole)
  // outside shots keep the building whole: it only opens (fourth wall off) when the lens is inside it or someone visible
  // stands inside it; a person filmed on the street, or a wide shot of the house, shows walls, roof and windows
  { const homes = [...new Set(list.map((x) => x.home).filter(Boolean))], people = (scene.userData.peopleRoots ??= (() => { const a = []; scene.traverse((o) => { if (o.userData.person) a.push(o) }); return a })())
    const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true }, wp = new T.Vector3()
    const open = homes.filter((h) => h.containsPoint(P) || people.some((o) => shown(o) && h.containsPoint(o.getWorldPosition(wp).setY(o.getWorldPosition(wp).y + 2))))
    if (!open.length) { for (const { o } of list) { o.visible = true; o.userData.filmCut = false } return }
    for (const x of list) x.skip = x.home && !open.includes(x.home) }
  // the film-set rule: any wall piece, lintel, door or ceiling that sits wholly in front of the person filmed (nearer the lens than
  // they are) and anywhere in the frame comes out; walls level with them or behind them stay, so the room still reads
  const fwd = camera.getWorldDirection(new T.Vector3()), subjDepth = L.clone().sub(P).dot(fwd), fr = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), corner = new T.Vector3()
  const maxDepth = (b) => { let m = -1e9; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { corner.set(x, y, z); m = Math.max(m, corner.sub(P).dot(fwd)) } return m }
  const lineHit = (b) => { const h = ray.intersectBox(b.clone().expandByScalar(1.2), hit); return !!h && h.distanceTo(P) < len - 0.5 }
  for (const { o, b, home, skip } of list) if (skip) { o.visible = true; o.userData.filmCut = false } else if (home?.containsPoint(L) && ((maxDepth(b) < subjDepth - 0.6 && fr.intersectsBox(b)) || (o.userData.door && lineHit(b)))) { o.visible = false; o.userData.filmCut = true } else o.userData.filmCut = false
  for (const { o, b, home, skip } of list) { if (o.userData.filmCut || skip) continue; if (film && dRoom > 0.2 && home?.containsPoint(L)) { o.visible = !(b.distanceToPoint(P) < dRoom - 0.2 || b.intersectsBox(film) && b.distanceToPoint(P) < dRoom + 0.6 && !b.containsPoint(L)); if (!o.visible) continue } if (home && !home.containsPoint(P) && !(home.containsPoint(L) && home.distanceToPoint(P) < 32)) { o.visible = true; continue }   // filming something inside from close by: the wall in between comes off (a sitcom set); a real outside shot (far, or aimed outside) shows the whole building
    if (rooms.some((rb) => rb.containsPoint(P)) && b.min.y > P.y + 0.3 && !b.containsPoint(P)) { o.visible = true; continue }   // filming inside a room: the ceiling and roof above the lens always stay (lifting them showed the sky)
    let hide = b.containsPoint(P) || b.distanceToPoint(P) < 2.4 || (home?.containsPoint(L) && !b.containsPoint(L) && b.getCenter(new T.Vector3()).distanceTo(P) < 0.8 * P.distanceTo(L) && b.getCenter(new T.Vector3()).sub(P).dot(dir) > 0) /* any wall piece nearer the lens than the person filmed comes off (door frames, wall ends) */; if (!hide) { const h = ray.intersectBox(b, hit); hide = !!h && h.distanceTo(P) < len - 1.2 } o.visible = !hide }
}
/** Light probes, procedural (the idea of 0beqz/enhance-shader-lighting without baked maps): once per scene, a small
 * 360-degree capture from the middle of every room of every building (people hidden) becomes that room's bounce light
 * and reflections, so a lilac room tints its furniture lilac and the floor and glossy things reflect the room. Vehicles
 * reflect the sky. Characters are left matte. globalThis.FK_PROBES = false turns it off; FK_PROBE = { room, car } sets
 * the strengths (0.6 and 0.9). */
function bakeProbes(renderer, scene, camera) {
  if (globalThis.FK_PROBES === false) return
  const S = { room: 0.32 * (ST().bounce ?? 1), car: 0, glass: 0.45, ...(globalThis.FK_PROBE ?? {}) }
  const own = (m) => { if (!m.userData?.probeOwn) { m = m.clone(); m.userData = { ...m.userData, probeOwn: true } } return m }
  // once per scene: find the rooms (with their world boxes) and sort each building's own meshes into them (its street and
  // neighbours left out); the sky colour and fill light indoors; vehicle glass
  const P = (scene.userData.probe ??= (() => { const rooms = [], cars = []; scene.updateMatrixWorld(true)
    scene.traverse((o) => { const B = o.userData.building; if (B) for (const rm of B.rooms) { const box = new T.Box3(); for (const [x, z] of [[rm.x0, rm.z0], [rm.x1, rm.z0], [rm.x0, rm.z1], [rm.x1, rm.z1]]) for (const y of [rm.y - 0.5, rm.y + 12]) box.expandByPoint(B.root.localToWorld(new T.Vector3(x, y, z))); rooms.push({ rm, B, box: box.expandByScalar(0.4), meshes: [] }) } if (o.userData.vehicle && o.parent && !o.parent.userData.vehicle) cars.push(o) })
    const byB = new Map(); for (const r of rooms) { if (!byB.has(r.B)) byB.set(r.B, []); byB.get(r.B).push(r) }
    for (const [B, rs] of byB) { const walk = (o) => { if (o.userData.surround || o.userData.backdrop) return; if (o.isMesh && o.material && !Array.isArray(o.material)) { const c = new T.Box3().setFromObject(o).getCenter(new T.Vector3()); for (const r of rs) if (r.box.containsPoint(c)) r.meshes.push(o) } for (const ch of o.children) walk(ch) }; walk(B.root) }
    if (rooms.length && !scene.background) { let dome = false; scene.traverse((o) => { if (o.userData.skyDome) dome = true }); if (!dome) scene.background = new T.Color('#bfe3ff') }   // no sky anywhere: a clear day-sky colour behind the windows
    if (rooms.length) { let hemi = false; scene.traverse((o) => { if (o.isHemisphereLight) hemi = true }); if (!hemi) scene.add(new T.HemisphereLight('#ffffff', '#d8d2c8', 1.1)) }   // indoors with no sky light: a soft white fill so nobody stands in the dark
    return { rooms, cars, carsDone: false } })())
  if (!P.rooms.length && !P.cars.length) return
  // each frame: only the room(s) the camera films or stands in, baked the first time they are seen (never every room up front)
  const L = globalThis.FK_LOOK ? new T.Vector3(...globalThis.FK_LOOK) : camera.position.clone().add(camera.getWorldDirection(new T.Vector3()).multiplyScalar(10))
  const todo = P.rooms.filter((r) => !r.baked && (r.box.containsPoint(L) || r.box.containsPoint(camera.position)))
  if (!todo.length && (P.carsDone || !P.cars.length || !scene.environment)) return
  const pm = new T.PMREMGenerator(renderer)
  const people = [], walls = []; scene.traverse((o) => { if (o.userData.castRoot && o.visible) { o.visible = false; people.push(o) } if (o.userData.cut && !o.visible) { o.visible = true; walls.push(o) } })   // walls the cutaway hid still light the room
  if (todo.length) { const rt = new T.WebGLCubeRenderTarget(64, { type: T.HalfFloatType }), cam = new T.CubeCamera(0.3, 400, rt), keepTM = renderer.toneMapping
    for (const r of todo) { r.baked = true; cam.position.set(r.rm.center[0], r.rm.center[1] + 5, r.rm.center[2]); cam.update(renderer, scene); const env = pm.fromCubemap(rt.texture).texture
      for (const o of r.meshes) { const m = own(o.material); if (!m.isMeshStandardMaterial) continue; m.envMap = env; m.envMapIntensity = S.room * (m.roughness < 0.4 ? 1.4 : 1); o.material = m } }
    rt.dispose(); renderer.toneMapping = keepTM }
  if (!P.carsDone && P.cars.length && scene.environment) { P.carsDone = true; for (const v of P.cars) v.traverse((o) => { if (!o.isMesh) return; const one = (m) => { if (!m?.isMeshStandardMaterial || !(m.transparent || m.userData?.pane)) return m; const k = own(m);   /* glass only: paint stays as it is (a reflection through its clear coat bleaches it) */ k.envMap = scene.environment; k.envMapIntensity = S.glass /* glass and window panes reflect; paint only a touch (a white studio would bleach it) */; return k }; o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material) }) }
  for (const o of people) o.visible = true
  for (const o of walls) o.visible = false
  pm.dispose()
}
/** No flicker (z-fighting): once per scene, every thin surface layer (a floor finish, rug, pane, door panel, baseboard,
 * poster, sign, decal: a piece under 0.25 studs thick) gets its own material drawn a hair in front of whatever thicker piece
 * it sits flush on, thinner layers in front of thicker ones. Two coplanar surfaces of different colours never fight. */
/** No flicker anywhere: wherever two surfaces share a plane (a sill on a window reveal, trim flush with a wall, a mat on a
 * floor, a sign on a facade), the smaller, more detailed one always draws on top. Every static mesh gets a depth offset by
 * its size (thin layers and small parts in front of big walls and floors), all materials of a box included. */
export const flickerRank = (sz) => { const thin = Math.min(sz.x, sz.y, sz.z), big = Math.max(sz.x, sz.y, sz.z); if (big >= 2000) return 0
  const t = thin < 0.03 ? 7 : thin < 0.06 ? 6 : thin < 0.12 ? 5 : thin < 0.2 ? 4 : thin < 0.35 ? 3 : thin < 0.6 ? 2 : thin < 1.2 ? 1 : 0, b = big < 1.5 ? 5 : big < 3 ? 4 : big < 6 ? 3 : big < 12.5 ? 2 : big < 30 ? 1 : 0
  return 1 + t * 6 + b }   // thin first, then small: a 0.1 floor layer beats a 0.3 wall, a 6-stud frame beats a 12-stud wall
export function rankOf(o, sz = new T.Vector3()) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const e = o.matrixWorld.elements; o.geometry.boundingBox.getSize(sz)
  sz.set(sz.x * Math.hypot(e[0], e[1], e[2]), sz.y * Math.hypot(e[4], e[5], e[6]), sz.z * Math.hypot(e[8], e[9], e[10])); return flickerRank(sz) }
export const offsetMat = (m, rank) => { if (!rank || !m || (m.transparent && m.depthWrite === false)) return m; const c = m.clone(); c.polygonOffset = true; c.polygonOffsetFactor = -1; c.polygonOffsetUnits = -rank; return c }
/** FK_FLICKER_REPORT: list every pair of box faces that share a plane, face the same way, overlap, and still draw at the
 * same priority (those are the ones that can flicker). Boxes square to the axes only; prints the count and examples. */
export function flickerReport(scene) {
  const B = new Map(), v = new T.Vector3(), sz = new T.Vector3(), q = new T.Quaternion()
  scene.updateMatrixWorld(true)
  scene.traverse((o) => { if (!o.isMesh || !o.visible || o.geometry?.type !== 'BoxGeometry') return; for (let p = o; p; p = p.parent) if (p.userData.castRoot || p.userData.vehicle || !p.visible) return
    o.getWorldQuaternion(q); const e = new T.Euler().setFromQuaternion(q); if ([e.x, e.y, e.z].some((a) => Math.abs(Math.round(a / (Math.PI / 2)) * (Math.PI / 2) - a) > 0.01)) return
    const bb = new T.Box3().setFromObject(o), mats = [].concat(o.material), rank = mats[0]?.polygonOffset ? -mats[0].polygonOffsetUnits : 0, look = (mats[0]?.color?.getHexString() ?? '') + (mats[0]?.map?.source?.uuid ?? '')
    for (const ax of [0, 1, 2]) for (const sg of [-1, 1]) { const c = sg > 0 ? bb.max.getComponent(ax) : bb.min.getComponent(ax), u = (ax + 1) % 3, w = (ax + 2) % 3
      const key = `${ax}${sg}${Math.round(c * 50)}`; if (!B.has(key)) B.set(key, []); B.get(key).push({ o, rank, look, r: [bb.min.getComponent(u), bb.max.getComponent(u), bb.min.getComponent(w), bb.max.getComponent(w)] }) } })
  let n = 0; const ex = []
  for (const list of B.values()) { if (list.length < 2 || list.length > 400) continue
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (a.o === b.o || a.rank !== b.rank || a.look === b.look) continue   /* the same surface over itself cannot show */
      const ou = Math.min(a.r[1], b.r[1]) - Math.max(a.r[0], b.r[0]), ow = Math.min(a.r[3], b.r[3]) - Math.max(a.r[2], b.r[2]); if (ou > 0.05 && ow > 0.05) { n++; if (ex.length < 12) ex.push(`${a.look.slice(0, 6)}~${b.look.slice(0, 6)} rank ${a.rank} sizes ${new T.Box3().setFromObject(a.o).getSize(sz).toArray().map((x) => x.toFixed(1))}/${new T.Box3().setFromObject(b.o).getSize(new T.Vector3()).toArray().map((x) => x.toFixed(1))} at ${a.o.getWorldPosition(v).toArray().map((x) => x.toFixed(1))}`) } } }
  console.error('FLICKER pairs', n, JSON.stringify(ex)); return n
}
function antiFlicker(scene) {
  // v3.8: every mesh is handled the first time it is drawn, not only what existed on the scene's first frame (things that
  // appear in a later line, custom models built on first use, held props: they flickered because they were never offset)
  const own = (scene.userData.afOwn ??= new Map()), sz = new T.Vector3(); let fresh = false
  scene.traverse((o) => { if (o.isMesh && !o.userData.af) fresh = true }); if (!fresh) return; scene.updateMatrixWorld(true)
  scene.traverse((o) => { if (!o.isMesh || o.userData.af) return; o.userData.af = true; if (!o.material || o.userData.skyDome || o.userData.batched) return; for (let q = o; q; q = q.parent) if (q.userData.person || q.userData.castRoot || q.userData.vehicle) return
    let rank = rankOf(o, sz); if (!rank) return
    { const p = o.getWorldPosition(new T.Vector3()); rank = rank * 8 + (Math.abs(Math.round(p.x * 7.31 + p.y * 3.17 + p.z * 5.93 + sz.x * 1.7 + sz.z * 2.3)) % 8) }   // a tie-break by place: two pieces the same size overlapping at a corner never draw at the same depth
    const one = (m) => { if (!m || m.polygonOffset) return m; const key = m.uuid + ':' + rank; if (!own.has(key)) own.set(key, offsetMat(m, rank)); return own.get(key) }
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material) })
}
/** The sky is infinitely far: every sky dome (and the sun glow on it) is centred on the lens each frame, so a dome can never cut
 * through a room or a street that sits near the edge of its world (a classroom showed the dome's blue in front of its wall). */
function followSky(scene, camera) {
  if (!scene.userData.skies) { const a = []; scene.traverse((o) => { if (o.userData.sky) a.push(o) }); scene.userData.skies = a }
  const p = camera.getWorldPosition(new T.Vector3())
  for (const d of scene.userData.skies) { if (!d.parent) continue; const l = d.parent.worldToLocal(p.clone()); d.position.x = l.x; d.position.z = l.z; d.updateMatrixWorld(true) }
}
/** The story's own look (story.json "look", clamped by the director into globalThis.FK_STYLE): multipliers on the engine's
 * defaults, 1 = the engine's own taste. */
const ST = () => globalThis.FK_STYLE ?? {}
export function renderShot(renderer, scene, camera, { dof = null, blur = 0.01, aperture = 0.0014 } = {}) {
  antiFlicker(scene); if (globalThis.FK_FLICKER_REPORT && !scene.userData.flickerReported) { scene.userData.flickerReported = true; flickerReport(scene) } batchScene(scene)   // draw order for shared planes first, then the background merged into a few meshes (batch.js keeps the order)
  antiFlicker(scene)
  followSky(scene, camera)
  { const F = (scene.userData.fences ??= (() => { const a = []; scene.traverse((o) => { if (o.userData.fence) a.push([o, o.getWorldPosition(new T.Vector3())]) }); return a })()), cp = camera.position; for (const [o, p] of F) o.visible = Math.hypot(p.x - cp.x, p.z - cp.z) > 13 }   // fence posts close to the lens would stand as white bars across the picture
  worldCut(scene, camera); cutaway(scene, camera)
  if (!scene.userData.sheen) { scene.userData.sheen = true; const pm = new T.PMREMGenerator(renderer), sky = globalThis.FK_SKY; let photo = false; scene.traverse((o) => { if (o.userData.photoSky) photo = true }); scene.environment = photo && sky ? pm.fromEquirectangular(sky).texture : pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = photo ? 0.3 : 0; scene.userData.photoLit = photo;   /* enough sky light to fill the shadows; more washed white walls out */ if (photo && sky && globalThis.FK_PHOTO_BACKGROUND) {   /* the photo sky lights the scene; the clean cyan gradient sky is what you see (the game look) */ scene.background = sky; scene.backgroundIntensity = 0.85; scene.userData.domes = []; scene.traverse((o) => { if (o.userData.skyDome) { o.visible = false; scene.userData.domes.push(o) } }) } pm.dispose() } /* by day the photo sky's light fills the shadows (matte surfaces: soft fill, no mirror reflections) */ // soft reflections: plastic looks moulded, not painted
  bakeProbes(renderer, scene, camera)   /* the room on screen gets its light capture the first time it is filmed */
  // Every frame goes through the look chain (the game's lighting, learned from Roblox-Studio-Lite and the reference shorts):
  // ambient occlusion in creases and under feet, depth of field when the shot asks for it, a gentle bloom on whites and
  // lamps, then AgX tone mapping so highlights roll off softly instead of clipping. globalThis.FK_LOOK = false: plain render.
  // a story with several places (the town street, a park, the beach, the park at night) builds each far apart; only the
  // one being filmed is drawn, so its own sun, sky and fog are the only ones lighting the shot (two suns at once lit
  // everything twice), and a night place gets no daylight from the photo sky
  { const envs = (scene.userData.envs ??= (() => { const a = []; scene.traverse((o) => { if (o.userData.env && !a.some((p) => { for (let q = o.parent; q; q = q.parent) if (q === p) return true; return false })) a.push(o) }); return a })())
    if (envs.length > 1) { const L = Array.isArray(globalThis.FK_LOOK) ? globalThis.FK_LOOK : camera.position.toArray(), pick = envs.reduce((b, e) => (Math.abs(e.userData.env.at[0] - L[0]) < Math.abs(b.userData.env.at[0] - L[0]) ? e : b))
      for (const e of envs) e.visible = e === pick
      if (pick.userData.env.fog) scene.fog = pick.userData.env.fog
      if (scene.userData.photoLit) scene.environmentIntensity = pick.userData.env.night ? 0 : 0.3 } }
  // room lamps light only the room being filmed: a street of big buildings has a hundred of them (two per room), and
  // every pixel was shaded against all of them every frame (2.5 s a frame on an M1, and shaders too big to compile)
  { const lamps = (scene.userData.lamps ??= (() => { const a = []; scene.traverse((o) => { if (o.isLight && o.userData.roomLamp) a.push(o) }); return a })()), rbs = scene.userData.roomBoxes ?? []
    if (lamps.length && rbs.length) { const L = Array.isArray(globalThis.FK_LOOK) ? new T.Vector3(...globalThis.FK_LOOK) : camera.position.clone(), film = rbs.filter((b) => b.containsPoint(L) || b.containsPoint(camera.position)), wp = new T.Vector3()
      for (const l of lamps) l.visible = film.some((b) => b.containsPoint(l.getWorldPosition(wp))) } }
  for (const o of scene.userData.domes ?? []) o.visible = false   // the photo sky stays the background every frame (the cutaway and lens rules re-show things they hid; the plain dome must never come back)
  { const sty = ST(), lens = sty.lens ?? 1, sh = sty.shake ?? 0, pu = sty.push ?? 1, lo = sty.low ?? 0   // the taste's camera: lens, handheld shake, a slow push-in over each shot
    if (lens !== 1 || sh || pu || lo) { const u = globalThis.FK_SHOTU ?? 0, t = globalThis.FK_T ?? 0; camera.userData.fov0 = camera.fov; camera.userData.q0 = camera.quaternion.clone(); camera.userData.p0 = camera.position.clone(); if (lo && Array.isArray(globalThis.FK_LOOK)) { const L = globalThis.FK_LOOK, y0 = camera.position.y, ny = Math.max(L[1] - 0.6, y0 - lo * Math.max(0, y0 - (L[1] - 0.4))); camera.position.y = ny; camera.lookAt(L[0], L[1] - lo * 0.4, L[2]); camera.updateMatrixWorld(true); const hid = (camera.userData.lowHid = []), cp = camera.position, v = new T.Vector3(); scene.traverse((o) => { if (!o.userData.castRoot || !o.visible || !o.userData.extra) return; o.getWorldPosition(v); if (Math.hypot(v.x - cp.x, v.z - cp.z) < 2.4) { o.visible = false; hid.push(o) } }) }   /* the taste's low camera: down toward eye level of whoever is filmed, same subject; a background extra right at the lowered lens steps out of the picture */ { const x = Math.min(1, u / 1.3), e = 1 - (1 - x) * (1 - x); camera.fov = camera.fov / lens * (1 - pu * 0.06 * e) }   /* the camera never rests: every shot eases in by about 6 % over its first second (the most-viewed shorts push in on almost every shot); taste camera.push 0 = still */ if (sh) { camera.rotateX(sh * 0.006 * Math.sin(t * 1.7) + sh * 0.003 * Math.sin(t * 4.3)); camera.rotateY(sh * 0.006 * Math.sin(t * 1.3 + 1) + sh * 0.003 * Math.sin(t * 3.7)) } camera.updateProjectionMatrix() } }
  if (globalThis.FK_LOOK === false) { if (dof == null) { renderer.render(scene, camera); return } }
  renderer.toneMapping = globalThis.FK_NATURAL ? T.ACESFilmicToneMapping : T.NeutralToneMapping; renderer.toneMappingExposure = globalThis.FK_EXPOSURE ?? (scene.userData.photoLit ? 0.92 : 1.0)   /* game look: Neutral keeps colours true (ACES turned whites cream and the whole picture warm, the 'old film' look) */
  const size = renderer.getDrawingBufferSize(new T.Vector2())
  if (!CMP || CMP.renderer !== renderer) {
    const c = new EffectComposer(renderer, new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, samples: globalThis.FK_MSAA ?? 4 })), rp = new RenderPass(scene, camera), ao = new GTAOPass(scene, camera, size.x, size.y), bp = new BokehPass(scene, camera, { focus: dof ?? 10, aperture, maxblur: blur }), bloom = new UnrealBloomPass(new T.Vector2(size.x, size.y), 0.06, 0.3, 0.98)   /* only the very brightest glow: white cars and windows stay readable */
    // effect sprites, glass and other see-through things must not count as solid in the shading pass (they'd turn into dark slabs)
    { const ov = ao._overrideVisibility.bind(ao); ao._overrideVisibility = function () { ov(); const cache = this._visibilityCache
        this.scene.traverse((o) => { if (!o.visible || !(o.isSprite || (o.isMesh && [].concat(o.material).every((m) => m && m.transparent)))) return; o.visible = false; cache.push(o) }) } }
    ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: 12 }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 12 }); ao.blendIntensity = 0.5
    const gr = new ShaderPass(GradeShader); c.addPass(rp); c.addPass(ao); c.addPass(bp); c.addPass(bloom); c.addPass(new OutputPass()); c.addPass(gr); CMP = { c, rp, ao, bp, bloom, gr, renderer, w: 0, h: 0 }
  }
  if (CMP.w !== size.x || CMP.h !== size.y) { CMP.c.setPixelRatio(1); CMP.c.setSize(size.x, size.y); CMP.w = size.x; CMP.h = size.y }
  CMP.rp.scene = CMP.ao.scene = CMP.bp.scene = scene; CMP.rp.camera = CMP.ao.camera = CMP.bp.camera = camera
  CMP.ao.enabled = globalThis.FK_LOOK !== false && globalThis.FK_AO !== false; CMP.bloom.enabled = globalThis.FK_LOOK !== false && globalThis.FK_BLOOM !== false; { const L = Array.isArray(globalThis.FK_LOOK) ? new T.Vector3(...globalThis.FK_LOOK) : null, indoor = !!L && (scene.userData.roomBoxes ?? []).some((b) => b.containsPoint(L)); CMP.bloom.threshold = indoor ? 2.2 : 0.98; CMP.bloomBase ??= CMP.bloom.strength; CMP.bloom.strength = CMP.bloomBase * (ST().bloom ?? 1); CMP.ao.blendIntensity = 0.5 * (ST().ambient ?? 1) }   /* indoors the lamps light white walls past the outdoor glow line: the glow then spread over the whole picture like a milky haze, so rooms only glow on real lamps */ CMP.bp.enabled = dof != null
  if (dof != null) { const u = CMP.bp.uniforms; u.focus.value = dof; u.aperture.value = aperture; u.maxblur.value = blur * (ST().blur ?? 1); u.nearClip.value = camera.near; u.farClip.value = camera.far; u.aspect.value = size.x / size.y }
  { const tone = globalThis.FK_TONE ?? {}, G = globalThis.FK_GRADE ?? {}, u = CMP.gr.uniforms, look = LOOKS.includes(tone.look) ? tone.look : 'none'   // the mood the scene set this frame (direct() publishes it)
    const NAT = globalThis.FK_NATURAL, sty = ST(), wm = sty.warmth ?? 0; u.sat.value = (G.sat ?? (NAT ? 1.04 : 0.94)) * (sty.saturation ?? 1); u.lift.value = G.lift ?? (NAT ? 0.98 : 0.95); u.contrast.value = (G.contrast ?? (NAT ? 1.08 : 1.1)) * (sty.contrast ?? 1); { const wb = G.wb ?? (NAT ? [1, 1, 1] : [0.97, 1.0, 1.04]); u.wb.value = new T.Vector3(wb[0] * (1 + 0.07 * wm), wb[1] * (1 + 0.015 * wm), wb[2] * (1 - 0.08 * wm)) }; u.look.value = LOOKS.indexOf(look); u.amount.value = tone.amount ?? 1
    globalThis.FK_GPU_GRADE = { look } }   // tells grade() in the overlay that this frame is already graded
  // auto exposure, like a real camera: each shot is metered once (the first frame drawn of it) and its exposure set so the
  // picture sits at a normal brightness and white walls, pavements and shirts never blow out (the town and white rooms
  // measured 180-226 of 255 on average with up to 60 % of the frame pure white). Only ever darker than the scene's own
  // exposure, never brighter, so dark moods (a night, a cinema) stay dark. Fixed for the whole shot: no pumping.
  // globalThis.FK_AUTOEXP = false turns it off; FK_AUTOEXP = { mean, clip } sets the targets (138 of 255, 3 % white).
  if (globalThis.FK_AUTOEXP !== false && globalThis.FK_EXPOSURE == null) {
    const key = String(globalThis.FK_SHOT ?? '') + '|' + (globalThis.FK_STILLS ? camera.position.toArray().map((v) => v.toFixed(1)).join(',') : ''), M = (scene.userData.meter ??= new Map()), base = renderer.toneMappingExposure
    if (!M.has(key)) { const tgt = { mean: 138 * (ST().brightness ?? 1), clip: 0.03, ...(typeof globalThis.FK_AUTOEXP === 'object' ? globalThis.FK_AUTOEXP : {}) }, gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4)
      const meter = () => { CMP.c.render(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); let sum = 0, white = 0, n = 0; for (let i = 0; i < px.length; i += 4 * 7) { const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; sum += y; if (y > 245) white++; n++ } return [sum / n, white / n] }
      let k = 1; for (let it = 0; it < 3; it++) { renderer.toneMappingExposure = base * k; const [mean, clip] = meter(); let f = Math.min(1, Math.pow(tgt.mean / Math.max(1, mean), 2.2)); if (clip > tgt.clip) f = Math.min(f, 0.82); if (f > 0.97) break; k = Math.max(0.4, k * f) }
      M.set(key, k) }
    renderer.toneMappingExposure = base * M.get(key) }
  holdShot(scene)   // v3.8: nothing a lens rule took out comes back inside the same shot
  { scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow && !o.userData.biasSet) { o.userData.biasSet = true; o.shadow.bias = Math.min(o.shadow.bias ?? 0, -0.0006); o.shadow.normalBias = Math.max(o.shadow.normalBias ?? 0, 0.04) } })   // v3.8: shadow bias on every light (lights added later too): no shadow-acne lines across table tops and floors
    // coplanar surfaces (a rug on the floor, a sign on a wall, a tabletop on its frame): the smaller one is pushed toward the lens in depth, so the two never fight; every mesh the first time it is drawn
    const flat = []; scene.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.castRoot && !o.userData.flatSet) { o.userData.flatSet = true; o.geometry.computeBoundingBox?.(); const b = o.geometry.boundingBox; if (b) { const sz = b.getSize(new T.Vector3()); if (Math.min(sz.x, sz.y, sz.z) < 0.12) flat.push(o) } } })
    for (const o of flat) for (const m of [].concat(o.material)) if (m && !m.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; m.needsUpdate = true } }
  CMP.c.render()
  if (camera.userData.fov0 != null) { camera.fov = camera.userData.fov0; camera.quaternion.copy(camera.userData.q0); camera.position.copy(camera.userData.p0); for (const o of camera.userData.lowHid ?? []) o.visible = true; camera.userData.lowHid = null; camera.userData.fov0 = null; camera.updateProjectionMatrix() }   // the taste's lens and shake never leak into the engine's own framing
}

/** The shot-hold rule (v3.8). The lens rules (walls cut away, furniture or a car at the lens, an extra cheated out of the
 * picture) decide every frame; as the camera drifts their answer flips and things popped in and out mid-shot. Rule: within
 * one shot, anything one of them took out stays out until the cut. Story events (someone vanishing, a poof) are not lens
 * rules and are left alone. */
function holdShot(scene) {
  const shot = String(globalThis.FK_SHOT ?? ''), H = (scene.userData.hold ??= { shot: null, out: new Set() })
  if (H.shot !== shot || globalThis.FK_CUT) { H.shot = shot; H.out = new Set() }
  // every model element (walls, windows, trees, floors, furniture, cars, scenery): only people, story things, effects,
  // particles and lights may come and go mid-shot (the story moves them)
  // background extras (street walkers, room extras) count as scenery here: one a lens rule hid stays hidden for the shot (they blinked)
  const skip = (o) => o.isLight || o.isSprite || (o.userData.castRoot && !o.userData.bgPerson) || o.userData.storyThing || o.userData.fx || o.userData.carried || o.userData.burst
  const walk = (o) => { if (skip(o)) return; if (!o.visible) { H.out.add(o); return } if (H.out.has(o)) { o.visible = false; return } for (const ch of o.children) walk(ch) }
  for (const ch of scene.children) walk(ch)
}
