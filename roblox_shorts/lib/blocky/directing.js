// Directing (v3.8): the agent directs, the engine executes. The agent writes, per line, where everyone is ("blocking")
// and, per shot, who the shot is about and where the camera looks from. This module turns those words into positions
// and cameras; it never decides staging by itself. Physics stays the engine's (seating rules, walls, collisions).
//
// marks (story.json blocking "at"):
//   "center"                      the place's middle
//   "<piece>"                     in front of a piece of furniture, facing it (fridge, stove, sink, counter, tv, desk, bed...)
//   "<piece>:<side>"              a side of the piece: front | back | left | right (tables: a | b | c | d, round the top)
//   "<sofa|bed|bench>:<n>"        seat n (1, 2, 3) on it
//   [x, z]                        studs from the place's middle (x right, z toward the camera side)
// blocking = { "<name>": { "at": <mark>, "pose": "stand" | "sit" | "lie", "facing": "<name>" | "<piece>" | "camera" | <deg> } }
// shot camera: "front" | "left" | "right" | "profile-left" | "profile-right" | "low" | "top" | "wide" | "over" (with "over": "<name>")
import { T } from './core.js'
import { sitOn, seatTop } from './seating.js'
import { blockChair } from './places.js'
import { camClear } from './game.js'

const D = (d) => (d * Math.PI) / 180

/** The room a place films in (or null outdoors). */
export function roomOf(S, SPOT, place) { const q = SPOT[place], B = q?.building && S.B?.[q.building]; return B ? { B, R: B.rooms?.find((x) => x.name === q.room) ?? B.rooms?.find((x) => x.kind === q.room) } : null }

/** A mark -> { pos: Vector3 (floor), face: Vector3 (what to face by default), piece, seat? }, or { error }. */
export function resolveMark(S, SPOT, place, mark) {
  const q = SPOT[place], base = new T.Vector3(q.x, q.y ?? 0, q.z)
  if (Array.isArray(mark)) { const a = D(q.turn ?? 0), p = base.clone().add(new T.Vector3(mark[0] * Math.cos(a) + mark[1] * Math.sin(a), 0, -mark[0] * Math.sin(a) + mark[1] * Math.cos(a))); return { pos: p, face: p.clone().add(new T.Vector3(Math.sin(a), 0, Math.cos(a))) } }
  if (typeof mark === 'string' && !mark.includes(':') && globalThis.FK_VEHICLE_SPOT) { const v = globalThis.FK_VEHICLE_SPOT(place, mark); if (v) return v }   // v3.8 a story vehicle as a mark: its door, where it is now
  if (!mark || mark === 'center') return { pos: base, face: base.clone().add(new T.Vector3(Math.sin(D(q.turn ?? 0)), 0, Math.cos(D(q.turn ?? 0)))) }
  const [nm0, side] = String(mark).split(':'), [name, idx] = nm0.split('#'), rr = roomOf(S, SPOT, place), it = (rr?.R?.items ?? []).filter((x) => x.name === name).concat((rr?.R?.items ?? []).filter((x) => x.name !== name && x.name.startsWith(name)))[(Number(idx) || 1) - 1]   // "chair#2": the second chair (node render.mjs world lists them)
  if (!it) return { error: `no "${name}" at ${place}${rr?.R ? ` (it has: ${[...new Set((rr.R.items ?? []).map((x) => x.name))].join(', ')})` : ''}` }
  const ob = it.obj; ob.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(ob.children[0] ?? ob), c = box.getCenter(new T.Vector3()), hx = (box.max.x - box.min.x) / 2, hz = (box.max.z - box.min.z) / 2, yaw = ob.rotation.y + (rr.B.root?.rotation.y ?? 0)
  const fw = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), rt = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), deep = Math.abs(fw.x) > 0.5 ? hx : hz, wide = Math.abs(fw.x) > 0.5 ? hz : hx, floor = box.min.y
  const at = (v) => new T.Vector3(v.x, floor, v.z)
  if (['sofa', 'bed', 'bench', 'armchair', 'pew', 'booth'].includes(name)) { const n = Math.max(1, Number(side) || 1), k = (n - 0.5) / Math.max(n, name === 'armchair' ? 1 : 3) - 0.5; return { pos: at(c.clone().addScaledVector(rt, wide * 2 * k * 0.8)), face: at(c.clone().addScaledVector(fw, 10)), piece: ob, seat: 'piece' } }
  const tables = ['dining', 'lunchtable', 'coffee', 'desk', 'officedesk', 'teacherdesk', 'pupil']
  if (tables.includes(name)) { const sides = { a: [0, hz + 1.7], b: [0, -hz - 1.7], c: [hx + 1.7, 0], d: [-hx - 1.7, 0], front: null }, sd = sides[side ?? 'a'] ?? sides.a; const p = new T.Vector3(c.x + sd[0], floor, c.z + sd[1]); return { pos: p, face: at(c), piece: ob, seat: 'chair' } }
  const off = { front: fw.clone().multiplyScalar(deep + 1.8), back: fw.clone().multiplyScalar(-deep - 1.8), left: rt.clone().multiplyScalar(-wide - 1.8), right: rt.clone().multiplyScalar(wide + 1.8) }[side ?? 'front'] ?? fw.clone().multiplyScalar(deep + 1.8)
  const R = rr.R, home = R ? (() => { const bx = new T.Box3(); for (const [x, z] of [[R.x0, R.z0], [R.x1, R.z0], [R.x0, R.z1], [R.x1, R.z1]]) bx.expandByPoint(rr.B.root.localToWorld(new T.Vector3(x, R.y ?? 0, z))); bx.min.y = -1e5; bx.max.y = 1e5; bx.expandByScalar(-1.2); return bx })() : null, inside = (v) => !home || home.containsPoint(new T.Vector3(v.x, c.y, v.z))
  let p = c.clone().add(off); if (!inside(p)) for (const k of ['front', 'right', 'left', 'back']) { const o2 = { front: fw.clone().multiplyScalar(deep + 1.8), back: fw.clone().multiplyScalar(-deep - 1.8), left: rt.clone().multiplyScalar(-wide - 1.8), right: rt.clone().multiplyScalar(wide + 1.8) }[k], q2 = c.clone().add(o2); if (inside(q2)) { p = q2; break } }   // a mark never lands outside its room (through the wall)
  return { pos: at(p), face: at(c), piece: ob }
}

