// The stability check (v3.8): inside one shot nothing may pop. Between two consecutive frames of the same shot:
//   POP   furniture, a prop, a vehicle, a building piece or a person that appears or disappears (and the rule that did it)
//   JUMP  a person who moves further than running allows in one frame, or turns more than 25 degrees in one frame
// Cuts are free (a new shot may change anything). Results go to window.FK_STABILITY (a list of lines) and the console.
import { T } from './core.js'

const label = (o) => o.userData.cut ? `wall/ceiling ${o.name || o.type}` : o.userData.castRoot ? `person ${o.userData.name ?? o.name ?? '?'}` : o.userData.storyThing ? `thing "${o.userData.storyThing}"` : o.userData.vehicle ? `vehicle ${o.userData.vehicle}` : o.userData.real ? `furniture ${o.userData.real}` : `scenery ${o.name || o.type}`
const why = (o) => [o.userData.cut && 'cutaway (a wall between the lens and the subject)', o.userData.worldCut && 'worldCut (lifted out of the shot)', o.userData.camCut && 'camCut (vehicle near the lens)', o.userData.lensOut && 'lensOut (cheated out of the shot)', o.userData.fadeA != null && o.userData.fadeA < 1 && 'fading'].filter(Boolean).join(', ')
const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true }

export function stability(scene, cast, shot, t, camera) {
  const fps = globalThis.FK_FPS ?? 30, S = (globalThis.FK_STAB ??= { log: [] })
  // what to watch: people, story things, vehicles, room furniture, and everything the lens rules may lift out
  const W = (scene.userData.stabWatch ??= (() => { const a = new Set(); scene.traverse((o) => { if (o.userData.castRoot || o.userData.storyThing || o.userData.real || (o.userData.vehicle && !o.parent?.userData?.vehicle)) a.add(o) }); for (const x of scene.userData.worldCutList ?? []) if (x.o) a.add(x.o); scene.traverse((o) => { if (o.userData.cut) a.add(o) }); return a })())
  for (const c of cast) { c.root.userData.name = c.name + (c.root.userData.extra ? ' (crowd)' : ''); W.add(c.root) }
  scene.traverse((o) => { if (o.userData.storyThing) W.add(o) })
  const now = { t, shot, vis: new Map(), pos: new Map(), cam: camera ? [camera.position.x, camera.position.y, camera.position.z, camera.fov] : null }
  for (const o of W) { const v = shown(o); now.vis.set(o, v); if (o.userData.castRoot && v) now.pos.set(o, [o.position.x, o.position.y, o.position.z, o.rotation.y]) }
  const P = S.prev, out = []
  if (P && P.shot === shot && Math.abs(t - P.t - 1 / fps) < 0.25 / fps) {
    for (const [o, v] of now.vis) { const pv = P.vis.get(o); if (pv !== undefined && pv !== v) out.push(`POP: ${label(o)} ${v ? 'appeared' : 'vanished'} mid-shot${why(o) ? ' [' + why(o) + ']' : ''}`) }
    for (const [o, p] of now.pos) { const q = P.pos.get(o); if (!q) continue; const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), turn = Math.abs(((((p[3] - q[3]) * 180) / Math.PI) % 360 + 540) % 360 - 180)
      if (d > 0.45 * (30 / fps) * 1.6) out.push(`JUMP: ${label(o)} moved ${d.toFixed(2)} studs in one frame`)
      if (turn > 25) out.push(`JUMP: ${label(o)} turned ${Math.round(turn)} degrees in one frame`) }
    if (now.cam && P.cam) { const d = Math.hypot(now.cam[0] - P.cam[0], now.cam[1] - P.cam[1], now.cam[2] - P.cam[2]); if (d > 0.6) out.push(`JUMP: the camera moved ${d.toFixed(2)} studs in one frame (inside a shot: everyone on screen seems to jump)`); if (Math.abs(now.cam[3] - P.cam[3]) > 3) out.push(`JUMP: the lens zoomed ${Math.abs(now.cam[3] - P.cam[3]).toFixed(1)} degrees in one frame`) }
  }
  S.prev = now
  window.FK_STABILITY = out
  if (out.length && globalThis.FK_STABDBG !== false) for (const x of out) console.error(`STAB ${t.toFixed(2)}s shot ${shot}: ${x}`)
  return out
}
