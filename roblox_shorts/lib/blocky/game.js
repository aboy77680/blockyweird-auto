// Game logic for story videos, the way a Roblox-style game keeps people out of walls, but deterministic: everything
// here is a pure function of the set and the story time (worked out once, cached), so any frame can be drawn alone.
//   solids:       the set's solid boxes (walls, props, houses, cars), measured once per scene
//   clearSpot:    the nearest spot where a person fits (placing someone inside a prop -> moved out, reported)
//   camClear:     a camera that would sit behind a wall/prop swings round or pulls in in front of it
//   navPath:      a walking route around obstacles (grid + A* + string-pull), sampled by distance
//   groundAt:     the top of whatever is under a point (to land a fall on a car roof, a loaf, a roof)
//   fallMotion / jumpMotion: real arcs (gravity), landing on the true surface, squash + bounces
import { T } from './core.js'

const inside = (o, key) => { for (let p = o; p; p = p.parent) if (p.userData[key]) return p; return null }
const shown = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true }

/** The set's still solid boxes, measured once: walls, furniture, props, models, street things, and every tree's trunk.
 * Characters, sky, the horizon, glass, carried props and vehicles (they move: movingSolids) are not in it. */
export function solids(scene) {
  if (scene.userData.gameSolids) return scene.userData.gameSolids
  scene.updateMatrixWorld(true)
  const list = []
  scene.traverse((o) => {
    if (!o.isMesh || !shown(o) || inside(o, 'castRoot') || inside(o, 'photoTree') || inside(o, 'tree') || inside(o, 'skyDome') || inside(o, 'shell') || inside(o, 'carried') || inside(o, 'backdrop') || inside(o, 'vehicle')) return   /* the horizon never blocks: the camera rule clears it where people act */
    if (o.material?.transparent && o.material?.depthWrite === false) return
    const b = new T.Box3().setFromObject(o), sz = b.getSize(new T.Vector3()); b.cut = inside(o, 'cut')   // a building's cut-away walls block people, never the camera
    if ((sz.y < 0.35 && b.max.y < 0.6) || sz.x > 120 || sz.z > 120) return     // floors, roads, rugs and huge backdrops are not obstacles; a thin slab up at table height (a desk or table top) is
    if (sz.y < 1.2 && b.max.y < 1.4 && sz.x > 8 && sz.z > 8) return   // v3.8: a wide, low, flat piece (a park's raised lawn, a plaza, a stage, a porch deck) is ground people walk on, not a wall: outdoor routes were refused because a park's 0.7-stud ground plate blocked the whole park
    list.push(b)
  })
  // trees: the trunk is solid (a body never stands inside one); the crown overhead is not (people stand under trees)
  scene.traverse((o) => { if (!(o.userData.tree || o.userData.photoTree) || inside(o, 'backdrop') || !shown(o)) return; const p = o.getWorldPosition(new T.Vector3()), k = o.getWorldScale(new T.Vector3()).x, r = 0.7 * Math.max(1, k)
    list.push(new T.Box3(new T.Vector3(p.x - r, p.y, p.z - r), new T.Vector3(p.x + r, p.y + 4 * Math.max(1, k), p.z + r))) })
  return (scene.userData.gameSolids = list)
}
/** The solids overlapping an area (x0..x1, z0..z1), from a grid of 16-stud cells built once (a story with several
 * places has tens of thousands of solids; every person and camera test only needs the ones nearby). */
export function solidsIn(scene, x0, z0, x1, z1) {
  const all = solids(scene), G = (scene.userData.gameGrid ??= (() => { const g = new Map(); for (const b of all) for (let ix = Math.floor(b.min.x / 16); ix <= Math.floor(b.max.x / 16); ix++) for (let iz = Math.floor(b.min.z / 16); iz <= Math.floor(b.max.z / 16); iz++) { const k = ix + ',' + iz; if (!g.has(k)) g.set(k, []); g.get(k).push(b) } return g })())
  if ((x1 - x0) * (z1 - z0) > 400 * 400) return all
  const out = new Set(); for (let ix = Math.floor(x0 / 16); ix <= Math.floor(x1 / 16); ix++) for (let iz = Math.floor(z0 / 16); iz <= Math.floor(z1 / 16); iz++) for (const b of G.get(ix + ',' + iz) ?? []) out.add(b)
  return [...out]
}
const hitsBody = (b, x, z, r, y0, y1) => b.max.y > y0 && b.min.y < y1 && x + r > b.min.x && x - r < b.max.x && z + r > b.min.z && z - r < b.max.z

