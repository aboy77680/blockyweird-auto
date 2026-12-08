// The director: the engine plays a story's plan (scenes/<name>.plan.json, written by plan-scene.mjs from story.json).
// The agent only describes the story as data (places, people and their purpose, lines, what happens on which word);
// every decision is the engine's: the places it builds (procedural, seeded per video), where people stand, what they
// do, the camera for each shot, the light. There is no scene code to edit. scenes/<name>.js is one line:
//   import { director } from '../lib/blocky/index.js'; import plan from './story.plan.json' with { type: 'json' }; export default director(plan)
import { setThree, T } from './core.js'
import { Classic } from './classic.js'
import { rbxLook } from './rbxlook.js'
import { loadHairs, attachHair } from './rbxhair.js'
import { styleOf } from './style.js'
import { playAuthored, yawTo, registerAnim } from './anim.js'
import { assignIdentities } from './facepair.js'
import { stability } from './stability.js'
import { worldMap, resolveMark, roomOf, placeBlocked, directedCam } from './directing.js'
import { cast as castOf } from './cast.js'
import { world, indoor, customWorld, vehicle } from './places.js'
import { seatTop, sitOn, seatIssues } from './seating.js'
import { life } from './life.js'
import { loadModels, model } from './models.js'
import { loopFx } from './burst.js'
import { building } from './building.js'
import { city as metro, addDriver, seatDriver } from './city.js'
import { grade } from './finish.js'
import { renderShot } from './camera.js'
import { fits, clearSpot, navPath, along } from './game.js'
import { DRIVE_SPD, driveDist, driveTime } from './drive.js'
import { loadMouth } from './lipsync.js'
import { direct, captions, loadFonts } from './direct.js'
import { addMoves, EMOTES } from './act.js'
import { dramaBegin, dramaFinish } from './drama.js'

/** One plan in, one scene out: { create, update, render, overlay } for the engine. */
/** v3.8 smart facing: who this person turns toward in the shot. The talker turns to the one they talk to (the shot's
 * subject if that is someone else, else the next person in "who"); everyone else in the shot turns to the talker; with no
 * talker, an act's "look": "<name>" says who. Null: open to the camera. */
/** v3.8 screen direction: the way someone last travelled at this place, from the plan (pure): the latest earlier shot here
 * that walked them from a mark to a mark, as a world yaw in degrees; null after a re-blocking or a new place. */
let HEADING_CTX = null
/** v3.8 one clock for a place: every story vehicle's drive (a shot that moves it from a mark to a mark) with its global
 * start time, from the plan and the voice's word times. The car exists before and after that shot on the same road, at
 * the same speed: coming from far up the road, passing, driving on (it was only alive inside its own shot). */
