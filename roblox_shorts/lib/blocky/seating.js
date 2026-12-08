// Seating rules (v3.8): the only way anyone sits. Every chair, stool, sofa and bench, whatever model it is, is measured
// (its real seat surface), and the body is placed by rules, never by a guessed height:
//   1. seat contact   the underside of the thighs rests on the measured seat (no air, no sinking)
//   2. direction      the backrest is behind them: measured on the model (what stands above the seat); a chair the
//                     other way round turns 180° about its own middle
//   5. on the seat    the hips are over the middle of the seat (what lies below the seat height), never beside the chair
//   3. table          with a table in front, the knees stay under the top: the body slides back until they clear it
//   4. hands          seated at a table, the arms angle down so the hands rest on the tabletop
// seatIssues() turns any broken rule into a SEAT: line; the video is refused while one remains (direct.js done()).
import { T } from './core.js'

const D = (d) => (d * Math.PI) / 180
const cl = (x, a, b) => Math.min(b, Math.max(a, x))

/** The world height of a seat: rays straight down over the middle and front of the piece; the middle hit below 75 % of
 * its height (the seat, not the backrest or the arms). null when nothing is hit. */
export function seatTop(chair) {
  if (!chair) return null
  chair.updateWorldMatrix(true, true); const b = new T.Box3().setFromObject(chair), h = b.max.y - b.min.y, c = b.getCenter(new T.Vector3()), ray = new T.Raycaster(), hits = []
  for (const fx of [-0.2, 0, 0.2]) for (const fz of [-0.15, 0, 0.15, 0.3]) {
    ray.set(new T.Vector3(c.x + (b.max.x - b.min.x) * fx, b.max.y + 1, c.z + (b.max.z - b.min.z) * fz), new T.Vector3(0, -1, 0))
    for (const x of ray.intersectObject(chair, true)) if (x.point.y < b.min.y + h * 0.75 && x.point.y > b.min.y + h * 0.15) { hits.push(x.point.y); break } }
  if (!hits.length) return null
  hits.sort((a, b2) => a - b2); return hits[Math.floor(hits.length / 2)]
}

/** The top surface of a table: a ray straight down at its middle (the first hit), else its box top. */
export function tableTop(table) {
  table.updateWorldMatrix(true, true); const b = new T.Box3().setFromObject(table), c = b.getCenter(new T.Vector3())
  const hit = new T.Raycaster(new T.Vector3(c.x, b.max.y + 1, c.z), new T.Vector3(0, -1, 0)).intersectObject(table, true)[0]
  return hit ? hit.point.y : b.max.y
}

const legsBox = (c) => { c.root.updateWorldMatrix(true, true); return new T.Box3().setFromObject(c.parts.legL).union(new T.Box3().setFromObject(c.parts.legR)) }

/** Rule 1: the body drops (or rises) until the underside of the posed thighs is at seatY. */
export function settleOnSeat(c, seatY) { if (seatY == null || !c.parts?.legL) return; const b = legsBox(c); c.root.position.y += seatY - b.min.y + 0.03; c.root.updateMatrixWorld(true) }

/** Rule 4: both arms angle down from the shoulders so the hands rest on the tabletop (in front of them). */
export function armsOnTable(c, top) {
  const sh = c.joints?.sh?.L; if (!sh) return; c.root.updateMatrixWorld(true)
  const shY = sh.getWorldPosition(new T.Vector3()).y, L = 2 * c.root.scale.x, drop = shY - (top + 0.15 * c.root.scale.x)
  const a = (Math.acos(cl(drop / L, -1, 1)) * 180) / Math.PI
  c.pose({ armL: [a, 8], armR: [a, 8] })
}

// the chair's shape, measured with a grid of rays straight down (works for any model, one mesh or many): where the first
// hit is well above the seat, that is the backrest (or an arm); where it lands at seat height, that is the seat
function shapeOf(chair, seatY) {
  chair.updateWorldMatrix(true, true); const key = seatY.toFixed(2) + '|' + chair.matrixWorld.elements.map((v) => v.toFixed(2)).join(',')
  if (chair.userData.shape?.key === key) return chair.userData.shape
  const b = new T.Box3().setFromObject(chair), ray = new T.Raycaster(), N = 9, back = [], seat = []
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = b.min.x + (b.max.x - b.min.x) * (i + 0.5) / N, z = b.min.z + (b.max.z - b.min.z) * (j + 0.5) / N
    ray.set(new T.Vector3(x, b.max.y + 1, z), new T.Vector3(0, -1, 0)); const h = ray.intersectObject(chair, true)[0]; if (!h) continue
    if (h.point.y > seatY + 0.6) back.push([x, z]); else if (Math.abs(h.point.y - seatY) < 0.3) seat.push([x, z]) }
  const avg = (a) => (a.length ? new T.Vector3(a.reduce((s2, p) => s2 + p[0], 0) / a.length, seatY, a.reduce((s2, p) => s2 + p[1], 0) / a.length) : null)
  return (chair.userData.shape = { key, back: avg(back), seat: avg(seat) })
}
const backOf = (chair, seatY) => shapeOf(chair, seatY).back
const seatOf = (chair, seatY) => shapeOf(chair, seatY).seat
const fwOf = (yaw) => new T.Vector3(Math.sin(D(yaw)), 0, Math.cos(D(yaw)))
/** Rule 2, measured: the backrest must be behind the sitter (against their back). A chair the other way round turns 180°
 * about its own middle. */
