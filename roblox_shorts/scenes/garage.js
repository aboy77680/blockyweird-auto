// The vehicle viewer (v3.8): every road vehicle alone on an open lot, its driver seated by the engine's own rule
// (addDriver / seatDriver in city.js, DRIVERS in places.js: exactly what street traffic in a story gets), the camera
// circling from the front three-quarter round to the driver's side. Used to check that every model's driver sits right.
// Run it from a workspace whose story.json lines all say "scene": "garage".
import { setThree, T, renderShot, loadFonts, direct, world } from '../lib/blocky/index.js'
import { vehicle, VEHICLE_MODELS } from '../lib/blocky/places.js'
import { loadModels } from '../lib/blocky/models.js'
import { addDriver, seatDriver } from '../lib/blocky/city.js'
import { crowdFor } from '../lib/blocky/roles.js'

export const KINDS = ['bus', 'minivan', 'pickup', 'convertible', 'limo', 'sedan', 'taxi', 'ev', 'sports', 'policesuv', 'van', 'tow', 'suv', 'icecream']
const PAINT = ['#d8433b', '#2f5aa8', '#f4f4f4', '#2e9c6a', '#f2c230', '#7fd6ff']

export default {
  async create({ THREE, scene }) {
    setThree(THREE)
    await loadFonts()
    try { await loadModels([...new Set(Object.values(VEHICLE_MODELS))]) } catch {}
    const w = world({ kind: 'city', theme: 'sunny', seed: 12 }); scene.add(w.root); scene.fog = w.fog; w.clear(0, 0, 70)
    const lot = new T.Group(); lot.position.set(0, 0, 0); scene.add(lot)
    const roles = crowdFor(['street'], KINDS.length, 7), cars = [], drivers = []
    KINDS.forEach((k, i) => { const v = vehicle(k, PAINT[i % PAINT.length]); v.userData.storyThing = k; lot.add(v);   /* the scene's own subjects: the shot-hold rule must not keep a car hidden after its turn */ const c = addDriver(v, roles[i], 'driver' + i, 900 + i); cars.push({ k, v }); if (c) drivers.push(c) })
    return { cars, drivers, w }
  },
  update(env) {
    const S = env.state, t = env.globalT ?? env.raw ?? 0, SEG = (globalThis.DUR ?? 19.6) / S.cars.length
    const seg = Math.min(S.cars.length - 1, Math.floor(t / SEG)), u = Math.min(1, (t - seg * SEG) / SEG)
    const d = direct(env, S.drivers)
    S.cars.forEach(({ v }, i) => { v.visible = i === seg })
    const { k, v } = S.cars[seg]; S.kind = k
    seatDriver(d, v)
    v.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(v), size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3())
    const D0 = v.userData.driver, head = D0 ? new T.Box3().setFromObject(D0.c.parts.head).getCenter(new T.Vector3()) : mid.clone().setY(box.min.y + size.y * 0.6)
    // first half: the whole vehicle from the front three-quarter; second half: close on the driver through the side window.
    // The driver's side is the car's left (+x when it faces +z).
    if (!S.logged?.[k]) { (S.logged ??= {})[k] = 1; console.error('GARAGE', k, 'box', box.min.toArray().map((x) => x.toFixed(1)).join(','), box.max.toArray().map((x) => x.toFixed(1)).join(','), 'driver', !!D0) }
    const put = (p, l, fov) => { const cam = env.camera; cam.position.set(...p); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(...l); cam.updateMatrixWorld(true) }   // a viewer: the lens goes exactly here (the story camera's safety rules would swing it off the car)
    if (u < 0.5) { const a = ((30 + 30 * u) * Math.PI) / 180, R = Math.max(size.z, size.x) * 0.85 + 6
      put([mid.x + Math.sin(a) * R, mid.y + size.y * 0.45, mid.z + Math.cos(a) * R], [mid.x, mid.y, mid.z], 42) }
    else { const a = ((60 + 40 * (u - 0.5)) * Math.PI) / 180, R = 11
      put([head.x + Math.sin(a) * R, head.y + 1.2, head.z + Math.cos(a) * R], [head.x, head.y - 0.4, head.z], 40) }
  },
  render({ renderer, scene, camera }) { renderer.toneMapping = T.NoToneMapping; renderShot(renderer, scene, camera, {}) },
  overlay(env) { const { ctx, W, H, state } = env; if (!state?.kind) return; const D0 = state.cars.find((c) => c.k === state.kind)?.v.userData.driver
    ctx.save(); ctx.textAlign = 'center'; ctx.font = `900 ${Math.round(W * 0.08)}px "Lilita One", Montserrat`; ctx.lineWidth = W * 0.014; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff'
    ctx.strokeText(state.kind.toUpperCase(), W / 2, H * 0.12); ctx.fillText(state.kind.toUpperCase(), W / 2, H * 0.12)
    ctx.font = `700 ${Math.round(W * 0.035)}px Montserrat`; ctx.lineWidth = W * 0.008; const sub = D0 ? `driver: arms ${D0.arms ?? D0.want ?? 'wheel'}` : 'no driver (solid body or no glass)'
    ctx.strokeText(sub, W / 2, H * 0.165); ctx.fillText(sub, W / 2, H * 0.165); ctx.restore() },
}