function drivesOf(PLAN) { const B = globalThis.BEATS ?? (typeof window !== 'undefined' ? window.BEATS : null); if (!B) return null
  if (PLAN.__drives) return PLAN.__drives
  const norm = (w) => String(w ?? '').toLowerCase().replace(/[^a-z0-9']/g, ''), out = []
  PLAN.lines.forEach((L, li) => L.shots.forEach((sh, si) => { const b = B[li]; if (!b) return
    let t0 = b.start; if (si > 0) { const cw = norm(L.cut?.[si - 1]); const w = (b.words ?? []).find((x) => norm(x.word) === cw); if (w) t0 = b.start + w.start }
    for (const t of sh.things ?? []) if (t.kind === 'vehicle' && t.opts?.from != null && t.opts?.to != null && (sh.named ?? []).includes(t.word)) out.push({ word: t.word, place: L.place, li, t0: t0 + (Number(t.opts.after) || 0), from: t.opts.from, to: t.opts.to, speed: t.opts.speed }) }))
  // a drive that the story later stops (a later shot at this place lists the vehicle standing "at" a mark, or that line's
  // words say it stops / parks / pulls over) ends at its "to" mark and stays there; any other drive passes and drives on
  for (const dv of out) { dv.stops = PLAN.lines.some((L2, l2) => l2 >= dv.li && L2.place === dv.place && (L2.shots.some((s2) => (s2.things ?? []).some((x) => x.word === dv.word && x.opts?.at != null && x.opts?.from == null)) || (l2 > dv.li && /\b(stop|stops|stopped|park|parks|parked|pull(s|ed)? over|halt\w*)\b/i.test(String(L2.line ?? '')) && L2.shots.some((s2) => (s2.things ?? []).some((x) => x.word === dv.word))))) }
  // v3.8 one track per vehicle per place (engine rule): a story vehicle that drives again later at the same place stops at
  // the end of this drive and waits there, and its next drive starts where it really is (never a jump back up the road,
  // never gone between shots). Only its last drive at a place may drive on and leave.
  const byKey = new Map(); for (const dv of out) { const k = dv.word + '|' + dv.place; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(dv) }
  // v3.8 a vehicle waits for whoever gets in (engine rule): a person walking to it ("to": "<vehicle>") in this line or the
  // line before, at this place, is inside before it pulls away (it drove off with him still walking to a moving door)
  const SPDP = { 2: 2, 4: 4, 6: 6, 9: 9 }
  for (const dv of out) { let need = dv.t0
    for (let li = Math.max(0, dv.li - 1); li <= dv.li; li++) { const L = PLAN.lines[li], b = B[li]; if (!L || !b || L.place !== dv.place) continue
      L.shots.forEach((sh2, si) => { for (const [, bk] of Object.entries(sh2.blocking ?? {})) { if (bk?.at !== dv.word || !Array.isArray(bk.from) || !Array.isArray(dv.from)) continue
        let t1 = b.start; if (si > 0) { const cw = norm(L.cut?.[si - 1]), w = (b.words ?? []).find((x) => norm(x.word) === cw); if (w) t1 = b.start + w.start }
        const dist = Math.hypot(dv.from[0] - bk.from[0], (dv.from[1] + 3) - bk.from[1]) * 1.25 + 1, arrive = t1 + (bk.delay ?? 0) + dist / (SPDP[bk.speed] ?? bk.speed ?? 4) + 0.3
        if (arrive > need) need = arrive } }) }
    dv.t0 = need }
  // v3.8 a vehicle that drives off for good (its last drive at a place, nothing stops it) always leaves the picture: a
  // short "to" is carried on to 45 studs down the street (it stopped in view and read as parking)
  { const last = new Map(); for (const dv of out) { const k = dv.word + '|' + dv.place; if (!last.has(k) || last.get(k).t0 < dv.t0) last.set(k, dv) }
    for (const dv of last.values()) if (!dv.stops && Array.isArray(dv.from) && Array.isArray(dv.to)) { const dx = dv.to[0] - dv.from[0], dz = dv.to[1] - dv.from[1], Ld = Math.hypot(dx, dz); if (Ld > 0.5 && Ld < 45) dv.to = [dv.from[0] + (dx / Ld) * 45, dv.from[1] + (dz / Ld) * 45] } }
  // v3.8 the engine fixes its own numbers (not a note to the agent): a drive that would still be moving when someone gets
  // in or out of the vehicle (a later shot here, before its next drive) gets the slowest speed that has it stopped in time
  for (const dv of out) { if (!Array.isArray(dv.from) || !Array.isArray(dv.to)) continue; const Ld = Math.hypot(dv.to[0] - dv.from[0], dv.to[1] - dv.from[1]); let need = null
    for (let li = dv.li; li < PLAN.lines.length && need == null; li++) { const L = PLAN.lines[li], b = B[li]; if (!L || !b || L.place !== dv.place) break
      L.shots.forEach((sh2, si) => { if (need != null) return; let t1 = b.start; if (si > 0) { const cw = norm(L.cut?.[si - 1]), w = (b.words ?? []).find((x) => norm(x.word) === cw); if (w) t1 = b.start + w.start }
        if (t1 <= dv.t0 + 0.01) return; if (out.some((o) => o !== dv && o.word === dv.word && o.place === dv.place && o.t0 > dv.t0 && o.t0 <= t1)) { need = Infinity; return }
        if (Object.values(sh2.blocking ?? {}).some((bk) => bk?.from === dv.word && bk.at !== dv.word)) need = t1 }) }
    if (need != null && need !== Infinity && dv.t0 + driveTime({ speed: dv.speed }, Ld) > need) { const order = ['walk', 'hurry', 'run', 'drive', 'fast'], i0 = Math.max(0, order.indexOf(dv.speed ?? 'drive'))
      dv.speed = order.slice(i0).find((sp) => dv.t0 + driveTime({ speed: sp }, Ld) <= need) ?? 'fast' } }
  // Drives that follow on are one motion: a drive that starts before the one before it arrived picks up where the vehicle
  // really is, at speed (no brake at the end of the first, no standing start: that stop-go read as the van jerking)
  for (const g of byKey.values()) { g.sort((a, b) => a.t0 - b.t0); for (let i = 0; i + 1 < g.length; i++) { const a = g[i], b = g[i + 1]; a.stops = true; a.until = b.t0
    if (!Array.isArray(a.to) || !Array.isArray(b.from)) continue
    const La = Array.isArray(a.from) ? Math.hypot(a.to[0] - a.from[0], a.to[1] - a.from[1]) : 0, da = driveDist({ ...a, stops: false }, b.t0 - a.t0, La)
    const at = La > 0 && da < La - 0.05 ? (a.cont = true, b.rolling = true, [a.from[0] + ((a.to[0] - a.from[0]) * da) / La, a.from[1] + ((a.to[1] - a.from[1]) * da) / La]) : [a.to[0], a.to[1]]
    if (Math.hypot(b.from[0] - at[0], b.from[1] - at[1]) > 0.05) { b.asked = b.from; b.from = at } } }
  return (PLAN.__drives = out) }
/** v3.8 how far a story vehicle's drive has gone after tau seconds (route length L): it pulls away gently from a standstill
 * (0.8 s), keeps going at speed when it carries on from the drive before (rolling), and brakes over its last 4 studs only
 * where it really stops (not where the next drive carries on: cont) */

/** v3.8 the drive of this vehicle at this place that holds it now: the latest one that has started (a stopped one keeps it
 * parked at its end until the next starts), or the first one coming up the road (8 s ahead); null when it has driven off. */
function trackAt(DR, word, place, now) { const g = (DR ?? []).filter((x) => x.word === word && x.place === place); if (!g.length) return null
  let cur = null; for (const x of g) if (x.t0 <= now && (!cur || x.t0 >= cur.t0)) cur = x
  if (!cur) { const first = g.reduce((a, b) => (b.t0 < a.t0 ? b : a)); return now >= first.t0 - 8 ? first : null }
  return cur.stops || now <= cur.t0 + 10 ? cur : null }
function headingOf(name, k, n, place) { const { PLAN, S, SPOT } = HEADING_CTX ?? {}; if (!PLAN) return null
  for (let li = k; li >= 0; li--) { const L0 = PLAN.lines[li]; if (L0.place !== place) return null
    for (let si = (li === k ? n - 1 : L0.shots.length - 1); si >= 0; si--) { const bk = L0.shots[si]?.blocking?.[name]; if (!bk) continue
      if (bk.from == null) return null
      const a = resolveMark(S, SPOT, place, bk.from), b = resolveMark(S, SPOT, place, bk.at); if (a.error || b.error) return null
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z; return Math.hypot(dx, dz) > 0.5 ? (Math.atan2(dx, dz) * 180) / Math.PI : null } }
  return null }
/** v3.8 one clock for people: the latest earlier move of this person at this place (from mark -> to mark) with its global
 * start time; a move that hasn't arrived yet keeps going in later shots (it was cut short at the shot's end and the next
 * shot put them at the end mark: a jump). */
function moveOf(name, k, n, place) { const { PLAN, S, SPOT } = HEADING_CTX ?? {}, B = globalThis.BEATS ?? (typeof window !== 'undefined' ? window.BEATS : null); if (!PLAN || !B) return null
  const norm = (w) => String(w ?? '').toLowerCase().replace(/[^a-z0-9']/g, '')
  for (let li = k; li >= 0; li--) { const L0 = PLAN.lines[li]; if (L0.place !== place) return null
    for (let si = (li === k ? n - 1 : L0.shots.length - 1); si >= 0; si--) { const bk = L0.shots[si]?.blocking?.[name]; if (!bk) continue
      if (bk.from == null) return null
      const b = B[li]; let t0 = b?.start ?? 0; if (si > 0) { const cw = norm(L0.cut?.[si - 1]), w = (b?.words ?? []).find((x) => norm(x.word) === cw); if (w) t0 = b.start + w.start }
      return { from: bk.from, at: bk.at, speed: bk.speed ?? 4, t0: t0 + (bk.delay ?? 0) } } }
  return null }
/** v3.8 the pose someone was in before this shot at this place (from the plan): 'sit' means a walk now starts by getting up */
function prevPoseOf(name, k, n, place) { const { PLAN } = HEADING_CTX ?? {}; if (!PLAN) return null
  for (let li = k; li >= 0; li--) { const L0 = PLAN.lines[li]; if (L0.place !== place) return null
    for (let si = (li === k ? n - 1 : L0.shots.length - 1); si >= 0; si--) { const bk = L0.shots[si]?.blocking?.[name]; if (bk) return bk.pose ?? 'stand' } }
  return null }
export function partnerOf(sh, name, how = []) {
  const who = (sh.people ?? []).map((q) => q.name), talk = sh.talk, subj = sh.cam?.who, me = (sh.people ?? []).find((q) => q.name === name)
  if (!who.includes(name) || who.length < 2) return null
  // v3.8 a hug (an act whose pose or sequence says hug / embrace / squeeze): the two face each other fully, whatever facing
  // the story gave (a hug from behind read as a backpack); the camera keeps filming from the open side, so both faces show
  const hugs = (q) => [].concat(q?.author ?? []).some((a) => /hug|embrace|squeez/i.test(`${a?.pose ?? ''} ${a?.seq ?? ''} ${a?.gesture ?? ''}`)) || /hug/.test(q?.act ?? '')
  const hugger = (sh.people ?? []).find(hugs)
  if (hugger) { if (hugger.name === name) { const to = who.find((x) => x !== name && (sh.cam?.who === x || true)); return to ? { to, turn: 180, hug: true } : null } return { to: hugger.name, turn: 180, hug: true } }
  // the storyboard decides (engine rule): a line whose picture is a face (reaction, result, hold) or a close / face frame keeps
  // every face straight to the camera; only shots about two people together turn them toward each other, and never further
  // than keeps the face readable (30 degrees; 20 in a medium)
  if (how.some((h) => ['reaction', 'result', 'hold', 'insert', 'empty', 'establish'].includes(h)) || ['close', 'face'].includes(sh.cam?.frame)) return null
  const lim = sh.cam?.frame === 'wide' ? 30 : 20
  if (talk && who.includes(talk)) { if (name !== talk) return { to: talk, turn: lim }; const to = subj && subj !== talk && who.includes(subj) ? subj : who.find((x) => x !== talk); return to ? { to, turn: lim } : null }
  for (const a of [].concat(me?.author ?? [])) if (typeof a?.look === 'string' && a.look !== name && who.includes(a.look)) return { to: a.look, turn: lim }
  if (who.length === 2 && how.some((h) => ['sightline', 'action', 'cause', 'whole', 'payoff'].includes(h))) return { to: who.find((x) => x !== name), turn: Math.min(lim, 15) }   // two people sharing a moment: a little toward each other
  return null
}
export function director(PLAN) {
  const SPOT = JSON.parse(JSON.stringify(PLAN.spot))
  HEADING_CTX = { PLAN, SPOT, S: null }
  // where each person stands in a place: side by side, facing the camera (slot 0 in the middle)
  // blocking: where everyone stands, decided once per place and group size, on clear floor before anyone is filmed.
  // The planned row first; the same row shifted round the spot; a gentle arc; last, the nearest clear floor for each one.
  // (No person is ever moved out of a desk afterwards, so the camera always aims at where people really are.)
  const LAYOUT = new Map(); let SCENE = null
  const row = (s, n) => { const gap = n >= 4 ? 5.8 : 4.8; return [...Array(n).keys()].map((k) => [s.x + (k - (n - 1) / 2) * gap, s.z]) }   // a big group stands wider: arms out never touch
  const layout = (place, n) => { const key = place + '|' + n; if (LAYOUT.has(key)) return LAYOUT.get(key); const s = SPOT[place], y = s.y ?? 0, base = row(s, n)
    let out = base
    if (SCENE) { const ok = (pts) => pts.every(([x, z]) => fits(SCENE, x, y, z, 1.08)) && pts.every(([x, z], i) => pts.every(([x2, z2], j) => i === j || Math.hypot(x - x2, z - z2) > 3.6))
      if (!ok(base)) { let found = null
        for (let r = 1; r <= 10 && !found; r += 1) for (let k = 0; k < 12 && !found; k++) { const a = (k / 12) * Math.PI * 2, dx = Math.cos(a) * r, dz = Math.sin(a) * r, pts = base.map(([x, z]) => [x + dx, z + dz]); if (ok(pts)) found = pts }   // the row, moved
        if (!found) for (const R of [7, 9, 12]) { const pts = [...Array(n).keys()].map((k) => { const a = ((k - (n - 1) / 2) * 0.55) / Math.max(1, n / 3); return [s.x + Math.sin(a) * R, s.z - R + Math.cos(a) * R] }); if (ok(pts)) { found = pts; break } }   // a gentle arc
        if (!found) { const used = []; found = base.map(([x, z]) => { const [nx, nz] = clearSpot(SCENE, x, y, z, 1.08); used.push([nx, nz]); return [nx, nz] }) }   // last: each one's nearest clear floor
        out = found } }
    const res = out.map(([x, z]) => [x, y, z]); if (SCENE) LAYOUT.set(key, res); return res }
  const at = (place, slot, n) => layout(place, n)[slot]
  // continuity (v3.8): a person's spot in a place is theirs for the whole visit: chosen the first time they stand there
  // (from the planned row), then kept in every later shot and line at that place, whoever else comes or goes. A newcomer
  // takes the planned spot nearest theirs that nobody holds (at least 4.4 studs from everyone).
  // the staging pass (v3.8): every place has ONE cast order, left to right as the audience sees it, for the whole video
  // (the references lock screen sides per place: 10/10, 9/9, 27/27 two-shots). From the place's "blocking" in story.json,
  // else the order people first appear there. Everyone keeps their mark in that order, whoever else is in a line.
  const ROSTER = (() => { const R = {}; for (const L of PLAN.lines ?? []) { const r = (R[L.place] ??= [...(PLAN.blocking?.[L.place] ?? [])]); for (const sh of L.shots ?? []) for (const q of sh.people ?? []) if (!r.includes(q.name)) r.push(q.name) } return R })()
  const spotOf = (place, name, slot, n) => { const r = ROSTER[place]; if (!r || !r.includes(name)) return at(place, slot, n); return at(place, r.indexOf(name), r.length) }
  // the 180-degree line of each place: through its spot, along the cast row; the audience side is where the row faces
  const lineOf = (place) => { const s0 = SPOT[place], a = (TURN(place) * Math.PI) / 180; return { p: [s0.x, s0.z], n: [Math.sin(a), Math.cos(a)] } }
  const TURN = (place) => SPOT[place].turn ?? 0
  // arriving somewhere: a high, wide view of the whole place
  const establish = (d, place, who = []) => { const s0 = SPOT[place], vis0 = who.filter((c) => c?.root.visible), far = vis0.length > 1 && Math.max(...vis0.map((c) => Math.hypot(c.root.position.x - vis0[0].root.position.x, c.root.position.z - vis0[0].root.position.z))) > 10, vis = far ? [vis0[0]] : vis0   /* people too far apart for one upright picture (one by the door, one on the sofa): the shot is on the first of them, the one it is about */, s = vis.length ? { ...s0, x: vis.reduce((a, c) => a + c.root.position.x, 0) / vis.length, z: vis.reduce((a, c) => a + c.root.position.z, 0) / vis.length } : s0, k = s.turn ? -1 : 1;   /* aimed at where the people really are (the cook at the stove, not the room's middle) */ const deep = vis.length ? Math.max(0, ...vis.map((c) => (c.root.position.z - s.z) * k)) : 0;   /* how far the nearest of them stands toward the camera from their middle: the camera backs off by that much, so everyone planned is in front of the lens (someone by the door, someone on the sofa) */ if (s.building) return d.cam([s.x + 7 * k, (s.y ?? 0) + 7.6, s.z + (11 + deep) * k], [s.x, (s.y ?? 0) + 2.5, s.z - 3 * k], 56); d.cam(s.outside ? [s.x + 14 * k, 11, s.z + (30 + deep) * k] : [s.x + 6 * k, 7.5, s.z + (17 + deep) * k], [s.x, 2, s.z - 2 * k], 52) }
  // a shot of several people: the camera frames all of them, from a three-quarter angle that changes shot to shot
  const group = (d, place, slots, n, frame) => { const pts = slots.map((sl) => at(place, sl, n)), xs = pts.map((p) => p[0]), zs = pts.map((p) => p[2]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)), z = zs.reduce((a, b) => a + b, 0) / zs.length   // aimed at where they really stand
    const back = (12.5 + span * 1.35 + (frame === 'wide' ? 7 : 0)) * Math.max(1, d.groupScale ?? 1),   /* room for both bodies in an upright picture: a big or wide character was cut by the frame edge and filled it */ h = frame === 'low' ? 1.2 : frame === 'wide' ? 6.5 : 3.4, g0 = [0.5, -0.45, 0.3, -0.6][(d.n + slots.length + Math.round(Math.abs(z))) % 4], t0 = SPOT[place].turn ? Math.PI : 0
    d.cam([cx + Math.sin(g0 + t0) * back, h, z + Math.cos(g0 + t0) * back], [cx, 2.6, z], 48) }

  // a thing built from the story's parts: balls, boxes, sticks and cones stacked from the ground up, in the blocky style
  // a thing built from the story's parts. Each part: { shape: ball|egg|box|stick|cone|wedge, color, size, w/h/d, length,
  // at: [x, y, z] (studs, from the thing's base centre; +z is its front), turn: [x, y, z] degrees }. Parts without "at" stack
  // from the ground up. In the blocky style: matte plastic, the game's shapes.
  const buildParts = (parts) => { const g = new T.Group(); let y = 0
    for (const p of [].concat(parts ?? [])) { const sz = p.size ?? 1, col = new T.MeshStandardMaterial({ color: p.color ?? '#d8322c', roughness: 0.45 }), sh = String(p.shape ?? 'box')
      const geo = sh === 'ball' ? new T.SphereGeometry(sz / 2, 20, 16) : sh === 'egg' ? new T.SphereGeometry(sz / 2, 20, 16) : sh === 'stick' ? new T.CylinderGeometry(p.length ? 0.035 : 0.08 * sz + 0.05, p.length ? 0.035 : 0.08 * sz + 0.05, p.length ?? sz * 2, 6) : sh === 'cone' ? new T.ConeGeometry(sz / 2, sz, 14) : sh === 'wedge' ? new T.ConeGeometry(sz / 2, sz, 4) : new T.BoxGeometry(p.w ?? sz, p.h ?? sz, p.d ?? sz)
      const m = new T.Mesh(geo, col); m.castShadow = true; if (sh === 'egg') m.scale.set(p.w ?? 1, p.h ?? 0.8, p.d ?? 1.25)
      geo.computeBoundingBox(); const h = (geo.boundingBox.max.y - geo.boundingBox.min.y) * m.scale.y
      if (p.at) m.position.set(p.at[0] ?? 0, p.at[1] ?? 0, p.at[2] ?? 0); else { m.position.y = y + h / 2; y += h }
      if (p.turn) m.rotation.set(...p.turn.map((v) => (v * Math.PI) / 180)); g.add(m) }
    return g }
  const THINGS = new Map()
  const SPOTS = new Map()   // where a placed thing (fire, a model on the ground) first stood: it stays there
  // a person's moves through the shot: the planned one, then the follow-ups one after another with a short breath between
  // (each the length its emote takes), so a talker keeps talking with their hands and a listener keeps reacting
  const chainAct = (d, c, p) => { const list = [p.act, ...(p.chain ?? [])]; let at = d.t0 + (p.actDelay ?? 0); const now = d.t0 + d.u
    for (let i = 0; i < 12; i++) { const name = list[i % list.length], dur = EMOTES[name]?.dur ?? 1.4; if (now < at + dur || i === 11) { d.emote(c, name, at); return } at += dur + 0.25 + ((i * 37 + c.name.length * 11) % 5) * 0.08 } }
  // the fist: the bottom of the arm's own shape (a Classic arm ends 1 unit down; a guessed length put held things an arm past the hand)
  const handAt = (arm) => { const g = arm.geometry; if (g && !g.boundingBox) g.computeBoundingBox(); return new T.Vector3(0, g?.boundingBox ? g.boundingBox.min.y + 0.15 : -1, 0) }
  const placeThing = (d, S, env, place, sh, t, main) => { const c = S.people[t.owner ?? main]; if (t.hold && !c?.root.visible) return
    if (t.opts?.gone) { const g0 = THINGS.get(t.word); if (g0) g0.visible = false; return }   // v3.8 ledger: gone from the shot the story says so; the plan carries it on every later shot of the place (no memory between frames: a frame depends only on its time)
    if (t.opts?.at === 'table' && c?.seat?.table) {   // v3.8: on the tabletop in front of its owner (a plate, a bowl of stew)
      const tb = new T.Box3().setFromObject(c.seat.table), fwd = new T.Vector3(Math.sin(c.root.rotation.y), 0, Math.cos(c.root.rotation.y)), p0 = c.root.position.clone().addScaledVector(fwd, 2.2); if (t.kind === 'prop') { d.prop(t.name, { pos: [p0.x, tb.max.y + 0.02, p0.z], key: t.word, ...(t.opts?.size ? { size: t.opts.size } : {}) }); return }   /* a built-in prop (a trophy, a medal, a cup): drawn on the tabletop (it has no parts to build: it was invisible) */
      let g = THINGS.get(t.word); if (!g) { g = t.kind === 'model' ? model(t.id) : buildParts(t.parts); g.userData.carried = true; g.userData.storyThing = t.word; env.scene.add(g); THINGS.set(t.word, g) }
      g.scale.setScalar(1); const bb = new T.Box3().setFromObject(g).getSize(new T.Vector3()), big = Math.max(bb.x, bb.y, bb.z) || 1; if (big > 1.6) g.scale.setScalar(1.6 / big); g.updateMatrixWorld(true); const b2 = new T.Box3().setFromObject(g); g.position.set(p0.x, g.position.y + tb.max.y - b2.min.y + 0.02, p0.z); g.visible = true; return }
    let side = SPOTS.get(`${place}:${t.word}`); if (!side && !c && t.opts?.at === 'wall') side = [SPOT[place].x, SPOT[place].y ?? 0, SPOT[place].z]   /* a thing on the wall needs nobody to hold it */
    if (!side) { if (!c) return; const p = c.root.position, f0 = c.root.rotation.y; side = t.kind === 'vehicle' ? [p.x - Math.sin(f0) * 9 + Math.cos(f0) * 4, p.y, p.z - Math.cos(f0) * 9 - Math.sin(f0) * 4]   /* a vehicle the story names parks behind them, a little to one side: in the background of their shot, clear of their body */ : [p.x + Math.cos(f0) * 5 - Math.sin(f0) * 2.5, p.y, p.z - Math.sin(f0) * 5 - Math.cos(f0) * 2.5]; SPOTS.set(`${place}:${t.word}`, side) }
    const f = c?.root.rotation.y ?? 0
    if (t.kind === 'fx') { loopFx(env.scene, t.fx, env.globalT, [side[0], side[1] + 0.3, side[2]], { size: t.fx === 'fire' ? 2.6 : 1.6, n: t.fx === 'fire' ? 34 : 12 })
      if (t.fx === 'fire') { let logs = THINGS.get(t.word + ':logs'); if (!logs) { logs = new T.Group(); for (let k = 0; k < 4; k++) { const l = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 2.6, 8), new T.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.9 })); l.rotation.z = Math.PI / 2; l.rotation.y = (k / 4) * Math.PI; l.position.y = 0.3 + (k % 2) * 0.3; l.castShadow = true; logs.add(l) } const glow = new T.PointLight('#ff8a3a', 18, 14, 1.6); glow.position.y = 1.6; logs.add(glow); logs.userData.carried = true; env.scene.add(logs); THINGS.set(t.word + ':logs', logs) } logs.visible = true; logs.position.set(...side) }   // a real fire: logs, flames, a warm light on everything near
      return }
    if (t.kind === 'custom') { const mod = S.custom?.[t.file]; if (!mod) return; const since = (S.since ??= {}), k = `${place}:${t.word}`;   /* a thing's spot and clock are per place: pizzas raining on the street rain again at the neighbour's door */ if (!(since[k] && env.globalT - since[k].last < 0.1)) since[k] = { at: env.globalT }; const shotTe = Math.max(0, d.u); if (since[k].at === env.globalT && !since[k].seen) since[k].at = env.globalT - shotTe; since[k].seen = true; since[k].last = env.globalT; const te = mod.kind === 'screen' ? shotTe : Math.max(0, env.globalT - since[k].at)   /* a screen lives in its own shot: its clock is the shot's (a shared clock went negative when pieces are drawn out of order: a bubble blew up over the whole picture) */   /* a still (a frame drawn alone) counts from the shot's start, like the video would at least */
      if (mod.kind === 'screen') { (S.screens ??= []).push({ mod, word: t.word, owner: c, te, shotTe, lineT: env.raw, opts: t.opts ?? {} }); return }   // lineT: seconds since the line started (runs on across the line's cuts; any frame can be drawn alone)   // drawn over the picture in overlay(), next to its owner
      if (!THINGS.get(t.word)) { let g; try { g = mod.build({ T, parts: buildParts, ...(t.opts ?? {}) }) } catch (e) { throw new Error(`custom/${t.file}.js build(): ${e.message}`) } if (!g?.isObject3D) throw new Error(`custom/${t.file}.js build() must return a three.js object (a Group or Mesh)`); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.tex ??= 'none' } }); g.userData.carried = true; env.scene.add(g); THINGS.set(t.word, g) }
      t = { ...t, kind: 'parts' }; S.after = () => { const g = THINGS.get(t.word); try { mod.update?.(g, { t: env.globalT, te, shotTe, T, ...(t.opts ?? {}), named: (sh.named ?? []).includes(t.word) }) } catch (e) { throw new Error(`custom/${t.file}.js update(): ${e.message}`) } } }
    // v3.8 things that act (a pet, a creature, a ball, a robot): stand at any mark like a person, or move from a mark to a
    // mark during the shot on the route planner, hopping a little; a custom component gets "moving" and "heading" to animate
    // its own legs. "at": [x, z] | "<piece>:<side>" | "center"; "from" + "to" (+ "speed": sneak | walk | run | fly)
    const isMark = (m) => Array.isArray(m) || m === 'center' || (typeof m === 'string' && /:(front|back|left|right|[a-d])$/.test(m))
    if ((t.opts?.to != null && isMark(t.opts.to)) || isMark(t.opts?.at)) {   // a mark, never a value like a clock's "to": "12:00"
      const g = THINGS.get(t.word) ?? (() => { const g0 = t.kind === 'vehicle' ? vehicle(t.vk) : t.kind === 'model' ? model(t.id) : t.kind === 'prop' ? null : buildParts(t.parts); if (!g0) return null; g0.userData.carried = true; g0.userData.storyThing = t.word; if (t.kind === 'vehicle') { g0.userData.storyDrive = true; addDriver(g0, 'dad', 'storydriver-' + t.word, 77) } env.scene.add(g0); THINGS.set(t.word, g0); return g0 })()   /* v3.8: a story vehicle that moves is the real vehicle, with a driver (it was built from empty parts: invisible) */
      if (g) { const SZ = Number(t.opts?.size) || 0, HT = Number(t.opts?.height) || 0, fk = `actor:${SZ}:${HT}`; if (g.userData.fit !== fk) { g.userData.fit = fk; g.scale.setScalar(1); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true); const sz = new T.Box3().setFromObject(g).getSize(new T.Vector3()); if (HT) g.scale.setScalar(HT / Math.max(0.01, sz.y)); else if (SZ) g.scale.setScalar(SZ); g.userData.restSize = sz.clone().multiplyScalar(g.scale.x) } }   // its size at rest (the lens frames by this, not by legs and tails mid-stride)
      let m1 = resolveMark(S, SPOT, place, isMark(t.opts.to) ? t.opts.to : t.opts.at); if (m1.error) { (S.framing ??= []).push(`DIRECT: "${t.word}" at ${JSON.stringify(t.opts.to ?? t.opts.at)}: ${m1.error}`); return }
      let p = m1.pos.clone(), yaw = Math.atan2(m1.face.x - m1.pos.x, m1.face.z - m1.pos.z), moving = false; if (g) { g.userData.spin = 0; g.userData.path = null }   // set fresh every frame (a frame depends only on its time)
      let drive = null
      if (t.kind === 'vehicle') { const DR = drivesOf(PLAN), now = env.globalT; drive = trackAt(DR, t.word, place, now)   /* v3.8 one track: listed standing "at" a spot while it is still driving or braking there, it follows its track (no jump to the spot) */
        if (!drive && t.opts.from != null && !(sh.named ?? []).includes(t.word)) { if (g) g.visible = false; return } }   // a car that drove through has gone on; never parked in the road
      if (drive) { t = { ...t, opts: { ...t.opts, from: drive.from, to: drive.to, speed: drive.speed ?? t.opts.speed } }; const mm = resolveMark(S, SPOT, place, drive.to); if (!mm.error) m1 = mm }   // its track's end, whatever spot the shot lists
      if (isMark(t.opts.to) && t.opts.from != null && ((sh.named ?? []).includes(t.word) || drive)) { const m0 = resolveMark(S, SPOT, place, t.opts.from); if (!m0.error) { const isCar = t.kind === 'vehicle' || /car|truck|bus|van|taxi|limo|suv|pickup|convertible|ambulance|camper|wedge|vehicle|police|jeep|lorry/i.test(`${t.id ?? ''} ${t.word}`), sp0 = t.opts.speed ?? (isCar ? 'drive' : 'walk'), spd = (isCar ? DRIVE_SPD[sp0] : null) ?? { sneak: 2, walk: 4, run: 9, drive: 14, fly: 7, roll: 6, throw: 11, kick: 16 }[sp0] ?? 4, air = isCar ? (Number(t.opts.arc) || 0) >= 1 : ['kick', 'throw', 'fly'].includes(sp0) || t.opts.arc != null,   /* a vehicle only leaves the road for a real jump (arc of 1 or more) */ rolls = sp0 === 'roll' || sp0 === 'kick' || sp0 === 'throw'
          // a kick, a throw or a flight goes straight through the air on an arc; a walk or a roll follows the route round the furniture
          // v3.8 engine rule: a vehicle driven on a street keeps to the road. It drives in the lane for its direction (right-hand,
          // like the traffic), along the street, never across the pavement, the grass or the parking spots, and the traffic in
          // that lane sits the shot out, so nothing drives through it. Its marks give where it starts and stops along the street.
          let laneRoute = null
          if (!air && isCar && S.C && SPOT[place]?.city) {
            const dir = Math.sign(m1.pos.x - m0.pos.x) || 1, bb = g ? new T.Box3().setFromObject(g) : null, half = bb && !bb.isEmpty() ? Math.min(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2 : 3
            const lz = S.C.root.position.z + dir * Math.max(4, half + 0.8); laneRoute = [[m0.pos.x, lz], [m1.pos.x, lz]]; (globalThis.FK_STORY_LANES ??= new Set()).add(dir) }
          const route = laneRoute ?? (air ? [[m0.pos.x, m0.pos.z], [m1.pos.x, m1.pos.z]] : navPath(env.scene, m0.pos.x, m0.pos.z, m1.pos.x, m1.pos.z, 0.6, m1.pos.y)), dist = drive ? driveDist({ ...drive, speed: drive.speed ?? sp0, stops: false }, env.globalT - drive.t0, 0) : spd * Math.max(0, d.u - (Number(t.opts.after) || 0)), q = drive && laneRoute ? (() => { const [a0, a1] = laneRoute, L0 = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1, ux = (a1[0] - a0[0]) / L0, uz = (a1[1] - a0[1]) / L0; const dd = driveDist({ ...drive, speed: drive.speed ?? sp0 }, env.globalT - drive.t0, L0); return { x: a0[0] + ux * dd, z: a0[1] + uz * dd, yaw: Math.atan2(ux, uz), done: drive.stops && !drive.cont && dd >= L0 - 0.01 } })()   /* a stopping drive slows over its last 4 studs and stays at its mark */ : along(route, dist)   /* on the one clock: before its shot it is still coming up the road, after it drives on (never stops) */
          const total = route.reduce((a, r, k) => (k ? a + Math.hypot(r[0] - route[k - 1][0], r[1] - route[k - 1][1]) : 0), 0) || 1, f = Math.min(1, dist / total)
          p = new T.Vector3(q.x, m1.pos.y, q.z); yaw = q.yaw; moving = !q.done; if (g) { g.userData.path = [m0.pos.clone(), m1.pos.clone()]; g.userData.comesFrom = isCar ? new T.Vector3(route[0][0], m1.pos.y, route[0][1]) : null }   // a shot about this thing holds still and frames the whole trip
          if (air) p.y += (Number(t.opts.arc) || (sp0 === 'kick' ? 4 : sp0 === 'throw' ? 3 : 2.5)) * 4 * f * (1 - f)   // up and down again: lands where "to" is
          else if (moving && !rolls && !isCar) p.y += Math.abs(Math.sin(d.u * 11)) * 0.25   // a little hop: a pet trotting (v3.8: never a vehicle: a driving van bounced up and down, the jumping car)
          g.userData.spin = rolls ? Math.min(dist, total) / 0.6 : 0 } }   // a ball turns over as it travels (radius about 0.6)
      if (!g) { if (t.kind === 'prop') d.prop(t.name, { pos: [p.x, p.y, p.z], key: t.word, ...(t.opts?.size ? { size: t.opts.size } : {}) }); return }   // a built-in prop (a ball) travels the same route
      if (typeof t.opts.facing === 'string' && S.people[t.opts.facing]) { const o = S.people[t.opts.facing].root.position; if (!moving) yaw = Math.atan2(o.x - p.x, o.z - p.z) } else if (t.opts.facing === 'camera') yaw = ((SPOT[place].turn ?? 0) * Math.PI) / 180
      g.updateMatrixWorld(true); const b2 = new T.Box3().setFromObject(g); g.position.set(p.x, g.position.y + p.y - b2.min.y, p.z); g.rotation.order = 'YXZ'; g.rotation.set(g.userData.spin || 0, yaw, 0); g.visible = true
      if (g.userData.driver) { g.updateMatrixWorld(true); seatDriver(d, g) }   // a story vehicle's driver sits in it, placed with the vehicle
      g.userData.moving = moving; g.userData.heading = yaw; if (S.after) { S.after(); S.after = null } return }
    if (typeof t.opts?.at === 'string' && !['wall', 'table', 'front', 'side'].includes(t.opts.at)) {   // v3.8: ON a piece of furniture ("at": "bed", "sofa:2", "counter", "dining"): resting on its top (a seat's cushion), nobody needs to hold it
      const m = resolveMark(S, SPOT, place, t.opts.at); if (m.error || !m.piece) { (S.framing ??= []).push(`DIRECT: "${t.word}" at "${t.opts.at}": ${m.error ?? 'not a piece of this room'}`); return }
      m.piece.updateMatrixWorld(true); const pb = new T.Box3().setFromObject(m.piece), top = (m.seat === 'piece' ? seatTop(m.piece) : null) ?? pb.max.y, c0 = pb.getCenter(new T.Vector3()), px = m.seat === 'piece' ? m.pos.x : c0.x, pz = m.seat === 'piece' ? m.pos.z : c0.z
      if (t.kind === 'prop') { d.prop(t.name, { pos: [px, top + 0.02, pz], key: t.word, ...(t.opts?.size ? { size: t.opts.size } : {}) }); if (S.after) { S.after(); S.after = null } return }
      const g = THINGS.get(t.word) ?? (() => { const g0 = t.kind === 'model' ? model(t.id) : buildParts(t.parts); g0.userData.carried = true; g0.userData.storyThing = t.word; env.scene.add(g0); THINGS.set(t.word, g0); return g0 })()
      g.rotation.set(0, (SPOT[place].turn ?? 0) * Math.PI / 180, 0); g.scale.setScalar(1); g.position.set(0, 0, 0); g.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(g), sz = bb.getSize(new T.Vector3()), big = Math.max(sz.x, sz.y, sz.z) || 1; if (big > 2) g.scale.setScalar(2 / big); g.updateMatrixWorld(true)
      const b2 = new T.Box3().setFromObject(g); g.position.set(px, top - b2.min.y + 0.02, pz); g.visible = true; g.userData.fit = 'piece'; if (S.after) { S.after(); S.after = null } return }
    if (t.opts?.at === 'wall') {   // v3.8: on the back wall of the place's room, facing in, above the furniture (a clock, a sign, a picture)
      const g = THINGS.get(t.word) ?? (() => { const g0 = t.kind === 'model' ? model(t.id) : buildParts(t.parts); g0.userData.carried = true; g0.userData.storyThing = t.word; env.scene.add(g0); THINGS.set(t.word, g0); return g0 })()
      const rr = roomOf(S, SPOT, place), q = SPOT[place]; let p, ry
      if (rr?.R) { const R = rr.R; rr.B.root.updateMatrixWorld(true); ry = rr.B.root.rotation.y
        // the first spot along the back wall with solid wall behind it (never over a window or a doorway); fixed per place
        const key = `${place}:wall:${t.word}`; p = SPOTS.get(key)
        if (!p) { const g0 = g.visible; g.visible = false; const rc = new T.Raycaster(), W = R.x1 - R.x0; let best = null
          const gb = new T.Box3().setFromObject(g).getSize(new T.Vector3()), rad = Math.max(gb.x, gb.y) / 2 + 0.6   // the thing's whole footprint, with a margin
          const spots = []; for (const hy of [8.6, 9.4]) for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88]) spots.push([f, hy])
          for (const [f, hy] of spots) { const at = rr.B.root.localToWorld(new T.Vector3(R.x0 + W * f, (R.y ?? 0) + hy, R.z0 + 0.9)), back = rr.B.root.localToWorld(new T.Vector3(R.x0 + W * f, (R.y ?? 0) + hy, R.z0 - 2)).sub(at).normalize()
            let solid = true; for (const [dx, dy] of [[0, 0], [-rad, 0], [rad, 0], [0, -rad], [0, rad], [-rad * 0.7, -rad * 0.7], [rad * 0.7, -rad * 0.7], [-rad * 0.7, rad * 0.7], [rad * 0.7, rad * 0.7]]) { const o = at.clone().add(new T.Vector3(dx, dy, 0).applyAxisAngle(new T.Vector3(0, 1, 0), ry)).addScaledVector(back, -0.5); rc.set(o, back); rc.far = 3; const h = rc.intersectObject(env.scene, true).find((x) => x.object.visible && !x.object.userData.castRoot); const m = h && [].concat(h.object.material)[0]; if (!h || h.object.userData.wallDeco || m?.transparent || (m?.opacity ?? 1) < 1) { solid = false; break } }
            if (solid) { best = at; break } }
          p = best ?? rr.B.root.localToWorld(new T.Vector3((R.x0 + R.x1) / 2, (R.y ?? 0) + 8.6, R.z0 + 0.9)); SPOTS.set(key, p); g.visible = g0 } }
      else { p = new T.Vector3(q.x, (q.y ?? 0) + 6, q.z); ry = ((q.turn ?? 0) * Math.PI) / 180 }
      g.position.copy(p); g.rotation.set(0, ry, 0); g.visible = true; g.userData.storyThing ??= t.word; if (S.after) { S.after(); S.after = null } return }   // (a custom thing animates itself now: the clock's hands)
    if (t.kind === 'prop') { if (t.hold) d.prop(t.name, { on: c, at: 'hand', key: t.word, ...(t.opts?.size ? { size: t.opts.size } : {}) }); else { const p0 = c?.root.position, fr = t.opts?.at === 'front' && p0 ? [p0.x + Math.sin(f) * 2.6, p0.y, p0.z + Math.cos(f) * 2.6] : side; d.prop(t.name, { pos: fr, key: t.word }) } return }   // "hold": false / "at": "front" work for the built-in props too
    let g = THINGS.get(t.word); if (!g) { g = t.kind === 'vehicle' ? vehicle(t.vk) : t.kind === 'model' ? model(t.id) : buildParts(t.parts); g.userData.carried = t.kind !== 'vehicle'; g.userData.storyThing = t.kind === 'vehicle' ? null : t.word; env.scene.add(g); THINGS.set(t.word, g) }
    g.visible = true; g.userData.shownAt = env.globalT; g.userData.heldNow = !!(t.hold && t.how)
    if (!(t.hold && t.how)) g.rotation.x = 0   // put down: lies the way it was made again
    { const SZ = Number(t.opts?.size) || 0, HT = Number(t.opts?.height) || 0, fk = `${t.hold ? 'held' : 'down'}:${SZ}:${HT}`; if (g.userData.fit !== fk) { g.userData.fit = fk; g.scale.setScalar(1); g.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(g), sz = bb.getSize(new T.Vector3()), big = Math.max(sz.x, sz.y, sz.z) || 1
      const want = t.kind === 'model' && /balloon/.test(t.word) ? 7 : t.hold ? (/balloon/.test(t.word) ? 3.2 : 1.3) : t.kind === 'model' && /^(kk|sty)-/.test(t.id ?? '') && big > 2.2 ? 2.2 : null; if (HT) g.scale.setScalar(HT / Math.max(0.01, sz.y)); else if (want) g.scale.setScalar((want / big) * (SZ || 1)); else if (SZ) g.scale.setScalar(SZ); g.userData.anchorY = /balloon/.test(t.word) ? 0 : null } }   // v3.8: "size" scales it (x2 = twice as big), "height" sets its height in studs (a flag as tall as a tower): the story decides, the caps only guard the default   // the size rule for things: in a hand at most 1.3 studs (a head is 1.2: a held thing never hides the face), standing at most 2.2; worked out again when it goes from the table to a hand   // held things at hand size; balloons float about a head above
    const actNow = sh.people.find((q) => q.name === (t.owner ?? main))?.act, inHands = typeof t.opts?.hold === 'string' ? true : t.how === 'lift' ? actNow === 'lift' : t.how === 'carry' ? actNow === 'carry' : true   /* directed "hold": "hug" | "lift": held for the whole shot */   // lifted or carried only while they lift or carry: in the next shot it stands on the ground beside them, not in front of their face
    if (t.hold && t.how && inHands && c?.root.visible) { const fixHeld = () => { c.root.updateMatrixWorld(true); let aR = c.mirror ? c.parts.armL : c.parts.armR, aL = c.mirror ? c.parts.armR : c.parts.armL, tipR = aR.localToWorld(handAt(aR)), tipL = aL.localToWorld(handAt(aL)); { const rp = c.root.position, reach = (p) => p.y + 1.4 * Math.hypot(p.x - rp.x, p.z - rp.z); if (reach(tipL) > reach(tipR) + 0.5) { [aR, aL] = [aL, aR]; [tipR, tipL] = [tipL, tipR] } }   /* the working hand holds it: the one raised or reached out (a hit, a hand-over, held up); the lens side only breaks a tie */ const mid = tipR.clone().add(tipL).multiplyScalar(0.5), fw = new T.Vector3(Math.sin(f), 0, Math.cos(f))
      g.rotation.order = 'YXZ'; const tilt = () => (t.how === 'tool' ? 0.5 : t.how === 'up' && g.userData.upright ? -Math.PI / 2 : 0)
      if (!g.userData.fitHeld) { g.userData.fitHeld = true; g.scale.setScalar(1); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true); const b0 = new T.Box3().setFromObject(g).getSize(new T.Vector3()); g.userData.upright = t.opts?.grip !== 'as-built' && b0.y < 0.45 * Math.max(b0.x, b0.z);   /* "grip": "as-built": held the way it was made (a flashlight pointing ahead, a sword) */ g.rotation.set(tilt(), f, 0); g.updateMatrixWorld(true)   /* a flat thing held up (a slipper, a phone, a book, a sign) stands upright facing the camera, not lying flat on the fist */
        const bb = new T.Box3().setFromObject(g), sz = bb.getSize(new T.Vector3()), big = Math.max(sz.x, sz.y, sz.z) || 1, sc = c.root.scale.x, want = (Number(t.opts?.height) || 0) ? Number(t.opts.height) * sc * big / Math.max(0.01, sz.y) : (t.how === 'lift' ? 2.7 : t.how === 'tool' ? 4.0 : t.how === 'carry' ? 2.2 : 1.3) * sc * (Number(t.opts?.size) || 1);   /* "size" / "height" on the thing: the story's own size (a banner, a giant trophy) */   /* held up in one hand: at most a head's size (1.3), never bigger than the face it is shown next to */   /* sized to the person holding it: a kid's watermelon is not wider than the kid */ if (big > want || big < want * 0.5 || t.opts?.size || t.opts?.height) g.scale.setScalar(want / big); g.updateMatrixWorld(true); const b2 = new T.Box3().setFromObject(g); g.userData.heldH = b2.max.y - b2.min.y; g.userData.heldMinY = b2.min.y - g.position.y }
      if (t.how === 'lift') g.position.set(mid.x, Math.max(tipR.y, tipL.y) + 0.1 - g.userData.heldMinY, mid.z)   // over the head, resting on both hands
      else if (t.how === 'carry') g.position.set(mid.x + fw.x * 0.5, mid.y - g.userData.heldH * 0.35 - g.userData.heldMinY, mid.z + fw.z * 0.5)   // in front of the body, in both arms
      else if (t.how === 'tool') { g.position.set(mid.x + fw.x * 0.4, mid.y - g.userData.heldH * 0.5 - g.userData.heldMinY, mid.z + fw.z * 0.4) }   // a shovel or a broom in both hands, moving with them
      else { const hb = new T.Box3().setFromObject(g).getSize(new T.Vector3()), out = Math.max(hb.x, hb.z) / 2 + 0.35 * c.root.scale.x; const fwd = new T.Vector3(Math.sin(f), 0, Math.cos(f)), hb2 = new T.Box3().setFromObject(g).getSize(new T.Vector3()); g.position.set(tipR.x + fwd.x * (hb2.z / 2 + 0.15), tipR.y - g.userData.heldMinY + 0.05, tipR.z + fwd.z * (hb2.z / 2 + 0.15)) }   // just in front of the raised hand, beside the face: in the picture of any close-up, never over the face   // held up in the right hand: in front of the palm, never through the arm
      g.rotation.set(tilt(), f, 0)
      // v3.8 engine rule: a held thing never covers the holder's head (a big cake held up sat inside the face). Overlapping:
      // a lifted thing goes up over the head; anything else moves out in front of the chest and down, until it is clear.
      { const hb = new T.Box3().setFromObject(c.parts.head).expandByScalar(0.08 * c.root.scale.x), fwV = new T.Vector3(Math.sin(f), 0, Math.cos(f))
        const hc = hb.getCenter(new T.Vector3()), near = (gb) => { const gc = gb.getCenter(new T.Vector3()), gs = gb.getSize(new T.Vector3()); return Math.hypot(gc.x - hc.x, gc.z - hc.z) < Math.max(gs.x, gs.z) / 2 + 1.6 * c.root.scale.x }
        for (let k = 0; k < 10; k++) { g.updateMatrixWorld(true); const gb = new T.Box3().setFromObject(g)
          const atFace = gb.max.y > hb.min.y + 0.1 && gb.min.y < hb.max.y - 0.1 && near(gb)   // at face height and close to the face: it hides the face from any camera in front
          if (!gb.intersectsBox(hb) && !atFace) break
          if (t.how === 'lift') g.position.y += hb.max.y - gb.min.y + 0.05   // lifted: right over the head
          else { g.position.y -= gb.max.y - hb.min.y + 0.1; g.position.addScaledVector(fwV, 0.15 * c.root.scale.x) /* anything else: down to the chest, just in front */ } } } }; fixHeld(); (globalThis.FK_AFTERPOSE ??= []).push(fixHeld); if (S.after) { S.after(); S.after = null } return }   // a held custom thing still animates itself
    if (t.hold && !t.how) { if (!c.posed?.armR) c.pose({ armR: /balloon/.test(t.word) ? [100, 10] : [20, 40] }); c.root.updateMatrixWorld(true); const hp = c.parts.armR.localToWorld(handAt(c.parts.armR)), out = new T.Vector3(-Math.cos(f), 0, Math.sin(f)).multiplyScalar(/balloon/.test(t.word) ? 0.1 : 0.9)
      g.position.copy(hp).add(out); if (!/balloon/.test(t.word)) g.position.y -= 0.9; g.rotation.set(0, f, 0) }   // the arm out to the side, the thing at the hand beside the body: never in front of the face   // at the hand, beside the body: never in front of the face
    else if (t.opts?.at === 'front' && c) { const p0 = c.root.position, fr = (sh.things ?? []).filter((q) => q.opts?.at === 'front' && (q.owner ?? main) === (t.owner ?? main)), i0 = Math.max(0, fr.findIndex((q) => q.word === t.word)), lat = (i0 - (fr.length - 1) / 2) * 3.6; g.position.set(p0.x + Math.sin(f) * 2.6 + Math.cos(f) * lat, p0.y, p0.z + Math.cos(f) * 2.6 - Math.sin(f) * lat); g.rotation.set(0, f, 0) }   // several things in front of one person stand side by side, never on top of each other   // "at": "front": on the ground right in front of its person (a hole they dig, a pile they found)
    else { g.position.set(...side); g.rotation.set(0, f + Math.PI, 0) }
    if (S.after) { S.after(); S.after = null } }   // a custom thing animates itself after the engine placed it
  const SC = {
    /** Where a reach target is (world): a person's chest, a story thing, or a piece of the room. */
    locate(nm, place, P, S, bk) { const c = P[nm], mk = bk?.[nm]?.at != null ? resolveMark(S, SPOT, place, bk[nm].at) : null   // a person: where the plan puts them (exact, whatever order people are placed in this frame)
      if (mk && !mk.error && c) { const v = mk.pos.clone(); v.y += (bk[nm].pose === 'sit' ? 2.4 : 3.2) * c.root.scale.x; return v }
      if (c?.root.visible) { const v = c.root.position.clone(); v.y += 3.2 * c.root.scale.x; return v }
      const th = THINGS.get(nm); if (th?.visible !== false && th) { const v = new T.Vector3(); new T.Box3().setFromObject(th).getCenter(v); return v }
      const m = resolveMark(S, SPOT, place, nm); if (m.piece) { const v = new T.Vector3(); new T.Box3().setFromObject(m.piece).getCenter(v); return v } return null },
    async create({ THREE, scene }) {
      globalThis.FK_STYLE = { ...(PLAN.look ?? {}), palette: PLAN.palette, tops: PLAN.tops, rooms: PLAN.roomLook }   // the story's taste (checked by plan-scene)
      if (PLAN.caption) globalThis.FK_CAPTION = PLAN.caption
      setThree(THREE); await loadFonts(); addMoves(PLAN.moves)   // the story's own moves join the built-in ones
      const custom = {}; for (const f of PLAN.custom ?? []) { const m = (await import(new URL(`../../custom/${f}.js`, import.meta.url).href)).default   // the story's own components (custom/<name>.js)
        if (!m || !['thing', 'screen', 'place'].includes(m.kind) || (m.kind === 'screen' ? typeof m.draw !== 'function' : typeof m.build !== 'function')) throw new Error(`custom/${f}.js: export default { kind: 'thing', build({ T, parts }) => Object3D, update?(obj, { t, te }) } or { kind: 'screen', draw(ctx, { W, H, t, te, at }) } or { kind: 'place', build({ T, seed, rng, theme, box, mat }) => Group, sky?: [top, horizon] }`); custom[f] = m }
      const S = { mouth: await loadMouth(), people: {}, custom }
      if (PLAN.roomModels?.length || PLAN.thingModels?.length) await loadModels([...(PLAN.roomModels ?? []), ...(PLAN.thingModels ?? [])])
      // every outdoor world of the story, each built procedurally from the story's seed, 4000 studs apart, lit only while filmed
      S.W = []; S.Ls = []
      for (const [i, q] of (PLAN.worlds ?? []).entries()) {
        const cm = custom[q.kind]?.kind === 'place' ? custom[q.kind] : null, w = cm ? customWorld(cm, { seed: PLAN.seed + i * 101, theme: q.theme, name: q.kind }) : world({ kind: q.kind, theme: q.theme, seed: PLAN.seed + i * 101, variant: q.variant }); w.root.position.x = q.ox; w.root.userData.env = { at: [q.ox, 0, 0], night: q.night, fog: w.fog }; scene.add(w.root); w.root.updateMatrixWorld(true); if (i === 0) scene.fog = w.fog
        const spots = Object.values(SPOT).filter((s) => s.wi === i)
        for (const o of [...w.root.children]) if (o.userData.vehicle && spots.some((s) => Math.abs(o.position.x + q.ox - s.x) < 12 && Math.abs(o.position.z - s.z) < 12)) w.root.remove(o)
        for (const o of [...w.root.children]) { if (o.userData.terrain || o.userData.skyDome || o.isLight) continue; const b = new T.Box3().setFromObject(o), sz = b.getSize(new T.Vector3()); if (!isFinite(sz.x) || sz.x > 12 || sz.z > 12 || b.max.y < 0.3) continue; if (spots.some((s) => b.max.x > s.x - 18 && b.min.x < s.x + 18 && b.max.z > s.z - 8 && b.min.z < s.z + 9)) w.root.remove(o) }
        const L = life(w, { people: cm ? (cm.people ?? 0) : PLAN.life?.people ?? (q.night ? 2 : 6), cars: cm ? 0 : PLAN.life?.cars ?? 2, seed: PLAN.seed + i, stage: spots.map((s) => [s.x, s.z, 14]) }); scene.add(L.root); S.Ls.push(L); S.W.push(w) }
      S.L = { people: S.Ls.flatMap((l) => l.people), step: (t) => S.Ls.forEach((l) => l.step(t)) }; S.mood = S.W[0]?.mood ?? null
      for (const [i, r] of (PLAN.rooms ?? []).entries()) scene.add(indoor({ kind: r.kind, at: [r.x, 0, 0], seed: PLAN.seed + 7 * i }))
      // the story's buildings: on one town street when the story uses the street, else each standing on its own
      S.B = {}
      globalThis.FK_DIRECTED = PLAN.directed === true
      registerAnim(PLAN.anim ?? {})   // the agent's own gestures, loops and sequences (the shared library + this story)
      globalThis.FK_ROOM_WANT = PLAN.roomWant ?? null   // v3.8: the pieces the agent asked for, per room kind (places[].pieces)
      if (PLAN.street) { S.C = metro({ seed: PLAN.seed, need: PLAN.buildings, at: [-4000, 0, 0], ...(PLAN.street.night ? { theme: 'night' } : {}) }); S.C.root.userData.env = { at: [-4000, 0, 0], night: !!PLAN.street.night }; scene.add(S.C.root); for (const t of PLAN.buildings) S.B[t] = S.C.b(t) }
      else PLAN.buildings.forEach((t, i) => { S.B[t] = building({ type: t, seed: PLAN.seed + i * 13, at: [900 + i * 1200, 0, 0] }); scene.add(S.B[t].root); S.B[t].root.userData.env = { at: [900 + i * 1200, 0, 0] } })
      for (const q of Object.values(SPOT)) if (q.city) { const street = q.city === 'street', road = !street && q.view === 'road', p = road ? S.C.stage(q.city) : S.C.spot(q.city), side = Math.sign(p[2] - S.C.root.position.z) || 1; Object.assign(q, { x: p[0], y: p[1], z: p[2], turn: road ? (side > 0 ? 0 : 180) : (!street && p[2] > 1 ? 180 : 0) }) }   // the default: at the building's door, the building behind the people (its door, step and windows in the shot); a place with "view": "road" stands by the kerb instead, the camera on the building side, the road and its traffic behind the people   // v3.8: the camera side is the building side: "facing camera" faces the house or shop and the road, traffic and walkers are behind the people; [x, z] marks: +z toward the building (its door about z = 8), -z toward the kerb (about z = -2)
      for (const q of Object.values(SPOT)) if (q.building) { const B = S.B[q.building], p = B.spot(q.room) ?? B.spot(B.rooms[0].name); Object.assign(q, { x: p[0], y: p[1], z: p[2] }) }
      globalThis.FK_WORLDMAP = () => worldMap(S, SPOT)   // node render.mjs world: what the engine built, for the agent to direct on
      if (PLAN.cast.some((c) => c.rbxHair)) await loadHairs(PLAN.cast.map((c) => c.rbxHair).filter(Boolean))   // v3.8: real Roblox hair for outfits that come bald
      for (const [i, c] of PLAN.cast.entries()) { const { preset: _p, why: _w, logo: _l, logoFile: _f, ...look } = c.look ?? {}
        const ch = c.outfit ? Classic({ ...(await rbxLook('outfits/' + c.outfit, c.name)), ...(look.hair ? { hair: look.hair } : {}), ...(c.rbxHair ? { hair: { style: 'none' } } : {}),   /* a Roblox hair replaces the outfit's own (never two hairdos) */ ...(look.face ? { face: look.face } : {}), name: c.name })   /* hair or face from the cast entry's look go on top (some outfits come bald) */   // one of the saved Roblox outfits (outfits/<id>: outfit.json + shirt/pants templates), worn 1:1
          : Classic(castOf(c.preset ?? 'kid', { name: c.name, seed: PLAN.seed + 17 + i * 13, ...look, ...(look.skin ? { skinKeep: true } : {}) })); scene.add(ch.root); S.people[c.name] = ch; if (c.rbxHair) attachHair(ch, c.rbxHair); if (PLAN.actingOf?.[c.name]) ch.acting = PLAN.actingOf[c.name]; ch.style = styleOf(PLAN.actingOf?.[c.name]?.style)   /* how this character walks, stands and leads (style.js) */   // a saved or inline look wins over the preset and the video's seed
        if (c.logo) { const tx = await new T.TextureLoader().loadAsync('/' + c.logo.file); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; const ar = tx.image.width / tx.image.height, sz = c.logo.size, w = ar >= 1 ? sz : sz * ar, h = ar >= 1 ? sz / ar : sz
          const torso = ch.parts.torso, td = torso.geometry.parameters?.depth ?? 1, m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tx, transparent: true, alphaTest: 0.05, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }))
          m.position.set(0, c.logo.y, td / 2 + 0.03); m.userData.tex = 'none'; m.userData.logo = true; torso.add(m) } }   // the brand logo printed on the chest
      { const ids = assignIdentities(PLAN.cast.map((c) => ({ name: c.name, face: c.faceId, style: PLAN.actingOf?.[c.name]?.style, role: c.role, personality: c.personality })), PLAN.faceSeed ?? PLAN.seed)   // v3.8: one face identity per character for the whole video
        for (const [nm, id] of Object.entries(ids)) { const ch = S.people[nm]; if (!ch) continue; ch.identity = id; const f = ch.emotion ?? ch.face; ch.face = null; ch.setFace(f ?? 'neutral') } }
      S.cast = Object.values(S.people)
      // the taste's crowd indoors: background students in the free seats of the room being filmed (rooms with seats only)
      S.extras = []; for (let i = 0; i < (PLAN.roomPeople ?? 0); i++) { const ch = Classic(castOf(['kid', 'kid', 'sister', 'brother', 'nerd'][i % 5], { name: `npc${i + 1}`, seed: PLAN.seed + 900 + i * 7 })); ch.root.userData.extra = true; ch.root.visible = false; scene.add(ch.root); S.extras.push(ch) }
      return S
    },
    updateOnce(env) {
      SCENE ??= env.scene
      const { state: S, index: k, raw } = env, d = direct(env, [...S.cast, ...(S.extras ?? []), ...(S.L?.people ?? []), ...(S.C?.people ?? [])]), P = S.people, line = PLAN.lines[k]
      HEADING_CTX.S = S
      // v3.8 getting in and out of a story vehicle (engine rule): a person's mark can be the vehicle itself ("at": "van" walks
      // to it and gets in: hidden inside from the moment they arrive; "from": "van" climbs out of it). The door is the
      // kerb side, where the vehicle really is on its one track at this moment.
      globalThis.FK_VEHICLE_SPOT = (pl, word) => { const DR = drivesOf(PLAN), now = env.globalT, dv = DR && S.C ? trackAt(DR, word, pl, now) : null; if (!dv) return null
        const m0 = resolveMark(S, SPOT, pl, dv.from), m1 = resolveMark(S, SPOT, pl, dv.to); if (m0.error || m1.error) return null
        const g = THINGS.get(word), bb = g ? new T.Box3().setFromObject(g) : null, half = bb && !bb.isEmpty() ? Math.min(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2 : 3, dir = Math.sign(m1.pos.x - m0.pos.x) || 1
        const L0 = Math.abs(m1.pos.x - m0.pos.x), dd = driveDist(dv, now - dv.t0, L0)
        const x = m0.pos.x + dir * dd, lz = S.C.root.position.z + dir * Math.max(4, half + 0.8), pz0 = SPOT[pl]?.z ?? 0, sd = Math.abs(lz + (half + 1.4) - pz0) < Math.abs(lz - (half + 1.4) - pz0) ? 1 : -1, pos = new T.Vector3(x, m1.pos.y, lz + sd * (half + 1.4))   /* the door on the pavement side (toward the place, where the people stand), never out in the road */
        return { pos, face: new T.Vector3(x, m1.pos.y, lz), vehicle: word } }
      if (line) {
        const place = line.place, n = line.cut.length ? d.cut(...line.cut) : 0
        if (k === 0 && PLAN.titleCard && PLAN.title && raw < 2.6) d.title(PLAN.title, PLAN.part)   // v3.8: no title over the hook unless story.json says "titleCard": true (the hook's own words carry the first seconds)
        for (const [w, t1, t2] of line.tags ?? []) d.tag(P[w], t1, t2)
        const sh = line.shots[Math.min(n, line.shots.length - 1)]
        for (const p of sh.people) {
          const c = P[p.name]; if (!c) continue; c.planned = !!p.planned; const pos = spotOf(place, p.name, p.slot, p.n).slice()
          { const bk = (sh.blocking ?? line.blocking)?.[p.name]; if (bk) { const err = placeBlocked(d, c, bk, { S, SPOT, place, people: P, face: p.face, chairs: (S.dirChairs ??= new Map()), scene: env.scene, all: sh.blocking ?? line.blocking ?? {}, partner: line.edge ? null : partnerOf(sh, p.name, line.how ?? []), edge: !!line.edge, heading: headingOf(p.name, k, n, place), still: (bk.from == null ? moveOf(p.name, k, n, place) : null), fromSit: bk.from != null && prevPoseOf(p.name, k, n, place) === 'sit' }); if (err) (S.framing ??= []).push(`DIRECT: ${p.name}: ${err}`)
              if (p.author) playAuthored(c, p.author, { raw, words: env.words ?? [], shotStart: raw - d.u, look: (cc, nm) => yawTo(cc, P[nm]), locate: (nm) => SC.locate(nm, place, P, S, sh.blocking ?? line.blocking) }); continue } }   // v3.8: the agent's blocking: exactly where it says, then its acting
          if (p.walkInto) { S.B[p.walkInto[0]].walk(d, c, p.walkInto[1], p.walkInto[2], { last: 14, face: p.face }); continue }
          if (p.use && S.B[SPOT[place].building]?.use(d, c, SPOT[place].room, p.use, { face: p.face })) { if (p.author) playAuthored(c, p.author, { raw, words: env.words ?? [], shotStart: raw - d.u, look: (cc, nm) => yawTo(cc, P[nm]), locate: (nm) => SC.locate(nm, place, P, S, sh.blocking ?? line.blocking) }); continue }   // seated (continuity): acts from the chair
          if (PLAN.staging === 'seated' && !p.approach && !p.leave && !p.fx && !p.down && !p.walk) { const q = SPOT[place], B = q.building && S.B[q.building], R = B?.rooms?.find((x) => x.name === q.room) ?? B?.rooms?.find((x) => x.kind === q.room), pr = String(PLAN.cast.find((x) => x.name === p.name)?.preset ?? '')
            if (R?.seats?.length && !/teacher|principal|janitor|lunch|coach|chef|cop|nurse|doctor|guard|mailman|boss|librarian/.test(pr)) {   // the taste's staging: in a room with seats, the students sit at their own desk (the same one all through the place), the camera films them from the front with the class around them
              const SO = ((S.seatOf ??= {})[place] ??= {}); if (SO[p.name] == null) { const order = R.seats.map((st, i) => [i, st.obj.getWorldPosition(new T.Vector3())]).sort((a2, b2) => a2[1].z - b2[1].z || Math.abs(a2[1].x - (R.x0 + R.x1) / 2) - Math.abs(b2[1].x - (R.x0 + R.x1) / 2)), used = new Set(Object.values(SO)); SO[p.name] = order.find(([i]) => !used.has(i))?.[0] ?? 0 }
              const st = R.seats[SO[p.name]], sp = st.obj.getWorldPosition(new T.Vector3()), yaw = new T.Euler().setFromQuaternion(st.obj.getWorldQuaternion(new T.Quaternion()), 'YXZ').y, hb = st.chair ? new T.Box3().setFromObject(st.chair) : null, sy = hb ? (seatTop(st.chair) ?? hb.min.y + (hb.max.y - hb.min.y) * 0.46) : sp.y + 1.9
              sitOn(d, c, { x: sp.x, z: sp.z, seatY: sy, yaw: (yaw * 180) / Math.PI, face: p.face, chair: st.chair, table: st.desk }); if (!st.desk) c.pose({ armL: [70, 8], armR: [70, 8] }); if (p.act) d.emote(c, p.act, d.t0 + (p.actDelay ?? 0)); continue } }
          if (p.approach && P[p.approach]) { const tp = at(place, sh.people.find((q) => q.name === p.approach)?.slot ?? 0, p.n), d0x = tp[0] - pos[0], d0z = tp[2] - pos[2], d0 = Math.hypot(d0x, d0z) || 1, from = d0 < 8 ? [tp[0] - (d0x / d0) * 8, pos[1], tp[2] - (d0z / d0) * 8] : pos; pos[0] = from[0]; pos[2] = from[2]; const dx = tp[0] - pos[0], dz = tp[2] - pos[2], dist = Math.hypot(dx, dz), go = Math.max(0, dist - 3.4), k = Math.min(1, (d.u * (p.speed ?? 2.4)) / Math.max(0.01, go)), yaw = (Math.atan2(dx, dz) * 180) / Math.PI; c.walkingIn = true   // a real walk: from at least 8 studs away
            d.show(c, pos[0] + (dx / (dist || 1)) * go * k, pos[1], pos[2] + (dz / (dist || 1)) * go * k, yaw, p.face); if (k < 1) c.walk(env.globalT * 3.6 * (p.speed ?? 4)); if (p.act && k >= 1) d.emote(c, p.act, d.t0 + go / (p.speed ?? 2.4)); continue }   // walks up to them, stops at a talking distance, then acts
          if (p.leave) { c.leaving = true; const rest = sh.people.filter((q) => q.name !== p.name).map((q) => at(place, q.slot, q.n)); let yaw = TURN(place) + (p.slot >= p.n / 2 ? 90 : -90); if (rest.length) { const cx = rest.reduce((a, q) => a + q[0], 0) / rest.length, cz = rest.reduce((a, q) => a + q[2], 0) / rest.length; const away = (Math.atan2(pos[0] - cx, pos[2] - cz) * 180) / Math.PI; const dl = ((away - TURN(place) + 540) % 360) - 180; yaw = TURN(place) + Math.sign(dl || 1) * Math.max(60, Math.min(120, Math.abs(dl))) } d.walk(c, ...pos, yaw, p.face, p.speed ?? 2.4); continue }   // turns away from the others and walks out of the shot (sideways, so the camera sees it)
          // facing whoever they deal with in this shot, cheated open to the camera (TV staging): turned toward them, at most
          // 60 degrees away from the camera side, so the exchange reads and the faces still show; a point aims at them
          if (p.stroll && sh.cam?.type !== 'ots') { const a = ((TURN(place) + (p.slot % 2 ? 22 : -22)) * Math.PI) / 180, T0 = Math.min(raw, 3.2), k = (T0 < 0.5 ? (T0 * T0) / 1.0 : T0 - 0.25) * p.stroll;   /* on the line's clock (cuts inside the line don't send them back), easing in over half a second */   /* toward us at a slight angle: the face stays in the picture, never a march into the lens */ pos[0] += Math.sin(a) * k; pos[2] += Math.cos(a) * k; c.walk(3.6 * k); c.strolling = true }   // walk-and-talk: toward the camera side, at an easy pace
          let yaw = TURN(place); const tq = p.toward && sh.people.find((q) => q.name === p.toward)
          if (tq) { const tp = at(place, tq.slot, tq.n), toT = (Math.atan2(tp[0] - pos[0], tp[2] - pos[2]) * 180) / Math.PI; let dlt = ((toT - yaw + 540) % 360) - 180; yaw += Math.max(-60, Math.min(60, dlt)) }
          if (p.fx || p.down) { const kind = p.down ?? p.fx, k = p.down ? 1 : Math.min(1, Math.max(0, (d.u - 0.04) / 0.28)), e = k * k * (3 - 2 * k)   // the moment: a beat, then down in under half a second
            if (kind === 'hide') { d.show(c, ...pos, yaw, p.face === 'neutral' ? 'scared' : p.face); c.pose({ legL: [70 * e, 6], legR: [70 * e, 6], torso: [35 * e, 0, 0], armL: [150 * e, 30], armR: [150 * e, 30], head: [20 * e, 0, 0] }); c.root.position.y -= 1.3 * e * c.root.scale.x; c.touching = true; c.airborne = true; continue }
            const back = kind === 'faint', s0 = c.root.scale.x; d.show(c, ...pos, yaw, k < 1 ? (back ? 'dizzy' : 'shock') : 'dizzy'); c.root.rotation.order = 'YXZ'; c.root.rotation.x = (back ? -1 : 1) * (Math.PI / 2 - 0.08) * e
            if (!back && k < 1) c.pose({ armL: [150 + Math.sin(env.globalT * 24) * 40, 30], armR: [150 - Math.sin(env.globalT * 24) * 40, 30] }); else c.pose({ armL: [back ? 10 : 170, 10], armR: [back ? 10 : 170, 10] })
            c.root.position.y += 0.6 * s0 * e; c.lying = e > 0.5; c.touching = true; c.airborne = true; c.still = k >= 1; continue }   // stays down for the rest of the line
          if (p.close && tq) { const tp = at(place, tq.slot, tq.n), dx = tp[0] - pos[0], dz = tp[2] - pos[2], dl = Math.hypot(dx, dz) || 1, go = Math.max(0, dl - (p.close === 1 ? 3.4 : p.close)); pos[0] += (dx / dl) * go; pos[2] += (dz / dl) * go; yaw = (Math.atan2(dx, dz) * 180) / Math.PI * 0.75 + yaw * 0.25 }   // already at arm's length when the shot opens (a step-in made the opening frame miss them)
          if (p.knock && p.from && P[p.from]) { const a0 = P[p.from].root.position, dx = pos[0] - a0.x, dz = pos[2] - a0.z, dl = Math.hypot(dx, dz) || 1, k = Math.min(1, Math.max(0, (d.u - (p.actDelay ?? 0.2)) / 0.28)), e = 1 - (1 - k) * (1 - k); pos[0] += (dx / dl) * p.knock * e; pos[2] += (dz / dl) * p.knock * e }   // knocked back from whoever pushed or hit them
          d.show(c, ...pos, yaw, p.face)
          if ((p.close || p.hugged || p.from || ['take', 'highfive', 'hug'].includes(p.act)) && p.toward) { c.touching = true; c.allow = [...(c.allow ?? []), ...['torso', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR'].map((k) => `${p.name}: ${k} in ${p.toward}`)] }   // a hug, a push, a high-five: their bodies are meant to touch
          if (p.walk) d.walk(c, ...pos, yaw, p.face, 2.4)
          { const MI = (globalThis.FK_MIRROR ??= {}), mk = `${(env.globalT - d.u).toFixed(2)}:${p.name}`, cam = globalThis.FK_CAMAT
            if (!(mk in MI) && d.u > 0.01 && cam && globalThis.FK_CAMT != null && globalThis.FK_CAMT >= env.globalT - d.u - 1e-3 && globalThis.FK_CAMT < env.globalT) {   /* only a camera from this shot's own earlier frame */ const f = c.root.rotation.y, rx = -Math.cos(f), rz = Math.sin(f), vx = cam[0] - c.root.position.x, vz = cam[1] - c.root.position.z, vl = Math.hypot(vx, vz) || 1; MI[mk] = (vx * rx + vz * rz) / vl < -0.25 }
            c.mirror = !!MI[mk] }   // decided once per shot: the lens sees their left side, so a one-handed act (a hit, a hand-over, a high-five, a thing held up) uses the left hand
          if (p.author) playAuthored(c, p.author, { raw, words: env.words ?? [], shotStart: raw - d.u, look: (cc, nm) => yawTo(cc, P[nm]), locate: (nm) => SC.locate(nm, place, P, S, sh.blocking ?? line.blocking) })   // the LLM's own animation for this shot (anim.js): it replaces the engine's gesture
          else if (p.act) chainAct(d, c, p)
        }
        if (sh.thing) d.thing(sh.thing, { on: sh.thingOn ? P[sh.thingOn] : null })
        if (sh.sign) d.insert('sign', sh.sign)
        globalThis.FK_SHOTU = d.u; globalThis.FK_T = env.globalT; globalThis.FK_STORY_LANES = new Set()   // filled by story vehicles on a street this frame (city.js: that lane's traffic sits out)
        if (sh.talk) d.talk(P[sh.talk])
        if (sh.focus && P[sh.focus]) P[sh.focus].talking = true   // the one the shot is on: framed like a speaker, mouth shut
        if (sh.vo && P[sh.vo]?.root.visible) d.voice(P[sh.vo])
        if (sh.dust && P[sh.dust]?.root.visible) { const pp = P[sh.dust].root.position, a0 = P[sh.dust].root.rotation.y; for (let q = 0; q < 6; q++) d.burst(q % 2 ? 'puff' : 'debris', d.t0 + 0.25 + q * 0.42, [pp.x + Math.sin(a0) * 1.6, pp.y + 0.3, pp.z + Math.cos(a0) * 1.6], { size: 0.8, color: q % 2 ? '#e8d9b0' : '#c9b27e' }) }   // digging: sand flies at every stroke
        if (sh.sfx) d.sfx(sh.sfx, d.t0 + 0.04, { gain: sh.sfx === 'hit' || sh.sfx === 'snap' ? 0 : -2 })   // the shot's story moment gets its sound
        if (sh.end && env.dur - raw < 1.6) d.end(sh.end, "FOLLOW SO YOU DON'T MISS IT")
        if (sh.poof) { const p = P[sh.poof].root.position; d.burst('poof', d.t0, [p.x, 1.4, p.z], { size: 1.5 }) }
        { const r = ROSTER[place] ?? [], inShot = sh.people.filter((q) => q.planned && P[q.name]?.root.visible && r.includes(q.name)).sort((x, y) => r.indexOf(x.name) - r.indexOf(y.name))   // the pair for the 180-degree rule: the shot's leftmost and rightmost (place cast order)
          globalThis.FK_PAIR = inShot.length >= 2 && (['two', 'group', 'establish', 'ots'].includes(sh.cam?.type) || sh.cam?.camera === 'two') ? { a: [P[inShot[0].name].root.position.x, P[inShot[0].name].root.position.z], b: [P[inShot.at(-1).name].root.position.x, P[inShot.at(-1).name].root.position.z] } : null }
        const cam = sh.cam
        d.wideShot = cam?.type === 'establish' || cam?.type === 'group' || cam?.frame === 'wide' || cam?.type === 'empty' || cam?.camera === 'two' || cam?.camera === 'wide'
        globalThis.FK_ROOMBOXES = env.scene.userData.roomBoxes ?? []
        const TAKE = line.take && P[line.takeWho] ? P[line.takeWho] : null; globalThis.FK_TAKE = !!TAKE; globalThis.FK_TAKENAME = TAKE ? line.take : null   // v3.8 one take: no cuts, one camera follows them through every shot of these lines
        if (TAKE) directedCam(d, env.scene, TAKE, { camera: 'front', frame: 'wide', take: line.take })
        else if (cam.type === 'directed' && P[cam.who]) directedCam(d, env.scene, P[cam.who], { path: (() => { const bk = (sh.blocking ?? line.blocking)?.[cam.who]; if (!bk || bk.from == null) return null; const a = resolveMark(S, SPOT, place, bk.from), b = resolveMark(S, SPOT, place, bk.at); return a.error || b.error ? null : [a.pos, b.pos] })(), camera: cam.camera, frame: cam.frame, over: cam.over ? P[cam.over] : null, others: sh.people.filter((q) => q.name !== cam.who && q.planned && P[q.name]?.root.visible).map((q) => P[q.name]), keep: (sh.things ?? []).filter((t) => !(t.kind === 'custom' && t.once) && t.kind !== 'fx' && (sh.named ?? []).includes(t.word)).map((t) => THINGS.get(t.word)).filter(Boolean) })   // v3.8: the agent's camera
        else         if (cam.type === 'establish') establish(d, place, [...sh.people.filter((q) => q.planned), ...sh.people.filter((q) => !q.planned)].map((q) => P[q.name]))
        else if (cam.type === 'enter') d.shot('wide', P[cam.who])
        else if (cam.type === 'ots') d.shot('ots', P[cam.back], { at: P[cam.who] })
        else if (cam.type === 'two') d.shot('two', P[cam.who], { with: P[cam.with] })
        else if (cam.type === 'group') { d.groupScale = Math.max(...sh.people.filter((q) => q.planned).map((q) => (P[q.name]?.root.scale.x ?? 1) * (/chubby|muscle/.test(P[q.name]?.look?.body ?? '') ? 1.15 : 1)), 1); group(d, place, cam.slots, cam.n, cam.frame) }
        else if (cam.type === 'shot') { const q0 = SPOT[place], B0 = q0.building && S.B[q0.building], R0 = B0?.rooms?.find((x) => x.name === q0.room) ?? B0?.rooms?.find((x) => x.kind === q0.room); d.shot(cam.frame === 'low' && R0?.seats?.length ? 'medium' : cam.frame, P[cam.who]) }   /* among rows of desks a low camera only films chair legs: eye level there */
        else if (cam.type === 'empty') { d.allowEmpty(); d.cam([SPOT[place].x, 3, SPOT[place].z + (SPOT[place].turn ? -12 : 12)], [SPOT[place].x, 2, SPOT[place].z], 46) }
        for (const [j, thing, on] of line.keepProps ?? []) if (n > j) d.prop(thing, { on: P[on] })
        for (const g of THINGS.values()) g.visible = false   // shown again below by the shots that have them
        S.screens = []
        { const q = SPOT[place], B = q.building && S.B[q.building], R = B?.rooms?.find((x) => x.name === q.room) ?? B?.rooms?.find((x) => x.kind === q.room), seats = R?.seats ?? [], taken = Object.values(P).filter((c) => c.root.visible).map((c) => c.root.position.clone())
          let n = 0; for (const st of seats) { if (n >= S.extras.length) break; const p = st.obj.getWorldPosition(new T.Vector3()); if (taken.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 3)) continue
            const c = S.extras[n++], yaw = new T.Euler().setFromQuaternion(st.obj.getWorldQuaternion(new T.Quaternion()), 'YXZ').y, h = st.chair ? new T.Box3().setFromObject(st.chair) : null, seatY = h ? (seatTop(st.chair) ?? h.min.y + (h.max.y - h.min.y) * 0.46) : p.y + 1.9
            sitOn(d, c, { x: p.x, z: p.z, seatY, yaw: (yaw * 180) / Math.PI, face: ['neutral', 'bored', 'smile', 'oh'][n % 4], chair: st.chair, table: st.desk }); const tt = env.globalT + n; if (!st.desk) c.pose({ armL: [70 + 4 * Math.sin(tt * 1.3), 8], armR: [70 + 4 * Math.sin(tt * 1.1 + 1), 8] }); c.pose({ head: [6 * Math.sin(tt * 0.7), 10 * Math.sin(tt * 0.4 + n), 0] }); c.still = true }
          for (let i = n; i < S.extras.length; i++) S.extras[i].root.visible = false }   // a room with seats fills them; elsewhere the crowd is off
        for (const t of sh.things ?? []) placeThing(d, S, env, place, sh, t, cam.who ?? sh.people[0]?.name)
        // v3.8 one clock: a story vehicle driving at this place around now is in the world even in shots that don't list it
        // (coming up the road while someone looks both ways; driving on after it passed)
        { const DR = drivesOf(PLAN), now = env.globalT, here = new Set((sh.things ?? []).map((t) => t.word))
          for (const dv of DR ?? []) if (dv.place === place && !here.has(dv.word) && trackAt(DR, dv.word, place, now) === dv) {   /* one track: parked where it stopped, or driving */ const L0 = PLAN.lines[dv.li], t0 = L0.shots.flatMap((s2) => s2.things ?? []).find((x) => x.word === dv.word); if (t0) { here.add(dv.word); placeThing(d, S, env, place, sh, t0, cam.who ?? sh.people[0]?.name) } } }
        if (cam.type === 'directed' && !P[cam.who] && THINGS.get(cam.who)?.visible) {   // v3.8: a shot about a thing (the clock, the letter on the wall): framed square on, pushing in slowly
          const g = THINGS.get(cam.who), b = new T.Box3().setFromObject(g), c0 = b.getCenter(new T.Vector3()), sz = b.getSize(new T.Vector3()), big = Math.max(sz.x, sz.y, sz.z, 0.5)
          const fw = new T.Vector3(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new T.Quaternion())).setY(0).normalize(), turn = { left: 30, right: -30, 'profile-left': 60, 'profile-right': -60 }[cam.camera] ?? 0
          fw.applyAxisAngle(new T.Vector3(0, 1, 0), (turn * Math.PI) / 180); const fill = { close: 0.55, face: 0.55, medium: 0.45, wide: 0.32 }[cam.frame] ?? 0.45, hf = Math.atan(Math.tan((34 / 2) * Math.PI / 180) * (globalThis.FK_CAMERA?.aspect || 9 / 16)), dist = big / (fill * 2 * Math.tan(hf)),   /* the thing fills about half the frame's width on a close shot: the wall round it shows where it is */ pos = c0.clone().addScaledVector(fw, dist); pos.y += cam.camera === 'low' ? -0.6 * big : cam.camera === 'top' ? 1.2 * big : 0
          if (g.userData.path) {   // v3.8: a thing that travels in this shot (a pet running, a ball thrown): the lens holds still side-on and frames the whole trip,
            // like a walking person. Following its bouncing, turning body shook the camera every frame.
            const rs = g.userData.restSize ?? sz, rbig = Math.max(rs.x, rs.y, rs.z, 0.5), [a0, a1] = g.userData.path, mid = a0.clone().lerp(a1, 0.5), span = Math.hypot(a1.x - a0.x, a1.z - a0.z), along = new T.Vector3(a1.x - a0.x, 0, a1.z - a0.z).normalize()
            const tc = ((SPOT[place].turn ?? 0) * Math.PI) / 180, toCam = new T.Vector3(Math.sin(tc), 0, Math.cos(tc)); let side = new T.Vector3(-along.z, 0, along.x); if (side.dot(toCam) < 0) side.negate()
            side.applyAxisAngle(new T.Vector3(0, 1, 0), ((turn || 20) * Math.PI) / 180 * (side.x * toCam.z - side.z * toCam.x >= 0 ? 1 : -1))
            const look = new T.Vector3(mid.x, mid.y + rs.y * 0.5, mid.z), far = (span + rbig * 2) / (2 * Math.tan(hf) * 0.85), dd = Math.max(rbig / ((({ close: 0.55, face: 0.55, medium: 0.45, wide: 0.32 })[cam.frame] ?? 0.45) * 2 * Math.tan(hf)), far), cp = look.clone().addScaledVector(side, dd); cp.y += 1.2 + (cam.camera === 'top' ? 1.2 * rbig : 0)
            cp.addScaledVector(look.clone().sub(cp).normalize(), Math.min(0.08 * dd, 0.4 * d.u)); d.allowEmpty(); d.camFree(cp.toArray(), look.toArray(), 34); d.inShot = true }
          else { pos.addScaledVector(c0.clone().sub(pos).normalize(), Math.min(0.12 * dist, 0.5 * d.u)); d.allowEmpty(); d.camFree(pos.toArray(), c0.toArray(), 34); d.inShot = true } }   // a shot of a thing: nobody needs to be in it (the nearest-person safeguard stays off)
        if (TAKE) directedCam(d, env.scene, TAKE, { camera: 'front', frame: 'wide', take: line.take , keep: [...THINGS.values()].filter((g) => g?.visible && g.userData.storyDrive && g.position.distanceTo(TAKE.root.position) < 30) })   /* v3.8: a take keeps the story vehicle near its person in the picture all through (a chase after a van shows the van; it stays in when a shot doesn't list it: no swing away) */
        else if (cam.type === 'directed' && P[cam.who] && (sh.named ?? []).length) directedCam(d, env.scene, P[cam.who], { camera: cam.camera, frame: cam.frame, over: cam.over ? P[cam.over] : null, others: sh.people.filter((q) => q.name !== cam.who && q.planned && P[q.name]?.root.visible).map((q) => P[q.name]), keep: (sh.things ?? []).filter((t) => !(t.kind === 'custom' && t.once) && t.kind !== 'fx' && (sh.named ?? []).includes(t.word)).map((t) => THINGS.get(t.word)).concat((() => { const bk = (sh.blocking ?? line.blocking)?.[cam.who]; return [bk?.from, bk?.at].filter((w) => typeof w === 'string' && THINGS.get(w)?.userData.storyDrive).map((w) => THINGS.get(w)) })()).filter((g) => g?.visible) })   // framed again now the named things stand where this frame has them (they are placed after the first camera); v3.8: someone climbing out of / getting into a story vehicle keeps it in the picture (where they came from, where they go)
        globalThis.FK_NEED = (sh.things ?? []).filter((t) => !(t.kind === 'custom' && t.once) && t.kind !== 'fx' && !t.opts?.gone && (sh.named ?? []).includes(t.word)).map((t) => THINGS.get(t.word)).filter(Boolean)   // the readability gate checks these are in the picture
        // v3.8 doors (engine rule): a door swings open as someone walks up to it and shuts after they pass (the nearest walking
        // person, this frame: pure in time); on top, the story's "door" commands at this place, latest first, swing it over 0.6 s
        // from their word. Inside doors stand open by default, front doors shut.
        { const DL = (S.doorList ??= (() => { const a2 = []; env.scene.traverse((o) => { if (o.userData.doorD) a2.push(o.userData.doorD) }); return a2 })())
          if (DL.length) { const q = SPOT[place], B = q.building ? S.B?.[q.building] : q.city ? S.C?.buildings?.[q.city] : null, want = new Map(), ease = (x) => x * x * (3 - 2 * x)
            if (B?.door) for (let li = 0; li <= k && li < PLAN.lines.length; li++) { const L0 = PLAN.lines[li]; if (L0.place !== place) continue
              L0.shots.forEach((s2, si) => { if (!s2.door || (li === k && si > n)) return; const w0 = li === k && si === n ? (s2.door.on != null ? d.when(s2.door.on) : 0) : -1e9
                for (const [k, v] of Object.entries(s2.door)) { if (k === 'on') continue; const D = B.door(k); if (!D) continue; if (!want.has(D)) want.set(D, []); want.get(D).push({ tgt: v === 'open' ? 1 : v === 'close' || v === 'shut' ? 0 : Math.max(0, Math.min(1, Number(v))), f: w0 < -1e8 ? 1 : Math.max(0, Math.min(1, (d.u - w0) / 0.6)) }) } }) }
            const walkers = Object.values(P).filter((c) => c.walking && c.root.visible).map((c) => c.root.getWorldPosition(new T.Vector3())), hp = new T.Vector3()
            for (const D of DL) { let v = D.front ? 0 : 0.85; for (const w of want.get(D) ?? []) v += (w.tgt - v) * ease(w.f)   /* the story's commands replayed in order from the default: pure in time */
              D.hinge.getWorldPosition(hp); let near = 99; for (const p2 of walkers) near = Math.min(near, Math.hypot(p2.x - hp.x, p2.z - hp.z)); v = Math.max(v, Math.max(0, Math.min(1, (4.5 - near) / 1.8))); D.open(v) } } }
        { const q = SPOT[place], mo = q.wi != null ? S.W[q.wi].mood : (q.city || q.building) ? (S.C?.mood ?? S.mood) : S.mood; if (mo) mo({ morning: 'morning', day: 'day', noon: 'day', evening: 'dusk', night: 'night' }[line.time] ?? 'day', [q.x - (q.wi ?? 0) * 4000, (q.y ?? 0), q.z])
          globalThis.FK_TOD = { night: 'night', evening: 'evening', morning: 'morning' }[line.time] ?? 'day'   // the line's time of day, whether or not the place has a mood() (a house on its own had none: night stayed day)
          if (!mo) { const sun = (S.sunLights ??= (() => { const a = []; env.scene.traverse((o) => { if ((o.isDirectionalLight || o.isHemisphereLight || o.isAmbientLight) && !o.userData.dramaRig) { o.userData.base0 ??= o.intensity; a.push(o) } }); return a })())
            for (const L of sun) L.intensity = L.userData.base0 * (globalThis.FK_TOD === 'night' ? 0.25 : globalThis.FK_TOD === 'evening' ? 0.7 : 1) } }   // v3.8: the line's time of day (story "time")
        { const tod = globalThis.FK_TOD ?? 'day', lamps = (S.roomLamps ??= (() => { const a = []; env.scene.traverse((o) => { if (o.isLight && o.userData.roomLamp) { o.userData.base ??= { i: o.intensity, c: '#' + o.color.getHexString() }; a.push(o) } }); return a })())   // the rooms' own lamps follow the time of day: warm and lower at night, so the dark windows read
          for (const L of lamps) { const b = L.userData.base; L.intensity = b.i * (tod === 'night' ? 0.2 : tod === 'evening' ? 0.7 : 1); L.color.set(tod === 'night' ? '#ffc98a' : tod === 'evening' ? '#ffe0b8' : b.c) }
          for (const m of (S.glassMats ??= (() => { const a = new Set(); env.scene.traverse((o) => { const mt = o.material; if (mt?.userData?.windowGlass) a.add(mt) }); return [...a] })())) { m.color.set(tod === 'night' ? '#0b1230' : tod === 'evening' ? '#f3c9a8' : '#e6f3ff'); m.opacity = tod === 'night' ? 0.9 : tod === 'evening' ? 0.35 : 0.22 }   // night: the windows go dark (the daylit view outside was showing through)
          const skies = (S.skyDomes ??= (() => { const a = []; env.scene.traverse((o) => { if (o.isMesh && o.material?.side === T.BackSide && o.geometry?.parameters?.radius > 200) a.push(o) }); return a })())   // every sky dome (the city's and each building's own window view)
          if (tod === 'night' && (env.state.tone ?? 'none') === 'none') { env.state.tone = 'night'; env.state.toneAmount = 0.8 }   // the night grade (finish.js): blue-purple, a little darker; a shot's own grade wins
          for (const m of skies) m.material.color.set(tod === 'night' ? '#1c2748' : tod === 'evening' ? '#f6d2c4' : '#ffffff') }
      }
      S.L?.step(env.globalT)
      S.C?.step(d, env.globalT, Object.values(SPOT).filter((q) => q.city).map((q) => [q.x, q.z, 7.5]))
      d.done()
    },
    // the first frame of a shot is set up twice: a few choices (which side faces the lens, which hand acts) read the camera
    // of an earlier frame of the same shot, and on a shot's first frame there is none yet (the one before belongs to the
    // last shot, somewhere else): people flashed the wrong way for one frame at every cut. The second pass has this shot's
    // own camera. Every frame is still a pure function of time.
    update(env) { SC.updateOnce(env); if (!globalThis.FK_SECOND && (globalThis.FK_SHOTU ?? 1) < 1.5 / (globalThis.FK_FPS ?? 30)) { globalThis.FK_SECOND = true; try { globalThis.FK_CAMT = env.globalT - 1e-4; SC.updateOnce(env) } finally { globalThis.FK_SECOND = false } } },
    render({ renderer, scene, camera, state }) { renderer.toneMapping = T.NoToneMapping; const undo = String(PLAN.lighting ?? '').startsWith('drama') ? dramaBegin(scene, camera, PLAN.lighting, renderer) : null; try { renderShot(renderer, scene, camera, { dof: state.dof }) } finally { undo?.() } if (!window.FK_CHECK_ONLY) stability(scene, [...Object.values(state.people ?? {}), ...(state.extras ?? []), ...(state.L?.people ?? []), ...(state.C?.people ?? [])], String(window.FK_SHOT ?? ''), globalThis.FK_T ?? 0, camera) },   // v3.8: POP / JUMP inside a shot, after the lens rules ran (stability.js)
    overlay(env) { grade(env.ctx, env.W, env.H, { look: env.state.tone ?? 'none' })
      if (String(PLAN.lighting ?? '').startsWith('drama')) dramaFinish(env.ctx, env.W, env.H, env.globalT ?? env.t ?? 0, PLAN.lighting)
      for (const q of env.state.screens ?? []) { let at = null; if (q.owner?.root.visible) { const v = q.owner.parts.head.getWorldPosition(new T.Vector3()).project(env.camera); if (v.z < 1) { at = [(v.x + 1) / 2 * env.W, (1 - v.y) / 2 * env.H]; const tp = q.owner.parts.head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.75 * q.owner.root.scale.x, 0)).project(env.camera); q.r = Math.max(20, Math.abs((1 - tp.y) / 2 * env.H - at[1]) * 1.25) } }   /* r: the head's size on screen, so a bubble can keep off the face */   // where the owner's head is on screen (null: off screen)
        env.ctx.save(); try { q.mod.draw(env.ctx, { W: env.W, H: env.H, t: env.globalT ?? env.t, te: q.te, shotTe: q.shotTe, lineT: q.lineT, at, r: q.r ?? 60, word: q.word, ...q.opts }) } catch (e) { throw new Error(`custom screen "${q.word}" draw(): ${e.message}`) } finally { env.ctx.restore() } }
      captions(env) },
  }
  return SC
}