export function backBehind(c, chair, seatY, yaw) {
  const bk = backOf(chair, seatY), mid = seatOf(chair, seatY); if (!bk || !mid) return true
  const ahead = bk.clone().sub(mid).setY(0).dot(fwOf(yaw))   // > 0: the backrest is on the side they face (in front of them)
  if (ahead <= 0.05) return true
  const pw = chair.getWorldPosition(new T.Vector3()), piv = new T.Vector3(mid.x, pw.y, mid.z), off = pw.clone().sub(piv).applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI)
  chair.rotation.y += Math.PI; chair.parent?.updateWorldMatrix(true, false); chair.position.copy(chair.parent ? chair.parent.worldToLocal(piv.add(off)) : piv.add(off)); chair.updateWorldMatrix(true, true)
  return false
}

/** Furnishing rule: a chair placed at a table or desk faces it (its backrest on the far side), whatever way the model was
 * made. Measured like rule 2, turned 180° about its own middle when it is the other way round. */
export function faceToward(chair, target) {
  if (!chair || !target) return
  const sy = seatTop(chair); if (sy == null) return
  const bk = backOf(chair, sy), mid = seatOf(chair, sy); if (!bk || !mid) return
  const to = new T.Box3().setFromObject(target).getCenter(new T.Vector3()).sub(mid).setY(0); if (to.lengthSq() < 1e-4) return
  if (bk.clone().sub(mid).setY(0).dot(to) <= 0) return   // the backrest is already on the far side
  const pw = chair.getWorldPosition(new T.Vector3()), piv = new T.Vector3(mid.x, pw.y, mid.z), off = pw.clone().sub(piv).applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI)
  chair.rotation.y += Math.PI; chair.parent?.updateWorldMatrix(true, false); chair.position.copy(chair.parent ? chair.parent.worldToLocal(piv.add(off)) : piv.add(off)); chair.updateWorldMatrix(true, true)
}

/**
 * Sit c on a seat by the rules. at = { x, z, seatY (world, measured), yaw (degrees: the way the seat faces), face,
 * chair (the seat's object, for the check), table (an object in front of them, or null) }. Returns c.
 */
export function sitOn(d, c, { x, z, seatY, yaw = 0, face = 'neutral', chair = null, table = null }) {
  const s = c.root.scale.x
  if (chair) { backBehind(c, chair, seatY, yaw)    // rule 2: the backrest behind them (a chair the other way round turns)
    const mid = seatOf(chair, seatY); if (mid) { x = mid.x; z = mid.z } }   // rule 5: the hips over the middle of the seat
  d.sit(c, x, seatY + 0.95 * s, z, yaw, face)   // d.sit poses the legs forward; the rules below place the body exactly
  settleOnSeat(c, seatY)                         // rule 1
  if (table) {                                   // rule 3: knees under the top, never through it
    const tb = new T.Box3().setFromObject(table).expandByScalar(-0.04), fw = new T.Vector3(Math.sin(D(yaw)), 0, Math.cos(D(yaw)))
    let back = 0; for (let k = 0; k < 10 && legsBox(c).intersectsBox(tb); k++) { c.root.position.addScaledVector(fw, -0.2 * s); back += 0.2 * s }
    if (back && chair?.parent) { chair.parent.updateWorldMatrix(true, false); const w = chair.getWorldPosition(new T.Vector3()).addScaledVector(fw, -back); chair.position.copy(chair.parent.worldToLocal(w)); chair.updateWorldMatrix(true, true) }   // the chair moves back with them: nobody slides off their seat
    armsOnTable(c, tableTop(table))              // rule 4
  }
  c.seat = { y: seatY, yaw, chair, table }
  return c
}

/** The check: SEAT: lines for anyone sitting against the rules (render.mjs refuses the video while any remain). */
export function seatIssues(cast) {
  const out = []
  for (const c of cast) {
    if (!c.root.visible || !c.seat || !c.sitting || !c.parts?.legL) continue
    const b = legsBox(c), gap = b.min.y - c.seat.y
    if (gap > 0.2) out.push(`SEAT: ${c.name} floats ${gap.toFixed(1)} studs above the seat`)
    if (gap < -0.3) out.push(`SEAT: ${c.name} sinks ${(-gap).toFixed(1)} studs into the seat`)
    const dy = Math.abs(((((c.root.rotation.y * 180) / Math.PI - c.seat.yaw) % 360) + 540) % 360 - 180)
    if (dy > 45) out.push(`SEAT: ${c.name} faces ${Math.round(dy)}° away from the way the seat faces`)
    if (c.seat.chair) { const bk = backOf(c.seat.chair, c.seat.y), mid = seatOf(c.seat.chair, c.seat.y), hip = c.root.getWorldPosition(new T.Vector3())
      if (bk && mid && bk.clone().sub(mid).setY(0).dot(fwOf(c.seat.yaw)) > 0.05) out.push(`SEAT: the backrest of ${c.name}'s chair is in front of them (the chair faces the wrong way)`)
      if (mid && Math.hypot(hip.x - mid.x, hip.z - mid.z) > 0.9 * c.root.scale.x + 0.3) out.push(`SEAT: ${c.name} sits beside the seat, not on it`) }
    if (c.seat.table) { const tc = new T.Box3().setFromObject(c.seat.table).getCenter(new T.Vector3()), hip = c.root.getWorldPosition(new T.Vector3()), fw = new T.Vector3(Math.sin(c.root.rotation.y), 0, Math.cos(c.root.rotation.y))
      if (tc.sub(hip).setY(0).dot(fw) <= 0) out.push(`SEAT: ${c.name} sits with the table behind them (they must face it)`) }
    if (c.seat.table && b.intersectsBox(new T.Box3().setFromObject(c.seat.table).expandByScalar(-0.08))) out.push(`SEAT: ${c.name}'s knees go through the table`)
  }
  return out
}
