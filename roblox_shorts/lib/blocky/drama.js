// Drama lighting (story.json "lighting": "drama" | "drama-day"): the Faceless Kit "Drama" look on the v3.5 engine.
// The game's own lights are dimmed to a low ambience, then a three-light studio rig follows whoever the shot films:
// a warm key spot from high front-side (the only shadow), a cool rim from behind on the other side, a soft blue fill.
// Exposure is fixed (auto exposure would brighten the dark set back up). The overlay adds a warm wash, a vignette and grain.
// Every frame is still a pure function of the camera and the subject: the rig is placed fresh each frame.
import { T } from './core.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

// two moods: "drama" = a dark set lit only by the rig (indoors); "drama-day" = the sun and sky stay (lower, warmer: set
// "look": { "time": "golden" }), the rig adds a soft warm key on faces and a strong cool rim that lifts people off the bright background
export const MODES = {
  drama: { dim: 0.1, env: 0.03, bounce: 0.05, sky: '#0e0f13', fog: false, exposure: 1.0,
    key: ['#ffb35c', 8.0], rim: ['#6fa8ff', 7.0], fill: ['#8899bb', 0.8], wash: 0.12, vignette: 0.6 },
  'drama-day': { dim: 0.7, env: null, bounce: 0.15, sky: null, fog: true, exposure: null,
    key: ['#ffc98a', 3.0], rim: ['#d6e6ff', 10.0], fill: ['#8899bb', 0], wash: 0.1, vignette: 0.38,
    // inside a room by day: the window daylight stays, the lamps drop to 40 %, exposure fixed (auto exposure flattened it
    // back to the plain game look), a stronger warm key so the actors glow against a softer room
    indoor: { dim: 0.28, exposure: 0.72, key: ['#ffc07a', 8.0], rim: ['#cfe0ff', 8.0], fill: ['#99aabb', 0.5], vignette: 0.45, wash: 0.12 } },
}
export const DRAMA = MODES.drama
const DECAY = 1.6   // every rig light fades with distance: strength is set at the subject, things twice as far get a third, past 2.2x nothing

const rigOf = (scene) => scene.userData.dramaRig ??= (() => {
  const key = new T.SpotLight('#ffffff', 1, 0, 0.32, 0.75, DECAY)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.bias = -0.0004
  key.shadow.camera.near = 1; key.shadow.camera.far = 60
  const rim = new T.SpotLight('#ffffff', 1, 0, 0.16, 0.6, DECAY)
  const fill = new T.PointLight('#ffffff', 1, 0, DECAY)
  for (const l of [key, rim, fill]) l.userData.dramaRig = true
  scene.add(key, key.target, rim, rim.target, fill)
  return { key, rim, fill }
})()

// glossy toy plastic: the Drama look's characters are smooth (roughness 0.25-0.35), so the key light leaves a small shine on
// the forehead and the clothes. v3.5's are matte (0.86-0.95) for daylight. Applied once per material, people only.
let STUDIO = null   // a soft light-box reflection only the characters see: their plastic reads as shiny from every angle
const gloss = (m, renderer) => { if (!m || m.userData?.dramaGloss || m.transparent || !(m.isMeshStandardMaterial)) return
  if (!STUDIO && renderer) { const pm = new T.PMREMGenerator(renderer); STUDIO = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose() }
  m.userData = { ...m.userData, dramaGloss: true }; m.roughness = Math.min(m.roughness ?? 1, 0.38)
  if (STUDIO) { m.envMap = STUDIO; m.envMapIntensity = 0.3 }
  if (m.isMeshPhysicalMaterial) { m.clearcoat = Math.max(m.clearcoat ?? 0, 0.6); m.clearcoatRoughness = 0.15 }
  m.needsUpdate = true }