/** Put c where the blocking says. people: { name: Classic }. Returns an error string or null. */
/** v3.8 screen direction: which side of someone's travel line the camera stands on, the same for every shot at a place:
 * the side toward the place's camera side (so faces read). +1 or -1 (degrees added to the travel yaw: +-70). */
export const sideOf = (travelDeg, placeTurn = 0) => (Math.cos(((travelDeg + 70 - placeTurn) * Math.PI) / 180) >= Math.cos(((travelDeg - 70 - placeTurn) * Math.PI) / 180) ? 1 : -1)
/** where someone stands after getting up from a seat: in front of it, 1.8 studs along the way the seat faces */
const standSpot = (f, yawDeg) => ({ x: f.pos.x + Math.sin((yawDeg * Math.PI) / 180) * 1.8, z: f.pos.z + Math.cos((yawDeg * Math.PI) / 180) * 1.8 })
export function placeBlocked(d, c, b, { S, SPOT, place, people, face, chairs, scene, all = {}, partner = null, edge = false, heading = null, still = null, fromSit = false }) {
  const m = resolveMark(S, SPOT, place, b.at); if (m.error) return m.error
  let target = m.face; c.openYaw = null; c.placeTurn = SPOT[place]?.turn ?? 0; c.placeOutdoor = !!(SPOT[place]?.city || SPOT[place]?.wi != null)
  const planned = (nm) => { const o = all[nm]?.at != null ? resolveMark(S, SPOT, place, all[nm].at) : null; return o && !o.error ? o.pos.clone() : people[nm].root.position.clone() }   // where the plan puts them (people are placed one by one each frame: a live position may be last frame's)
  if (typeof b.facing === 'string' && people[b.facing]) target = planned(b.facing)
  else if (b.facing === 'camera') target = null
  else if (typeof b.facing === 'number') { const fa = D(b.facing + (SPOT[place].turn ?? 0)); target = m.pos.clone().add(new T.Vector3(Math.sin(fa), 0, Math.cos(fa))) }   // degrees in the place's own frame, like the marks (0 = toward the camera side, 180 = toward the back), whichever way the place is turned
  const yawTo = (p) => (p ? (Math.atan2(p.x - m.pos.x, p.z - m.pos.z) * 180) / Math.PI : (SPOT[place].turn ?? 0))
  let moved = null, arrival = null   // where they walked from in this shot (arrived): smart facing on arrival; arrival: how long ago (eased turn)
  // v3.8 one clock: an earlier move to this same mark that hasn't arrived yet keeps going (never a jump to the mark at the cut)
  if (still && b.from == null && JSON.stringify(still.at) === JSON.stringify(b.at) && b.pose !== 'lie') {   /* (a walk to a seat: walks the rest of the way, then sits below) */ const f0 = resolveMark(S, SPOT, place, still.from); if (!f0.error) { const el = (globalThis.FK_T ?? 0) - still.t0, r = d.walkTo(c, [f0.pos.x, f0.pos.z], [m.pos.x, m.pos.z], face, still.speed, m.pos.y, (d.u ?? 0) - el); if (!r.arrived) { if (still.speed < 3) c.pose({ torso: [18, 0, 0] }); return null } moved = f0.pos; arrival = r } }
  if (b.from != null && b.pose !== 'lie') {   // walks there in this shot, around the furniture (direct.js walkTo: navPath), then faces where the blocking says
    const f = resolveMark(S, SPOT, place, b.from)
    // v3.8 out of / into a vehicle: the camera stands on the far side from it, so climbing out they come toward the lens with
    // the vehicle behind them, and getting in we see them go to it (never the vehicle behind the camera)
    if (!f.error && (f.vehicle || m.vehicle)) { const v = f.vehicle ? f.face : m.face, p0 = f.vehicle ? m.pos : f.pos; c.openYaw = (Math.atan2(p0.x - v.x, p0.z - v.z) * 180) / Math.PI + 25 }
    // v3.8 getting up: someone who was sitting first rises from the seat (0.55 s: legs swing down, a lean forward, push up),
    // then walks; they never pop from sitting to standing
    const GU = fromSit && !f.error ? 0.55 : 0, tu = (d.u ?? 0) - (b.delay ?? 0)
    if (GU && tu < GU) { const sy = f.seat === 'piece' ? (seatTop(f.piece) ?? f.pos.y + 1.9) : f.pos.y + 1.9, fy = yawTo(f.face)
      sitOn(d, c, { x: f.pos.x, z: f.pos.z, seatY: sy, yaw: fy, face }); const y0 = c.root.position.y, x0 = c.root.position.x, z0 = c.root.position.z, x = Math.max(0, tu) / GU, e = x * x * (3 - 2 * x)
      const st = standSpot(f, fy)   // rises forward, off the seat (rising in place stood him inside the cushions)
      d.show(c, x0 + (st.x - x0) * e, y0 + (f.pos.y - y0) * e, z0 + (st.z - z0) * e, fy, face); c.pose({ legL: [90 * (1 - e), 4], legR: [90 * (1 - e), 4], torso: [28 * Math.sin(Math.PI * e), 0, 0], armL: [30 * Math.sin(Math.PI * e), 6], armR: [30 * Math.sin(Math.PI * e), -6] }); c.airborne = true; c.touching = true; return null }
    if (!f.error) { const avoid = Object.entries(all).filter(([nm, o]) => people[nm] && people[nm] !== c && o?.at != null && o.from == null).map(([nm, o]) => { const q = resolveMark(S, SPOT, place, o.at); return q.error ? null : [q.pos.x, q.pos.z, 1.3 * people[nm].root.scale.x] }).filter(Boolean)   // where the plan puts the others standing (they may not be placed yet this frame)
    const fs0 = GU ? standSpot(f, yawTo(f.face)) : f.pos, r = d.walkTo(c, [fs0.x, fs0.z], [m.pos.x, m.pos.z], face, b.speed ?? 4, m.pos.y, (b.delay ?? 0) + GU, avoid); if (r.noRoute) return `no free walking route from ${JSON.stringify(b.from)} to ${JSON.stringify(b.at)} (furniture closes it off): pick another mark`; if (!r.arrived) { if ((b.speed ?? 4) < 3) c.pose({ torso: [18, 0, 0] }); return null } moved = f.pos; arrival = r } }   // sneaking: hunched
  if (m.vehicle) { c.root.visible = false; c.inVehicle = m.vehicle; return null }   // v3.8 walked to the vehicle (or stays in it): got in, inside now
  c.inVehicle = null
  if (b.pose === 'sit') {
    let chair = null, seatY = null
    if (m.seat === 'piece') { seatY = seatTop(m.piece) ?? m.pos.y + 1.9 } else {
      const key = `${place}|${JSON.stringify(b.at)}`; chair = chairs.get(key)
      if (!chair) { chair = blockChair('#2b2f38', '#16161c'); const par = m.piece?.parent ?? scene; par.updateWorldMatrix?.(true, false); chair.position.copy(par.worldToLocal ? par.worldToLocal(m.pos.clone()) : m.pos); chair.rotation.y = D(yawTo(m.face)) + Math.PI; chair.userData.carried = true; par.add(chair); chairs.set(key, chair) }
      seatY = seatTop(chair) ?? m.pos.y + 1.9 }
    sitOn(d, c, { x: m.pos.x, z: m.pos.z, seatY, yaw: m.seat === 'piece' ? yawTo(m.face) : yawTo(m.face), face, chair, table: m.seat === 'chair' ? m.piece : null })
    if (typeof b.facing === 'string' && people[b.facing]) { const h = (yawTo(target) - yawTo(m.face) + 540) % 360 - 180; c.pose({ head: [0, Math.max(-60, Math.min(60, h)), 0] }) }   // seated: the head turns to them, the body stays at the table
    return null }
  // v3.8 smart facing: someone open to the camera (no facing, or "camera") who talks to someone, is talked to, or looks at
  // someone in this shot turns three-quarters toward them (at most 50 degrees off the camera line, so the face still reads,
  // like actors cheating out on a set) and the head turns the rest of the way. A facing the story gives wins.
  let yaw = yawTo(target), headTurn = 0; c.openYaw = yaw   // the camera frames from this open direction; only the body turns
  // v3.8 a crossing line on a street (storyboard: cross, the kerb, looking both ways): with no facing given they face the
  // road, and the camera frames them side-on (70 degrees round), so their face and the road in front of them are one picture
  if (edge && SPOT[place]?.city && !moved && (b.facing == null || b.facing === 'camera')) { const road = SPOT[place].view === 'road' ? (SPOT[place].turn ?? 0) + 180 : (SPOT[place].turn ?? 0); yaw = road; c.openYaw = road + 145; c.edge = true }   /* over the shoulder (behind and a little to the side): the road and its traffic in front of them, their profile at the edge (side-on showed a house, the road only a strip) */ else c.edge = false
  // v3.8 smart facing after a walk (no facing given, or "camera"): someone who walked up to a door faces the door (going
  // in, knocking); anyone else keeps facing the way they walked (coming out onto the street, crossing to a spot), instead
  // of spinning round to the camera the moment they stop. A partner (talk / look) still wins below.
  if (moved && (b.facing == null || b.facing === 'camera') && !partner?.to) {
    const doors = (scene.userData.doorSpots ??= (() => { const a2 = []; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.userData.door) a2.push(new T.Box3().setFromObject(o).getCenter(new T.Vector3())) }); return a2 })())
    const dn = doors.filter((p2) => Math.hypot(p2.x - m.pos.x, p2.z - m.pos.z) < 4.5 && Math.abs(p2.y - m.pos.y) < 6).sort((p1, p2) => Math.hypot(p1.x - m.pos.x, p1.z - m.pos.z) - Math.hypot(p2.x - m.pos.x, p2.z - m.pos.z))[0]
    if (dn) yaw = yawTo(dn); else if (Math.hypot(m.pos.x - moved.x, m.pos.z - moved.z) > 0.5) { yaw = yawTo(m.pos.clone().add(m.pos.clone().sub(moved))); c.openYaw = yaw + 70 * sideOf(yaw, c.placeTurn) } }
  // v3.8 screen direction (engine rule): someone who walked or ran somewhere at this place keeps facing the way they went in
  // the shots after (no facing given, nobody to turn to): they don't spin back to the camera between cuts. The camera stays
  // on the same side of their travel line in every shot, so on screen they always face and move the same way.
  else if (heading != null && !moved && !edge && (b.facing == null || b.facing === 'camera') && !partner?.to) { yaw = heading; c.openYaw = heading + 70 * sideOf(heading, c.placeTurn) }
  if (partner?.to && people[partner.to] && people[partner.to] !== c && (partner.hug || b.facing == null || b.facing === 'camera')) { const lim = partner.turn ?? 50, pp = planned(partner.to), want = yawTo(pp), dlt = ((want - yaw + 540) % 360) - 180, turn = Math.max(-lim, Math.min(lim, dlt)); yaw += turn; headTurn = Math.max(-25, Math.min(25, dlt - turn)) }
  if (partner?.hug && people[partner.to]) { yaw = yawTo(planned(partner.to)); headTurn = 0; c.openYaw = yaw + 75 }   // hugging: face the other fully; the camera films the pair from the side (both faces, never one back)
  // v3.8 arriving is never a snap: over the first 0.45 s after they arrive, the body turns from the way they walked to the
  // way they now face, and a sneak's hunch eases out (both snapped in one frame: a glitch)
  c.arriveSince = arrival ? Math.max(0, arrival.since) : null   // (anim.js: a bending act starts from the arrival)
  let ease0 = 1; if (arrival && arrival.endYaw != null && arrival.since >= 0 && arrival.since < 0.45) { const x = arrival.since / 0.45; ease0 = x * x * (3 - 2 * x); const dl = ((yaw - arrival.endYaw + 540) % 360) - 180; yaw = arrival.endYaw + dl * ease0 }
  d.show(c, m.pos.x, m.pos.y, m.pos.z, yaw, face); if (headTurn) c.pose({ head: [0, headTurn, 0] })
  if (ease0 < 1 && (b.speed ?? 4) < 3 && b.pose !== 'sit' && b.pose !== 'lie') c.pose({ torso: [18 * (1 - ease0), 0, 0] })
  if (b.pose === 'lie') { c.root.rotation.order = 'YXZ'; c.root.rotation.x = -Math.PI / 2 + 0.06; c.root.position.y += 0.6; c.lying = true; c.airborne = true; c.touching = true }
  return null
}