/** Does a person of size s (studs: radius ~1.1 s, body 0.6..5.3 s above y) fit at x, z? */
/** Vehicles where they are this frame (they drive, so they are measured live, never cached). */
export function movingSolids(scene) { const fr = scene.userData.frameT ?? 0; if (scene.userData.movingAt === fr && scene.userData.moving) return scene.userData.moving
  const vs = (scene.userData.vehList ??= (() => { const a = []; scene.traverse((o) => { if (o.userData.vehicle) a.push(o) }); return a.filter((v) => { for (let q = v.parent; q; q = q.parent) if (a.includes(q)) return false; return true }) })())
  scene.userData.movingAt = fr; return (scene.userData.moving = vs.filter((v) => shown(v)).map((v) => new T.Box3().setFromObject(v).expandByScalar(-0.15))) }
export function fits(scene, x, y, z, s = 1) { const r = 0.95 * s, y0 = y + 0.6 * s, y1 = y + 5.3 * s; return !solidsIn(scene, x - r, z - r, x + r, z + r).some((b) => hitsBody(b, x, z, r, y0, y1)) && !movingSolids(scene).some((b) => hitsBody(b, x, z, r, y0, y1)) }

/** The nearest spot where a person fits, searching rings outward (the facing direction first). Cached. */
export function clearSpot(scene, x, y, z, s = 1, yaw = 0) {
  const live = movingSolids(scene).length > 0   /* vehicles move: no cached answer while any are around */
  const key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)},${s.toFixed(2)}`, cache = live ? {} : (scene.userData.spotCache ??= {})
  if (key in cache) return cache[key]
  let out = null
  if (fits(scene, x, y, z, s)) out = [x, z]
  else for (let rad = 0.5; rad <= 10 && !out; rad += 0.5) for (let k = 0; k < 16 && !out; k++) {
    const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8), px = x + Math.sin(a) * rad, pz = z + Math.cos(a) * rad
    if (fits(scene, px, y, pz, s)) out = [px, pz]
  }
  return (cache[key] = out ?? [x, z])
}

/** A camera at pos looking at look: if a solid sits between them, swing round the subject (up to 70 degrees) to a clear
 * line, else pull in to just in front of the blocker. Boxes containing the subject are ignored (someone inside a car or room). */
/** Boxes around every tree (trunk and crown), for keeping the camera's view clear. Cached per scene. */
function treeBoxes(scene) {
  if (scene.userData.treeBoxes) return scene.userData.treeBoxes
  scene.updateMatrixWorld(true); const out = []
  scene.traverse((o) => { if ((o.userData.tree || o.userData.photoTree) && o.visible) { const b = new T.Box3().setFromObject(o), sz = b.getSize(new T.Vector3()); if (sz.x < 40 && sz.z < 40) out.push(b.expandByScalar(0.2)) } })
  return (scene.userData.treeBoxes = out)
}
/** What the camera is stuck in: a wall, a prop or a tree around the lens, or one right in front of it (null when clear). */
export function camInside(scene, pos, look) {
  const P = new T.Vector3(...pos), L = new T.Vector3(...look), all = solidsIn(scene, Math.min(pos[0], look[0]) - 2, Math.min(pos[2], look[2]) - 2, Math.max(pos[0], look[0]) + 2, Math.max(pos[2], look[2]) + 2).filter((b) => !b.cut)   /* trees and other world things at the lens are lifted out at render time (camera.js worldCut) */
  for (const b of all) if (b.containsPoint(P) && !b.containsPoint(L)) return 'inside'
  const dir = L.clone().sub(P), len = dir.length(); if (len < 0.01) return null
  const ray = new T.Ray(P, dir.normalize())
  for (const b of all) { if (b.containsPoint(L)) continue; const h = ray.intersectBox(b, new T.Vector3()); if (h && h.distanceTo(P) < 0.8 && h.distanceTo(P) < len - 0.5) return 'against' }
  return null
}
export function camClear(scene, pos, look, { inside, pullFirst } = {}) {
  const key = `${pos.map((v) => v.toFixed(1))}|${look.map((v) => v.toFixed(1))}|${inside ? 1 : 0}${pullFirst ? 'p' : ''}`, cache = (scene.userData.camCache ??= {})
  if (key in cache) return cache[key]
  const L = new T.Vector3(...look), R0 = Math.hypot(pos[0] - look[0], pos[2] - look[2]) + 6, boxes = solidsIn(scene, look[0] - R0, look[2] - R0, look[0] + R0, look[2] + R0).filter((b) => !b.cut).concat(treeBoxes(scene)).filter((b) => !b.containsPoint(L))   /* trees too: people may walk among them, but the camera never films through one */
  let blocked = (p) => { for (const b of boxes) if (b.distanceToPoint(p) < 1) return Math.max(0, b.distanceToPoint(L) - 1)   /* the lens keeps a stud of air from every wall (the drift arc must not carry it inside) */
    const dir = p.clone().sub(L), len = dir.length(); const ray = new T.Ray(L, dir.normalize()); let best = null
    for (const b of boxes) { const h = ray.intersectBox(b, new T.Vector3()); if (h) { const d = h.distanceTo(L); if (d < len - 0.3 && (best === null || d < best)) best = d } } return best }
  // filming someone outside, a building's rooms are solid for the camera too (its walls are only see-through for shots inside)
  const rbs = scene.userData.roomBoxes ?? [], aimIn = rbs.some((b) => b.containsPoint(L)); if (inside === false || (inside == null && !aimIn)) boxes.push(...rbs.filter((b) => !b.containsPoint(L)))   /* an aim point inside a room filmed from outside: never pull the lens in through the walls */
  const P = new T.Vector3(...pos); let out = pos
  // filming inside a room: a swing may never carry the lens out through a (cut-away) wall into the street
  const room = inside ? rbs.find((b) => b.containsPoint(L)) : null, inRoom = room ? (() => { const r = room.clone(); r.min.x -= 2; r.min.z -= 2; r.max.x += 2; r.max.z += 2; r.max.y += 3; return r })() : null
  if (inRoom) { const b0 = blocked; blocked = (p) => (p === P || inRoom.containsPoint(p) ? b0(p) : 0) }
  if (blocked(P) !== null && pullFirst) { const full = P.distanceTo(L), dir = P.clone().sub(L).normalize(), at = (t) => L.clone().addScaledVector(dir, t)
    const pull = (min) => { let lo = min * full, hi = full; if (blocked(at(lo)) !== null) return null; for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (blocked(at(m)) === null) lo = m; else hi = m } const q = at(lo); return [q.x, q.y, q.z] }
    // v3.8: keep the angle asked for: come a little closer along the same line (to 65% at most); if that is not clear, up
    // over it at the full distance (the same view); only then right up close (35%: a wide shot
    // pulled in that far became a face filling the frame, the place and the action behind gone)
    const near = pull(0.65); if (near) return (cache[key] = near)
    const off = P.clone().sub(L), dist = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z)
    for (const up of [2.5, 5]) { const q = P.clone(); q.y += up; if (blocked(q) === null) return (cache[key] = [q.x, q.y, q.z]) }   // rise over it at the same angle (a step sideways landed behind posts and bikes)
    const close = pull(0.35); if (close) return (cache[key] = close) }   // (was: the farthest clear point (the lens widens to keep the framing), while that keeps 35 % of the distance; swing round only when it can't
  if (blocked(P) !== null) {
    const off = P.clone().sub(L), dist = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z); let found = null
    // swing round the subject (nearest angle first), then the same a little higher; pulling in is the last resort
    for (const up of [0, 3]) { for (let deg = 15; deg <= 180 && !found; deg += 15) for (const sg of [1, -1]) { const a = a0 + (sg * deg * Math.PI) / 180, q = new T.Vector3(L.x + Math.sin(a) * dist, P.y + up, L.z + Math.cos(a) * dist); if (blocked(q) === null) { found = q; break } } if (found) break }
    if (found) out = [found.x, found.y, found.z]
    else if (!(inside === false && aimIn)) { const d = blocked(P), q = L.clone().add(P.clone().sub(L).normalize().multiplyScalar(Math.max(4, d - 0.6))); out = [q.x, q.y, q.z] }
  }
  return (cache[key] = out)
}

/** A walking route from (x0, z0) to (x1, z1) for a person of size s at floor y: a 1-stud grid around both ends, blocked
 * where a solid meets the body band, 8-way A* that never cuts a corner, then string-pulled to the fewest straight legs.
 * Returns [[x, z], ...] (cached). If no route exists, the straight line. */
export function navPath(scene, x0, z0, x1, z1, s = 1, y = 0, avoid = []) {   // avoid: [[x, z, r]] people standing in the way (v3.8: routes go round people, never through a body)
  const key = `${[x0, z0, x1, z1, s, y].map((v) => v.toFixed(2))}|${avoid.map((a) => a.map((v) => v.toFixed(1)).join(',')).join(';')}`, cache = (scene.userData.navCache ??= {})
  if (cache[key]) return cache[key]
  const r = 1.1 * s, pad = 24, minX = Math.min(x0, x1) - pad, minZ = Math.min(z0, z1) - pad, W = Math.ceil(Math.abs(x1 - x0) + 2 * pad), H = Math.ceil(Math.abs(z1 - z0) + 2 * pad)
  const bodies = solids(scene).filter((b) => b.max.y > y + 0.6 * s && b.min.y < y + 5.3 * s)
  const free = new Uint8Array(W * H)
  for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { const cx = minX + i + 0.5, cz = minZ + j + 0.5; free[i + j * W] = bodies.some((b) => cx + r > b.min.x && cx - r < b.max.x && cz + r > b.min.z && cz - r < b.max.z) || avoid.some(([ax, az, ar]) => Math.hypot(cx - ax, cz - az) < ar + r * 0.6) ? 0 : 1 }
  const cell = (x, z) => [Math.max(0, Math.min(W - 1, Math.floor(x - minX))), Math.max(0, Math.min(H - 1, Math.floor(z - minZ)))]
  // v3.8: a start or end inside furniture (a seat between the chair and the table, a mark against the counter): step out
  // to the nearest free cell first, then take the real route (never the straight line through the table)
  const nearestFree = (i0, j0) => { if (free[i0 + j0 * W]) return [i0, j0]; for (let rr = 1; rr <= 10; rr++) { let best = null, bd = 1e9; for (let di = -rr; di <= rr; di++) for (let dj = -rr; dj <= rr; dj++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== rr) continue; const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= W || j >= H || !free[i + j * W]) continue; const dd = Math.hypot(di, dj); if (dd < bd) { bd = dd; best = [i, j] } } if (best) return best } return [i0, j0] }
  const [si0, sj0] = cell(x0, z0), [ti0, tj0] = cell(x1, z1), [si, sj] = nearestFree(si0, sj0), [ti, tj] = nearestFree(ti0, tj0); free[si + sj * W] = 1; free[ti + tj * W] = 1
  const g = new Float32Array(W * H).fill(Infinity), came = new Int32Array(W * H).fill(-1), open = [[0, si + sj * W]]; g[si + sj * W] = 0
  const hx = (i, j) => Math.hypot(i - ti, j - tj)
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]); const [, cur] = open.shift(); if (cur === ti + tj * W) break
    const ci = cur % W, cj = (cur / W) | 0
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H || !free[ni + nj * W]) continue
      if (di && dj && (!free[ni + cj * W] || !free[ci + nj * W])) continue          // never cut a corner past a wall
      const ng = g[cur] + (di && dj ? 1.4142 : 1); if (ng < g[ni + nj * W]) { g[ni + nj * W] = ng; came[ni + nj * W] = cur; open.push([ng + hx(ni, nj), ni + nj * W]) }
    }
  }
  let pts = []
  let noRoute = false
  if (came[ti + tj * W] === -1 && !(si === ti && sj === tj)) { pts = [[x0, z0], [x1, z1]]; noRoute = true }
  else { for (let c = ti + tj * W; c !== -1; c = came[c]) pts.push([minX + (c % W) + 0.5, minZ + ((c / W) | 0) + 0.5]); pts.reverse()
    if (si === si0 && sj === sj0) pts[0] = [x0, z0]; else pts.unshift([x0, z0])   // stepped out of the furniture first
    if (ti === ti0 && tj === tj0) pts[pts.length - 1] = [x1, z1]; else pts.push([x1, z1]) }
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2); for (let k = 0; k <= n; k++) { const [i, j] = cell(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n); if (!free[i + j * W]) return false } return true }
  const out = [pts[0]]; let i = 0
  while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !clear(pts[i], pts[j])) j--; out.push(pts[j]); i = j }
  if (noRoute) out.noRoute = true   // walled in: the caller reports it (the agent picks another mark), never a silent walk through things
  return (cache[key] = out)
}
/** A point along a route after `dist` studs, with its heading (radians, 0 = +z) and whether it arrived. */
export function along(route, dist) {
  let left = Math.max(0, dist)
  for (let k = 0; k < route.length - 1; k++) {
    const [ax, az] = route[k], [bx, bz] = route[k + 1], seg = Math.hypot(bx - ax, bz - az)
    if (left <= seg || k === route.length - 2) { const f = seg ? Math.min(1, left / seg) : 1; return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, yaw: Math.atan2(bx - ax, bz - az), done: left >= seg && k === route.length - 2, leg: k } }
    left -= seg
  }
  const [x, z] = route[route.length - 1]; return { x, z, yaw: 0, done: true, leg: 0 }
}

/** The top of whatever stands under (x, z) at or below fromY (a car roof, a loaf, a roof edge); 0 = the ground. */
export function groundAt(scene, x, z, fromY = 1e9) {
  scene.updateMatrixWorld(true)
  const meshes = []; scene.traverse((o) => { if (o.isMesh && shown(o) && !inside(o, 'castRoot') && !inside(o, 'skyDome') && !inside(o, 'photoTree') && !inside(o, 'tree')) meshes.push(o) })
  const hit = new T.Raycaster(new T.Vector3(x, fromY + 0.01, z), new T.Vector3(0, -1, 0)).intersectObjects(meshes, false)[0]
  return hit ? Math.max(0, hit.point.y) : 0
}

/** A fall or a throw as real motion: from (x, y0, z) with speed (vx, vy, vz) at time 0, gravity g (studs/s^2), landing on
 * landY. Then a squash and up to two bounces. Returns { x, y, z, air, squash, landed, after } for time tt (seconds). */
export function ballistic(tt, { x = 0, y0 = 0, z = 0, vx = 0, vy = 0, vz = 0, g = 60, landY = 0, bounce = 0.22 } = {}) {
  // time to land: y0 + vy t - g t^2 / 2 = landY
  const disc = vy * vy + 2 * g * (y0 - landY), tl = disc > 0 ? (vy + Math.sqrt(disc)) / g : 0
  if (tt < tl) return { x: x + vx * tt, y: y0 + vy * tt - (g * tt * tt) / 2, z: z + vz * tt, air: true, squash: 0, landed: false, after: 0 }
  const after = tt - tl, vImpact = Math.min(60, vy - g * tl) * -1, lx = x + vx * tl, lz = z + vz * tl
  const h1 = Math.min(3, ((vImpact * bounce) ** 2) / (2 * g)), t1 = (2 * Math.sqrt(2 * h1 / g)) || 0, h2 = h1 * 0.2, t2 = (2 * Math.sqrt(2 * h2 / g)) || 0
  let y = landY, air = false
  if (after < t1) { const k = after / t1; y = landY + 4 * h1 * k * (1 - k); air = true } else if (after < t1 + t2) { const k = (after - t1) / t2; y = landY + 4 * h2 * k * (1 - k); air = true }
  const squash = after < 0.12 ? Math.sin((after / 0.12) * Math.PI) * Math.min(0.3, vImpact / 120) : 0
  return { x: lx, y, z: lz, air, squash, landed: true, after }
}

/**
 * The smart camera: instead of a chain of fixes (swing, pull in, profile...), every shot's camera is chosen like a camera
 * operator would. About 120 places round the subject (angles, distances, heights) are tried; any place inside a wall,
 * prop or tree, with something between the lens and the person, outside the room being filmed, or under the ground is
 * thrown out; the rest are scored: nearest the planned angle and distance, facing the person's front (their side when
 * they work at something: a stove, a desk, a sink), never their back. The best one is used for the whole shot.
 * opts: { room (Box3 of the room filmed, or null), subj ({ pos: Vector3, yaw }) or null, profile (true: film from the side) }
 * Returns [x, y, z] (the planned place itself when it is already good).
 */
export function smartCam(scene, pos, look, { room = null, subj = null, profile = false, keep = [], hfov = 30, others = [], keepHeads = [] } = {}) {
  const L = new T.Vector3(...look), P = new T.Vector3(...pos), off = P.clone().sub(L), dist = Math.max(3, Math.hypot(off.x, off.z)), a0 = Math.atan2(off.x, off.z), h0 = off.y
  const R0 = dist * 1.3 + 6, near = solidsIn(scene, L.x - R0, L.z - R0, L.x + R0, L.z + R0).filter((b) => !b.cut && !b.containsPoint(L)).concat(treeBoxes(scene).filter((b) => !b.containsPoint(L)))
  const inRoom = room ? (() => { const r = room.clone(); r.min.x += 0.8; r.min.z += 0.8; r.max.x -= 0.8; r.max.z -= 0.8; r.min.y += 1; r.max.y -= 2.6; return r })() : null
  const hs = []; scene.traverse((o) => { if (o.userData.heightAt) hs.push(o.userData.heightAt) })
  let CLR = 0.9, ROOM = true
  const ok = (p) => { if (ROOM && inRoom && !inRoom.containsPoint(p)) return false
    if (subj && !profile) { const fx = Math.sin(subj.yaw), fz = Math.cos(subj.yaw), vx = p.x - subj.pos.x, vz = p.z - subj.pos.z, n = Math.hypot(vx, vz) || 1; if ((fx * vx + fz * vz) / n < 0.42) return false }   // v3.8: the camera stays within ~65 degrees of the face the shot is about (it allowed ~98: shoulders and backs of heads)
    { const fx = L.x - p.x, fz = L.z - p.z, fa = Math.atan2(fx, fz), half = Math.atan(Math.tan(((hfov / 2) * Math.PI) / 180) * (inRoom ? Math.max(1, Math.min(1.25, dist / Math.max(1, Math.hypot(p.x - L.x, p.z - L.z)))) : 1)) * 0.92; let out = 0; for (const k of keep) { let da = Math.atan2(k.x - p.x, k.z - p.z) - fa; da = ((da + Math.PI * 3) % (Math.PI * 2)) - Math.PI; if (Math.abs(da) > half) out++ } p.userData = { ...(p.userData ?? {}), out } }   // who the shot planned to show but this place leaves out (scored: the place that shows the most of them wins)
    const dd = Math.hypot(p.x - L.x, p.z - L.z), wide = Math.min(2.2, dist / Math.max(1, dd)); if (dd < (inRoom ? Math.max(4.2, dist / 1.25) : Math.max(4.2, dist * 0.85))) return false   // never a crop on the head: closer than planned only inside a room, where the lens goes wider by the same amount (the framing stays)
    if (hs.length && p.y < Math.max(...hs.map((f) => f(p.x, p.z))) + 1.5) return false
    for (const b of near) if (b.distanceToPoint(p) < CLR) return false   // air round the lens
    if (CLR > 0.5) { const fx = L.x - p.x, fz = L.z - p.z, fl = Math.hypot(fx, fz) || 1, c0 = new T.Vector3(); for (const b of near) { if (b.distanceToPoint(p) > 2.6) continue; b.getCenter(c0); const vx = c0.x - p.x, vz = c0.z - p.z, vl = Math.hypot(vx, vz) || 1; if ((fx * vx + fz * vz) / (fl * vl) > 0.82 && b.max.y > p.y - 2.5) return false } }   // nothing close to the lens inside the picture (a chair leg, a desk edge filling the foreground); only given up when no place is free
    const dir = L.clone().sub(p), len = dir.length(), ray = new T.Ray(p, dir.normalize()), hit = new T.Vector3()
    p.userData = { ...(p.userData ?? {}), boxBlocked: near.some((b) => { const q = ray.intersectBox(b, hit); return q && q.distanceTo(p) < len - 1.2 }) }   // rough boxes in the way: a penalty only (the real sight lines below decide; seat rows' boxes rejected every place in a cinema)

    return true }
  const score = (p, da, dk, dh) => { let s = Math.abs(da) * 0.35 + Math.abs(1 - dk) * 25 + Math.abs(dh) * 2 + (p.userData?.out ?? 0) * 300 + (p.userData?.boxBlocked ? 40 : 0)
    for (const b of near) { const dd = b.distanceToPoint(p); if (dd < 3) s += (3 - dd) * 8 }   // a clean foreground: no bin, chair or plant right in front of the lens
    if (subj) { const fx = Math.sin(subj.yaw), fz = Math.cos(subj.yaw), vx = p.x - subj.pos.x, vz = p.z - subj.pos.z, n = Math.hypot(vx, vz) || 1, dot = (fx * vx + fz * vz) / n
      s += profile ? Math.abs(dot) * 30 + (dot < -0.2 ? 60 : 0) : (1 - dot) * 22 + (dot < -0.1 ? 60 : 0) }   // the face, never the back
    return s }
  let best = null, bs = 1e9; const cands = []
  const tryP = (p) => { const v = p.clone().sub(L), dk = Math.hypot(v.x, v.z) / dist, da = (((Math.atan2(v.x, v.z) - a0) * 180) / Math.PI + 540) % 360 - 180, dh = v.y - h0
    if (!ok(p)) return; cands.push([score(p, da, dk, dh), p]) }
  const rc = new T.Raycaster(); rc.camera = globalThis.FK_CAMERA ?? null; const shown = (o) => { for (let q = o; q; q = q.parent) { if (!q.visible) return false } return true }
  const owner = (o) => { for (let q = o; q; q = q.parent) if (q.userData.castRoot) return q; return null }
  const sees = (p, target, root) => { const dir = target.clone().sub(p), len = dir.length(); rc.set(p, dir.normalize()); rc.near = 0.3; rc.far = len + 0.5
    for (const h of rc.intersectObject(scene, true)) { const o = h.object; if (!o.isMesh || (!shown(o) && !o.userData.cut) ||   /* a building's walls count even while cut away: they come back when the lens is inside */ o.userData.skyDome || o.userData.backdrop || (o.material?.transparent && (o.material.opacity ?? 1) < 0.6)) continue
      const w = owner(o); if (w === root) return true; if (h.distance > len - 0.6) return true; return false } return true }
  const faces = [...(subj?.head ? [[subj.head, subj.root], [subj.head.clone().add(new T.Vector3(0, -1.7 * (subj.root?.scale?.x ?? 1), 0)), subj.root]] : []), ...keepHeads.filter(([, r]) => r !== subj?.root)]   // the face and the chest of the person filmed: a chair back or a desk across the body is not a clear shot
  const verify = () => { cands.sort((a, b) => a[0] - b[0]); for (const [sc, p] of cands.slice(0, 40)) { if (!faces.length || faces.every(([hd, r]) => sees(p, hd, r))) { best = p; bs = sc; return true } } return false }
  // the playbook's camera first: tier 1 stays within the planned framing (angle +-40, distance +-10 %, height, lens); only
  // when no place there can see the faces does the search widen (tier 2, then 3); the first tier with a clear view wins
  const TIERS = [{ da: [0, 20, -20, 40, -40], dk: [1, 0.9, 1.1], dh: [0, 1], corners: false },
    { da: [60, -60, 85, -85], dk: [1, 0.85, 1.2], dh: [0, 2], corners: true },
    { da: [115, -115, 150, -150, 180], dk: [1, 1.3, 0.8], dh: [0, 2, 4, -1], corners: true }]
  const cutGlobal = []
  for (const tier of TIERS) {
    for (const [clr, room] of [[0.9, true], [0.4, true]]) { CLR = clr; ROOM = room; const before = cands.length
      for (const dk of tier.dk) for (const da of tier.da) for (const dh of tier.dh) { const a = a0 + (da * Math.PI) / 180; tryP(new T.Vector3(L.x + Math.sin(a) * dist * dk, L.y + h0 + dh, L.z + Math.cos(a) * dist * dk)) }
      if (tier.corners && inRoom) for (const fx of [0, 0.5, 1]) for (const fz of [0, 0.5, 1]) if (fx !== 0.5 || fz !== 0.5) tryP(new T.Vector3(inRoom.min.x + (inRoom.max.x - inRoom.min.x) * fx, Math.min(inRoom.max.y, L.y + h0), inRoom.min.z + (inRoom.max.z - inRoom.min.z) * fz))
      if (cands.length > before) break }
    cutGlobal.push(cands.length)
    if (cands.length && verify()) break }
  // the real look: the best places first, a sight line through the whole scene (people, furniture, walls) to the face of
  // the subject and of everyone the shot shows; the first place where every face really shows wins
  if (!best && cands.length) { cands.sort((a, b) => a[0] - b[0]); best = cands[0][1] }
  if (!best) best = P   // nothing passed: the planned place as it is (never the old pull-in, which once put the lens inside a head)
  if (globalThis.FK_DEBUGCAM) console.log('SMARTCAM', JSON.stringify({ look: look.map((v) => +v.toFixed(1)), cands: cands.length, faces: faces.length, best: best ? [best.x, best.y, best.z].map((v) => +v.toFixed(1)) : null }))
  return best ? [best.x, best.y, best.z] : null
}