/** Before the frame is drawn: dim the game's lights, place the rig on the shot's subject. Returns undo(). */
export function dramaBegin(scene, camera, mode = 'drama', renderer = null) {
  const M0 = MODES[mode] ?? MODES.drama, L0 = globalThis.FK_LOOK
  // filming inside a room: the same room boxes the engine bakes its bounce light from (camera.js bakeProbes)
  const P0 = Array.isArray(L0) ? new T.Vector3(...L0) : null, cp = camera.position
  const inside = !!P0 && [...(scene.userData.roomBoxes ?? []), ...(scene.userData.probe?.rooms ?? []).map((r) => r.box)].some((b) => b.containsPoint(P0) || b.containsPoint(cp))
  const M = inside && M0.indoor ? { ...M0, ...M0.indoor } : M0
  if (M.bounce != null) globalThis.FK_PROBE = { ...(globalThis.FK_PROBE ?? {}), room: M.bounce, glass: 0.2 }
  const R = rigOf(scene), saved = []
  const bg = scene.background; if (M.sky && (!bg || bg.isColor)) scene.background = new T.Color(M.sky)
  scene.traverse((o) => { if (o.isLight && !o.userData.dramaRig) { saved.push([o, o.intensity]); o.intensity *= M.dim }
    if (o.userData.castRoot) o.traverse((m) => { if (m.isMesh) for (const x of [].concat(m.material)) gloss(x, renderer) }) })
  const env = scene.environmentIntensity; if (M.env != null) scene.environmentIntensity = Math.min(env ?? 1, M.env)
  const fog = scene.fog; if (!M.fog) scene.fog = null
  const L = globalThis.FK_LOOK, S = Array.isArray(L) ? new T.Vector3(...L) : camera.position.clone().add(camera.getWorldDirection(new T.Vector3()).multiplyScalar(10))
  const d = S.clone().sub(camera.position).setY(0); if (d.lengthSq() < 1e-6) d.set(0, 0, -1); d.normalize()
  const r = new T.Vector3().crossVectors(d, new T.Vector3(0, 1, 0)).normalize(), dist = Math.max(8, camera.position.distanceTo(S))
  const at = (f, s, u) => S.clone().addScaledVector(d, f).addScaledVector(r, s).add(new T.Vector3(0, u, 0))
  R.key.position.copy(at(-dist * 0.55, dist * 0.45, dist * 0.55 + 3)); R.key.target.position.copy(S)
  R.rim.position.copy(at(dist * 0.6, -dist * 0.35, 4.2)); R.rim.target.position.copy(S).add(new T.Vector3(0, 3.0, 0))   // from behind, nearly level with the heads: it traces their outline and fades out before it reaches the floor in front
  R.fill.position.copy(at(-dist * 0.6, -dist * 0.6, dist * 0.35 + 3))   // high enough that it fills faces, not a pool on the floor
  for (const l of [R.key, R.rim]) l.target.updateMatrixWorld()
  for (const [l, [c, k]] of [[R.key, M.key], [R.rim, M.rim], [R.fill, M.fill]]) { const r0 = l.position.distanceTo(S); l.color.set(c); l.intensity = k * Math.pow(r0, DECAY); l.distance = r0 * 2.2; l.visible = k > 0 }
  globalThis.FK_DRAMA_INSIDE = inside
  const exp = globalThis.FK_EXPOSURE; if (M.exposure != null) globalThis.FK_EXPOSURE = M.exposure
  return () => { for (const [o, i] of saved) o.intensity = i; scene.environmentIntensity = env; scene.fog = fog; scene.background = bg; globalThis.FK_EXPOSURE = exp }
}

const grains = []
const grain = (seed) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), img = g.createImageData(256, 256); let x = seed * 9301 + 49297
  for (let i = 0; i < img.data.length; i += 4) { x = (x * 9301 + 49297) % 233280; const v = (x / 233280) * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255 } g.putImageData(img, 0, 0); return c }

/** Over the drawn picture (before captions): warm wash, vignette, film grain. */
export function dramaFinish(ctx, W, H, t = 0, mode = 'drama') {
  const M = { ...(MODES[mode] ?? MODES.drama), ...(globalThis.FK_DRAMA_INSIDE ? (MODES[mode]?.indoor ?? {}) : {}) }
  ctx.save()
  ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(255,170,90,${M.wash})`; ctx.fillRect(0, 0, W, H)
  ctx.globalCompositeOperation = 'source-over'
  const v = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.2, W / 2, H * 0.46, H * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${M.vignette})`)
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H)
  while (grains.length < 6) grains.push(grain(grains.length + 1))
  ctx.globalAlpha = 0.07; ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = ctx.createPattern(grains[Math.floor(t * 24) % 6], 'repeat'); ctx.fillRect(0, 0, W, H)
  ctx.restore()
}