/** The agent's camera for a shot: subject c, camera word, frame word, over = the person whose shoulder we film past. */
export function directedCam(d, scene, c, { camera = 'front', frame = 'medium', over = null, others = [], keep = [], path = null, take = null } = {}) {
  // v3.8 the camera follows the action smoothly: every frame it solves where it wants to be, then eases toward it (about a
  // third of a second to catch up), so a jump, a knock-back or a jolt becomes a soft drift, not a snap. It still moves with
  // the scene; it never chases every jerk. The easing starts fresh on each shot's first frame (a cut is a clean new frame).
  const HK = take ? `take:${take}|${c.name}` : `${Math.round(((globalThis.FK_T ?? 0) - (d.u ?? 0)) * 30)}|${c.name}|${camera}|${frame}|${over?.name ?? ''}`, HC   /* one take: one camera across all its shots and lines (eased, never reset) */ = (scene.userData.camEase ??= {})
  // steady anchors: a person's body spot (feet) at head height. A fast loop (tremble, laugh, dance) shakes the head every
  // frame; a camera tied to the head shook with it (and the fit step amplified it). The act plays, the lens stays calm.
  const steady = (ch) => { const r = ch.root.getWorldPosition(new T.Vector3()), h = ch.parts.head.getWorldPosition(new T.Vector3()); return new T.Vector3(r.x, h.y, r.z) }
  let head = steady(c), yaw = (globalThis.FK_STILLS ? null : HC[HK]?.yaw0) ?? (c.openYaw != null ? D(c.openYaw) : c.root.rotation.y)   // the facing on the shot's first frame: someone turning round turns inside the frame, the camera does not orbit with them   // the body's facing only: a head that sways or turns while acting must not swing the whole camera
  const s = c.root.scale.x
  // a subject who walks in this shot: the camera holds still and frames the whole walk from a three-quarter angle, so
  // they visibly cross the ground (a camera that follows the walker turns the walk into a treadmill)
  const walk = path && path[0].distanceTo(path[1]) > 1.5
  if (walk) { const hy = head.y; head = path[0].clone().lerp(path[1], 0.5); head.y = hy; const dv = path[1].clone().sub(path[0]); yaw = Math.atan2(dv.x, dv.z) + D(camera === 'left' ? 95 : camera === 'right' ? -95 : 68 * sideOf((Math.atan2(dv.x, dv.z) * 180) / Math.PI, c.placeTurn ?? 0))   // v3.8: the same side as every other shot of this person here (screen direction)
  }   // mostly side-on: the walk crosses the frame, the face still turned a little to us
  const dist = { close: 7.2, face: 7.2, medium: 9.5, low: 8.5, wide: 17, top: 14, establish: 20 }[frame] ?? 8.5
  let pos, look = head.clone()
  if (camera === 'two' && others[0]) { const a = steady(c), b = steady(others[0]), mid = a.clone().add(b).multiplyScalar(0.5), ab = b.clone().sub(a).setY(0), span = ab.length(), n = new T.Vector3(-ab.z, 0, ab.x).normalize()
    const L0 = globalThis.FK_PAIR, wantLeft = L0 ? new T.Vector3(L0.a[0], 0, L0.a[1]) : a, u = ab.clone().normalize(), pick = (sg) => { const dirv = n.clone().multiplyScalar(sg * Math.cos(D(50))).addScaledVector(u, Math.sin(D(50))).normalize(), cpos = mid.clone().addScaledVector(dirv, (11.5 + span * 0.9) * (frame === 'wide' ? 1.45 : 1));   /* vertical frame: a diagonal two-shot (50 degrees off the side), the pair stacked in depth so both faces fit */ const cr = (b.x - a.x) * (cpos.z - a.z) - (b.z - a.z) * (cpos.x - a.x); return { cpos, aLeft: cr > 0 } }
    let r1 = pick(1); const leftIsA = wantLeft.distanceTo(new T.Vector3(a.x, 0, a.z)) < wantLeft.distanceTo(new T.Vector3(b.x, 0, b.z)); if (r1.aLeft !== leftIsA) r1 = pick(-1)
    pos = r1.cpos; pos.y = mid.y + 0.6; look = mid.clone(); look.y -= 0.6 }
  else if (camera === 'over' && over) { const o = steady(over), dir = o.clone().sub(head).setY(0).normalize(), rt = new T.Vector3(dir.z, 0, -dir.x); pos = o.clone().addScaledVector(dir, 2.4 * s).addScaledVector(rt, 1.3 * s).add(new T.Vector3(0, 0.4 * s, 0)) }
  else { const ang = { front: 0, left: 35, right: -35, 'profile-left': 80, 'profile-right': -80, low: 15, top: 0, wide: 10 }[camera] ?? 0, a = yaw + D(ang), dd = camera === 'wide' ? Math.max(dist, 16) : dist
    pos = head.clone().add(new T.Vector3(Math.sin(a) * dd * s, 0, Math.cos(a) * dd * s))
    pos.y += camera === 'low' ? -2.6 * s : camera === 'top' ? 9 * s : camera === 'wide' || frame === 'wide' ? 3.5 * s : 0.3 * s
    if (camera === 'wide' || frame === 'wide') { const pts = [head, ...others.map(steady)]; look = pts.reduce((a2, p) => a2.add(p), new T.Vector3()).multiplyScalar(1 / pts.length); look.y -= 1.2 * s } }
  // v3.8 a vehicle comes at the subject in this shot (a named story vehicle driving): the classic angle. The lens stands
  // just behind and beside them, low, looking past them up the road toward where the vehicle comes from: the person in the
  // foreground, the vehicle coming at the camera. Its route is not fitted (too long for a tall frame); the shot holds still.
  // v3.8 what someone holds is part of the picture: in a medium or wider shot the held thing (a trash bag at the hand) is
  // kept whole in frame with them (it was cut off at the edge)
  if (frame !== 'face' && frame !== 'close') { const held = []; for (const o of scene.children) if (o.visible && o.userData?.heldBy && [c.name, ...others.map((q) => q.name)].includes(o.userData.heldBy)) held.push(o); keep = [...keep, ...held] }
  if (c.edge) keep = keep.filter((o) => !o?.userData?.storyDrive)   // a crossing line: the same over-the-shoulder view as the shots around it; the car drives through that frame (fitting a long drive pulled the lens back into a shop)
  const veh = keep.find((o) => o?.userData?.storyDrive && o.userData.comesFrom); let chase = false
  if (veh && !c.edge && camera !== 'top' && camera !== 'over') { /* a crossing line keeps its over-the-shoulder view: the car passes in front of them, no flip */ const me = steady(c), vp = veh.getWorldPosition(new T.Vector3()), hv = new T.Vector3(Math.sin(veh.userData.heading ?? 0), 0, Math.cos(veh.userData.heading ?? 0)), pth = veh.userData.path, dirv = pth ? pth[1].clone().sub(pth[0]).setY(0) : hv.clone(), Lp = dirv.length() || 1, alongP = pth ? dirv.dot(me.clone().sub(pth[0]).setY(0)) / Lp : hv.dot(me.clone().sub(vp).setY(0)), coming = pth ? alongP >= Lp - 0.5 : alongP > 0, going = pth ? alongP <= 0.5 : !coming, src = coming ? veh.userData.comesFrom : vp
    /* v3.8 decided by the whole drive, never frame by frame: it comes at them and stops (they stand past its end): look up the road where it comes from; it drives away from them (a chase, watching it leave: they stand behind its start): look past them at it; it passes them: the shot's own framing */
    chase = going; if (!coming && !going) { keep = keep.filter((o) => o !== veh) /* passing: it drives through the shot's own framing (fitting it pulled the lens far back behind posts: the cake crossing) */ } else { const away   /* v3.8 coming at them: look up the road where it comes from; driving away from them (a chase, left behind): look past them at where it is now */ = me.clone().sub(src).setY(0); if (away.length() > 2) { away.normalize()
      const side = new T.Vector3(-away.z, 0, away.x); pos = me.clone().addScaledVector(away, (frame === 'face' || frame === 'close' ? 4.5 : 7.5) * s).addScaledVector(side, 2.2 * s); pos.y = me.y + 0.6 * s
      look = me.clone().lerp(new T.Vector3(src.x, me.y - 1.2 * s, src.z), 0.35); keep = keep.filter((o) => o !== veh); others = [] } } }
  // the engine's guarantee: nobody stands between the lens and the face the shot is about. Blocked (across a table, the
  // other person is in the way): the camera slides round the subject on an arc to the nearest clear view, same distance
  if (camera !== 'over' && camera !== 'two') { const people = []; scene.traverse((o) => { if (o.userData.castRoot && o !== c.root && o.visible) people.push(o) })
    const rc = new T.Raycaster(), clear = (p) => { const dir = head.clone().sub(p), len = dir.length(); rc.set(p, dir.normalize()); rc.far = len - 0.6; return !rc.intersectObjects(people, true).length }
    if (!clear(pos)) { const off = pos.clone().sub(head); for (const da of [25, -25, 45, -45, 65, -65, 90, -90]) { const p2 = head.clone().add(off.clone().applyAxisAngle(new T.Vector3(0, 1, 0), D(da))); if (clear(p2)) { pos = p2; break } } } }
  // the engine's guarantee: everyone the shot lists ("who") is in the picture. The lens backs off along its own line
  // until every head (and the body below it) fits inside the frame's width with a margin (a vertical frame is narrow)
  const keepPts = (walk ? path.map((p) => new T.Vector3(p.x, head.y, p.z)) : []).concat(keep.filter((o) => { if (o?.visible === false) return false; for (let q = o?.parent; q; q = q.parent) if (q.userData?.castRoot || q.userData?.person) return false; return true }).flatMap((o) => { const b = new T.Box3().setFromObject(o); if (b.isEmpty()) return []; return [b.getCenter(new T.Vector3()), b.min.clone(), b.max.clone(), ...((o.userData?.path && o.userData.path[0].distanceTo(o.userData.path[1]) <= 12) ? o.userData.path : []).map((q) => new T.Vector3(q.x, b.getCenter(new T.Vector3()).y, q.z))]   /* a short trip (a ball, a pet): the whole route; a long one (a car driving past): the thing itself, followed (eased) */ }))   // the things the shot names (and a walk's start and end): whole, in the picture; a thing that travels in the shot (a car driving past): its whole route too
  if (camera !== 'over' && (others.length || keepPts.length)) { const vf = frame === 'close' || frame === 'face' ? 34 : 42, asp = (globalThis.FK_CAMERA?.aspect || 9 / 16), half = Math.atan(Math.tan(D(vf / 2)) * asp) * 0.82
    const heads = [head, ...others.map(steady), ...keepPts], fits = (p) => { const f = look.clone().sub(p).setY(0).normalize(), r = new T.Vector3(-f.z, 0, f.x); return heads.every((h) => { const v = h.clone().sub(p).setY(0); return Math.abs(Math.atan2(v.dot(r), Math.max(0.01, v.dot(f)))) <= half && v.dot(f) > 1 }) }
    if (!fits(pos)) { const mid = heads.reduce((a2, h) => a2.add(h), new T.Vector3()).multiplyScalar(1 / heads.length), back = pos.clone().sub(mid).setY(0).normalize(); look = new T.Vector3(mid.x, look.y, mid.z)
      // continuous: the smallest step back that fits (not whole 1.2-stud steps, which jumped back and forth between frames as anything moved)
      const far = 24 * 1.2 * s, at = (t) => pos.clone().addScaledVector(back, t)
      if (fits(at(far))) { let lo = 0, hi = far; for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; if (fits(at(m))) hi = m; else lo = m } pos = at(hi) } else pos = at(far) } }
  // walls first, from the shot's base position (before the push-in): the lens keeps out of the walls, the agent's angle stays.
  // Deciding this on the pushed-in position made the lens flip between "clear" and "swung 15 degrees" from frame to frame.
  // v3.8 one view per place (engine rule): outdoors, every shot at a place looks the same way, within 35 degrees of the
  // place's view (from its camera side into it), so the background (the road, the same buildings across it) stays the same
  // from cut to cut and the moment reads as one scene; shots change distance and angle, not the world behind
  if (c.placeOutdoor && camera !== 'top' && camera !== 'over' && !chase) {   /* (a chase in one take after a vehicle driving away looks down the road past them: the take itself keeps it one scene) */ const axis = D((c.placeTurn ?? 0) + 180), v = look.clone().sub(pos), cur0 = Math.atan2(v.x, v.z), dl = Math.atan2(Math.sin(cur0 - axis), Math.cos(cur0 - axis)), lim = D(35)
    if (Math.abs(dl) > lim) { const rot = (Math.sign(dl) * lim) - dl, off = pos.clone().sub(look).applyAxisAngle(new T.Vector3(0, 1, 0), rot); pos = look.clone().add(off) } }
  const safe0 = new T.Vector3(...camClear(scene, pos.toArray(), look.toArray(), { inside: true, pullFirst: true }))
  // a wall that pulls the lens in (a small room) must not turn a wide into a close-up: the lens widens to keep the framing asked for
  const fov0 = frame === 'close' || frame === 'face' ? 34 : 42, wantD = pos.distanceTo(look), gotD = safe0.distanceTo(look), fov = gotD > 0.5 && gotD < wantD * 0.85 ? Math.min(78, (2 * Math.atan(Math.tan(D(fov0 / 2)) * wantD / gotD) * 180) / Math.PI) : fov0
  // the references never hold a dead-still lens: every shot pushes in slowly (5-15% over the shot), straight at the subject
  // from the clear spot (closer to the subject never re-enters a wall). Time-based, so a still and the video agree; 'top' stays put
  const toL = look.clone().sub(safe0), L0 = toL.length(), dir = toL.normalize(); let kmax = 0
  if (camera !== 'top') { const asp = (globalThis.FK_CAMERA?.aspect || 9 / 16), half = Math.atan(Math.tan(D(fov / 2)) * asp) * 0.82, vhalf = D(fov / 2) * 0.85
    const pts = [...others.map(steady), ...keepPts]
    const ok = (p) => pts.every((h) => { const v = h.clone().sub(p), f = dir, r = new T.Vector3(-f.z, 0, f.x).normalize(), up = new T.Vector3().crossVectors(r, f).normalize(), z = v.dot(f); return z > 1 && Math.abs(Math.atan2(v.dot(r), z)) <= half && Math.abs(Math.atan2(v.dot(up), z)) <= vhalf })
    const most = 0.1 * L0; if (ok(safe0.clone().addScaledVector(dir, most))) kmax = most; else if (ok(safe0)) { let lo = 0, hi = most; for (let it = 0; it < 16; it++) { const m = (lo + hi) / 2; if (ok(safe0.clone().addScaledVector(dir, m))) lo = m; else hi = m } kmax = lo } }   // the furthest push-in (up to 10 %) that keeps everyone framed
  const k = camera === 'top' || take ? 0 : Math.min(kmax, 0.45 * s * Math.max(0, d.u ?? 0)), want = { pos: safe0.clone().addScaledVector(dir, k), look: look.clone(), fov }
  const t = globalThis.FK_T ?? 0, last = globalThis.FK_STILLS ? null : HC[HK], prev = last && last.t === t ? last.base : last   // a second solve in the same frame (after the props are placed) eases from the same starting point
  let cur = want
  if (prev && t > prev.t && t - prev.t < 0.25) { const a = 1 - Math.exp(-(t - prev.t) / 0.3)   // ease: ~0.3 s to close most of the gap
    cur = { pos: prev.pos.clone().lerp(want.pos, a), look: prev.look.clone().lerp(want.look, a), fov: prev.fov + (want.fov - prev.fov) * a } }
  if (!globalThis.FK_STILLS) { if (!prev) { const ks = Object.keys(HC); if (ks.length > 64) delete HC[ks[0]] } HC[HK] = { ...cur, t, yaw0: last?.yaw0 ?? yaw, base: prev ? { pos: prev.pos, look: prev.look, fov: prev.fov, t: prev.t } : null } }
  d.camFree(cur.pos.toArray(), cur.look.toArray(), cur.fov); d.subject = c; d.inShot = true; return
  d.subject = c; d.inShot = true
}

/** The world the engine built, as the agent sees it (node render.mjs world): per place, its size, every piece with its id,
 *  where it stands and faces, and every mark the agent may use, all in the place's own [x, z] studs (x right, z toward
 *  the camera side, the middle is [0, 0]). Plus a top-down text map. Pure read: builds nothing. */
export function worldMap(S, SPOT) {
  const out = {}
  for (const [place, q] of Object.entries(SPOT)) {
    const rr = roomOf(S, SPOT, place), a = D(q.turn ?? 0), base = new T.Vector3(q.x, q.y ?? 0, q.z), r1 = (v) => Math.round(v * 10) / 10
    const loc = (v) => { const dx = v.x - base.x, dz = v.z - base.z; return [r1(dx * Math.cos(a) - dz * Math.sin(a)), r1(dx * Math.sin(a) + dz * Math.cos(a))] }
    const P = (out[place] = { kind: rr?.R ? `room: ${rr.R.kind ?? rr.R.name}` : q.city ? `outdoors: ${q.city}` : q.building ? 'building' : 'outdoors', marks: ['center', '[x, z]'], pieces: [] })
    if (!rr?.R) { P.note = (SPOT[place].city && SPOT[place].city !== 'street' && SPOT[place].view === 'road' ? 'a street outside a building, "view": "road": [0, 0] is the middle of the pavement in front of its door; +z goes toward the building (the door is about z = 8; the camera side is the building side, so the road and its traffic are behind people facing the camera), -z toward the kerb (the kerb about z = -2, the road beyond: keep people at z >= 0). ' : '') + 'outdoors: place people with [x, z] marks (keep them within about 8 studs of the middle so the establishing shot holds them)'; continue }
    const R = rr.R, cs = [[R.x0, R.z0], [R.x1, R.z0], [R.x0, R.z1], [R.x1, R.z1]].map(([x, z]) => loc(rr.B.root.localToWorld(new T.Vector3(x, R.y ?? 0, z)))), xs = cs.map((c) => c[0]), zs = cs.map((c) => c[1])
    P.bounds = { x: [Math.min(...xs), Math.max(...xs)], z: [Math.min(...zs), Math.max(...zs)] }; P.size = [r1(P.bounds.x[1] - P.bounds.x[0]), r1(P.bounds.z[1] - P.bounds.z[0])]
    const count = {}, boxes = []
    for (const it of R.items ?? []) { const n = (count[it.name] = (count[it.name] ?? 0) + 1), id = n > 1 ? `${it.name}#${n}` : it.name
      const bx = new T.Box3().setFromObject(it.obj), c0 = loc(bx.getCenter(new T.Vector3())), k = [loc(bx.min), loc(bx.max)]
      const yaw = it.obj.rotation.y + (rr.B.root?.rotation.y ?? 0) - a, fw = [Math.sin(yaw), Math.cos(yaw)], facing = Math.abs(fw[0]) > Math.abs(fw[1]) ? (fw[0] > 0 ? 'right' : 'left') : (fw[1] > 0 ? 'camera' : 'back wall')
      const tables = ['dining', 'lunchtable', 'coffee', 'desk', 'officedesk', 'teacherdesk', 'pupil'], seats = ['sofa', 'bed', 'bench', 'armchair', 'pew', 'booth']
      const subs = tables.includes(it.name) ? ['a', 'b', 'c', 'd'] : seats.includes(it.name) ? ['1', '2', '3'].slice(0, it.name === 'armchair' ? 1 : 3) : ['front', 'left', 'right', 'back']
      const solid = (R.items ?? []).map((x) => { const bx = new T.Box3().setFromObject(x.obj); bx.expandByScalar(0.6); return bx })   // a mark inside another piece (or this one) is no place to stand
      const marks = {}; for (const sd of subs) { const m = resolveMark(S, SPOT, place, `${id}:${sd}`); if (m.error) continue; const pt = new T.Vector3(m.pos.x, m.pos.y + 2, m.pos.z); if (!seats.includes(it.name) && !tables.includes(it.name) && solid.some((bx) => bx.containsPoint(pt))) continue; marks[`${id}:${sd}`] = loc(m.pos) }
      P.pieces.push({ id, at: c0, size: [r1(Math.abs(k[1][0] - k[0][0])), r1(Math.abs(k[1][1] - k[0][1]))], faces: facing, sit: tables.includes(it.name) ? 'at its sides (a chair is brought)' : seats.includes(it.name) ? 'on it' : undefined, marks })
      boxes.push([id, Math.min(k[0][0], k[1][0]), Math.max(k[0][0], k[1][0]), Math.min(k[0][1], k[1][1]), Math.max(k[0][1], k[1][1])]) }
    // the top-down text map: back wall at the top, the camera side at the bottom, 1 character = 1.5 studs
    const st = 1.5, W = Math.ceil(P.size[0] / st), H = Math.ceil(P.size[1] / st), g = Array.from({ length: H }, () => Array(W).fill('.')), key = []
    boxes.forEach(([id, x0, x1, z0, z1], i) => { const ch = String.fromCharCode(i < 26 ? 65 + i : 97 + i - 26); key.push(`${ch} ${id}`)
      for (let r = 0; r < H; r++) for (let cI = 0; cI < W; cI++) { const x = P.bounds.x[0] + (cI + 0.5) * st, z = P.bounds.z[0] + (r + 0.5) * st; if (x >= x0 && x <= x1 && z >= z0 && z <= z1) g[r][cI] = ch } })
    { const r = Math.floor((0 - P.bounds.z[0]) / st), cI = Math.floor((0 - P.bounds.x[0]) / st); if (g[r]?.[cI] === '.') g[r][cI] = '+' }
    { const want = globalThis.FK_ROOM_WANT?.[rr.R.kind] ?? globalThis.FK_ROOM_WANT?.[rr.R.name]; if (want?.pieces) { const have = new Set((R.items ?? []).map((x) => x.name)), miss = want.pieces.filter((n) => !have.has(n)); if (miss.length) P.missing = `asked for but not built (no room for it, or not a piece): ${miss.join(', ')}` } }
    P.map = [`back wall (z ${P.bounds.z[0]})`, ...g.map((row) => row.join('')), `camera side (z ${P.bounds.z[1]})   x ${P.bounds.x[0]} .. ${P.bounds.x[1]}   + = [0, 0]`, ...key]
  }
  return out
}
