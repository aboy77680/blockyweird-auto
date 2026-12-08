// One-shot effects that fire on a word: sparkles, puffs, debris, music notes, feathers, confetti. Each burst is a pure
// function of its age (time since it fired) and a seed, so any frame can be drawn alone. A small pool of sprites and
// blocks lives in the scene; direct() hides them every frame and d.burst() shows the ones a burst needs.
import { T } from './core.js'

const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t }
let TEX = null
function textures() {
  if (TEX) return TEX
  TEX = {
    sparkle: tex(128, 128, (g, w) => { g.translate(w / 2, w / 2); const grd = g.createRadialGradient(0, 0, 0, 0, 0, 60); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = grd; g.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 9 : 62, a = (k * Math.PI) / 4; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r) } g.closePath(); g.fill() }),     // a 4-point star
    puff: tex(128, 128, (g, w) => { const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62); grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(0.6, 'rgba(240,240,240,0.55)'); grd.addColorStop(1, 'rgba(230,230,230,0)'); g.fillStyle = grd; g.fillRect(0, 0, w, w) }),
    note: tex(128, 128, (g) => { g.fillStyle = '#1b1b22'; g.font = 'bold 104px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 64, 70) }),
    feather: tex(64, 160, (g) => { g.fillStyle = '#ffe27a'; g.beginPath(); g.ellipse(32, 80, 22, 74, 0, 0, 7); g.fill(); g.strokeStyle = '#d9a514'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 8); g.lineTo(32, 156); g.stroke() }),
    dot: tex(32, 32, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32) }),
    glow: tex(64, 64, (g) => { const grd = g.createRadialGradient(32, 32, 0, 32, 32, 31); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,1)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, 64, 64) }),   // a round glowing dot (tinted)
    cloud: tex(256, 256, (g) => { for (const [x, y, r] of [[128, 140, 70], [80, 150, 52], [176, 150, 52], [104, 104, 50], [156, 104, 50], [128, 86, 44]]) { const grd = g.createRadialGradient(x, y, r * 0.2, x, y, r); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.75, 'rgba(250,250,252,0.95)'); grd.addColorStop(1, 'rgba(240,242,246,0)'); g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() } }),   // a soft cartoon cloud
    heart: tex(128, 128, (g) => { g.fillStyle = '#ff5c9a'; g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.moveTo(64, 112); g.bezierCurveTo(8, 72, 14, 18, 64, 40); g.bezierCurveTo(114, 18, 120, 72, 64, 112); g.closePath(); g.fill(); g.stroke() }),
    star: tex(128, 128, (g) => { g.translate(64, 66); g.fillStyle = '#ffd83a'; g.strokeStyle = '#c99a00'; g.lineWidth = 5; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 22 : 54, a = (k * Math.PI) / 5; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r) } g.closePath(); g.fill(); g.stroke() }),
  }
  return TEX
}
const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return Math.abs(h) || 1 }

function pool(scene) {
  if (scene.userData.burstPool) return scene.userData.burstPool
  const P = { sprites: [], blocks: [], used: 0, usedB: 0 }
  for (let i = 0; i < 160; i++) { const s = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false })); s.visible = false; s.userData.carried = true; s.renderOrder = 5; scene.add(s); P.sprites.push(s) }
  for (let i = 0; i < 40; i++) { const b = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ roughness: 0.8 })); b.castShadow = true; b.visible = false; b.userData.carried = true; scene.add(b); P.blocks.push(b) }
  return (scene.userData.burstPool = P)
}
/** Hide every burst piece; direct() calls this at the start of each frame. */
export function resetBursts(scene) { const P = scene?.userData.burstPool; if (!P) return; for (const s of P.sprites) s.visible = false; for (const b of P.blocks) b.visible = false; P.used = 0; P.usedB = 0 }

const KINDS = {
  // [life (s), count, sprite texture | 'block']
  sparkle: { life: 0.9, n: 14, tex: 'sparkle' },
  puff: { life: 0.8, n: 10, tex: 'puff' },
  notes: { life: 1.6, n: 4, tex: 'note' },
  feathers: { life: 2.2, n: 8, tex: 'feather' },
  confetti: { life: 1.8, n: 30, tex: 'dot' },
  debris: { life: 1.4, n: 10, tex: 'block' },
  poof: { life: 0.75, n: 24, tex: 'cloud' },     // the signature: a white cloud covers it (0.25 s), then glowing yellow dots scatter and fade
  hearts: { life: 2, n: 5, tex: 'heart' },      // pink hearts rising
  dizzy: { life: 1.6, n: 4, tex: 'star' },      // stars circling a head
}
/**
 * Show a burst of `kind` at world [x, y, z], `age` seconds after it fired (draw nothing before it fires or after it ends).
 * opts: { n, size (studs), color, spread (studs), seed, g (gravity for debris), floor (y the debris lands on) }.
 */
export function burstAt(scene, kind, age, [x, y, z], o = {}) {
  const K = KINDS[kind]; if (!K) throw new Error(`burst: unknown kind "${kind}". Use ${Object.keys(KINDS).join(', ')}.`)
  if (age < 0 || age > (o.life ?? K.life)) return
  const P = pool(scene), T_ = textures(), base = o.seed ?? hash(kind + x.toFixed(1) + z.toFixed(1)), n = o.n ?? K.n, life = o.life ?? K.life, k = age / life, size = o.size ?? 1, spread = o.spread ?? 1.6
  for (let i = 0; i < n; i++) {
    const r = rnd(base + i * 7919)   // each particle its own seeded numbers: no flicker
    const a = r() * Math.PI * 2, e = r() * 0.9 + 0.1, sp = (0.6 + r()) * spread, delay = r() * life * 0.25, ai = Math.max(0, age - delay), ki = Math.min(1, ai / (life - delay))
    if (age < delay) continue
    if (K.tex === 'block') {
      if (P.usedB >= P.blocks.length) break; const b = P.blocks[P.usedB++], g = o.g ?? 40, vx = Math.cos(a) * sp * 4, vz = Math.sin(a) * sp * 4, vy = 6 + e * 10
      const yy = Math.max(o.floor ?? 0, y + vy * ai - (g * ai * ai) / 2) + 0.15 * size
      b.visible = true; b.position.set(x + vx * ai, yy, z + vz * ai); b.scale.setScalar(size * (0.25 + 0.3 * r())); b.rotation.set(ai * (3 + 6 * e), ai * 4 * e, ai * 2); b.material.color.set(o.color ?? (i % 2 ? '#8a8f99' : '#b5a48a')); continue
    }
    if (P.used >= P.sprites.length) break
    if (kind === 'poof') {   // 7 cloud puffs, then the rest are glowing yellow dots that scatter
      const s = P.sprites[P.used++], m = s.material, cloud = i < 7, rr = rnd(base + i * 104729); m.blending = cloud ? T.NormalBlending : T.AdditiveBlending; m.needsUpdate = true
      if (cloud) { const ang = (i / 7) * Math.PI * 2 + rr(), d0 = i ? 0.55 * size : 0, grow = Math.min(1, age / 0.1), fade = 1 - Math.max(0, (age - 0.22) / 0.2)
        m.map = T_.cloud; m.color.set('#ffffff'); s.position.set(x + Math.cos(ang) * d0 * (0.6 + 0.6 * grow), y + Math.sin(ang) * d0 * 0.7 + age * 0.6, z + 0.05 * i); const sc = size * (i ? 1.5 : 2.3) * (0.4 + 0.6 * grow) * (1 + age * 0.4); s.scale.set(sc, sc, 1); m.opacity = Math.max(0, fade); s.visible = fade > 0.01 }
      else { const st = 0.16 + rr() * 0.06, aa = age - st, ang = rr() * Math.PI * 2, el = (rr() - 0.4) * 1.6, sp2 = (1.2 + rr() * 1.6) * size, kk = Math.min(1, Math.max(0, aa / 0.5))
        m.map = T_.glow; m.color.set(rr() < 0.3 ? '#fff6b0' : '#ffd21f'); const out = 1 - (1 - kk) ** 2; s.position.set(x + Math.cos(ang) * sp2 * out, y + el * sp2 * out * 0.8, z + Math.sin(ang) * sp2 * out); const sc = size * (0.14 + rr() * 0.16) * (1 - kk * 0.6); s.scale.set(sc, sc, 1); m.opacity = 1 - kk; s.visible = aa > 0 && kk < 1 }
      continue
    }
    if (kind === 'hearts' || kind === 'dizzy') {
      const s = P.sprites[P.used++], m = s.material; m.map = T_[K.tex]; m.color.set('#ffffff'); m.blending = T.NormalBlending; m.needsUpdate = true
      if (kind === 'hearts') { const st = i * 0.18, aa = age - st, kk = aa / (life - st); s.position.set(x + Math.sin(i * 2.1) * spread * 0.5 + Math.sin(aa * 3 + i) * 0.25, y + aa * 1.4, z + Math.cos(i * 1.7) * 0.4); const pop = Math.min(1, aa / 0.15), sc = size * 0.55 * (pop < 1 ? pop * 1.2 : 1 + 0.06 * Math.sin(aa * 9)); s.scale.set(sc, sc, 1); m.opacity = 1 - Math.max(0, kk - 0.75) / 0.25; s.visible = aa > 0 && kk < 1 }
      else { const ang = age * 5 + (i / n) * Math.PI * 2; s.position.set(x + Math.cos(ang) * 0.9 * size, y + 0.15 * Math.sin(age * 9 + i), z + Math.sin(ang) * 0.9 * size); const sc = size * 0.32; s.scale.set(sc, sc, 1); m.rotation = age * 4; m.opacity = 1 - Math.max(0, k - 0.8) / 0.2; s.visible = true }
      continue
    }
    const s = P.sprites[P.used++], m = s.material; m.map = T_[K.tex]; m.color.set(o.color ?? (kind === 'confetti' ? ['#ff4f7a', '#ffd23f', '#3fb6e8', '#5ad16b', '#b06bff'][i % 5] : '#ffffff')); m.blending = kind === 'sparkle' ? T.AdditiveBlending : T.NormalBlending; m.needsUpdate = true
    let px = x, py = y, pz = z, sc = size, op = 1
    if (kind === 'sparkle') { px += Math.cos(a) * sp * ki; pz += Math.sin(a) * sp * ki; py += (r() - 0.3) * spread * 1.2 * ki + ki * 0.6; sc = size * (0.35 + 0.5 * e) * Math.sin(Math.PI * Math.min(1, ki * 1.15)); op = 1 }
    else if (kind === 'puff') { px += Math.cos(a) * sp * 0.6 * Math.sqrt(ki); pz += Math.sin(a) * sp * 0.6 * Math.sqrt(ki); py += ki * 1.2 * e; sc = size * (0.8 + 1.6 * ki); op = (1 - ki) * 0.85 }
    else if (kind === 'notes') { px += Math.sin(ai * 3 + i) * 0.5 + (i - 1.5) * 0.6; py += ki * 3 + 0.5; sc = size * 0.7; op = 1 - ki * ki }
    else if (kind === 'feathers') { px += Math.cos(a) * sp * 0.8 + Math.sin(ai * 2.4 + i) * 0.7; pz += Math.sin(a) * sp * 0.8; py += 1.2 - ki * 3.2; sc = size * 0.6; op = 1 - Math.max(0, ki - 0.7) / 0.3; m.rotation = Math.sin(ai * 3 + i) * 0.8 }
    else if (kind === 'confetti') { const g = 8; px += Math.cos(a) * sp * 2 * ki; pz += Math.sin(a) * sp * 2 * ki; py += (5 + e * 4) * ai - (g * ai * ai) / 2; py = Math.max(o.floor ?? 0, py); sc = size * 0.18; m.rotation = ai * 8 * e; op = 1 - Math.max(0, ki - 0.8) / 0.2 }
    s.visible = sc > 0.01 && op > 0.01; s.position.set(px, py, pz); s.scale.set(sc, kind === 'feathers' ? sc * 2.4 : sc, 1); m.opacity = Math.max(0, op)
  }
}

/**
 * Lasting effects (not one-shot): fire and smoke at world [x, y, z] at time t (seconds), each particle a pure function of
 * time and its seed (no flicker, any frame drawn alone). fire: flames that rise, shrink and turn yellow -> orange -> red,
 * with smoke above; smoke: grey puffs that rise, widen and fade. size: studs (1 = a campfire, 3 = a burning car).
 */
export function loopFx(scene, kind, t, [x, y, z], o = {}) {
  const P = pool(scene), T_ = textures(), size = o.size ?? 1, base = o.seed ?? hash(kind + x.toFixed(1) + z.toFixed(1))
  const flame = (i) => { if (P.used >= P.sprites.length) return; const r = rnd(base + i * 7919), per = 0.55 + r() * 0.35, ph = ((t / per) + r()) % 1, s = P.sprites[P.used++], m = s.material
    m.map = T_.glow; m.blending = T.AdditiveBlending; m.needsUpdate = true; const col = ph < 0.35 ? '#fff2a0' : ph < 0.7 ? '#ffa531' : '#ff4b1f'; m.color.set(col)
    const a = r() * Math.PI * 2, rad = (0.15 + r() * 0.45) * size * (1 - ph * 0.6); s.position.set(x + Math.cos(a) * rad + Math.sin(t * 7 + i) * 0.08 * size, y + ph * 2.2 * size, z + Math.sin(a) * rad)
    const sc = size * (1.15 - ph * 0.85) * (0.8 + r() * 0.5); s.scale.set(sc, sc * 1.35, 1); m.opacity = Math.min(1, (1 - ph) * 1.4); s.visible = true }
  const puff = (i, y0, rise, dark) => { if (P.used >= P.sprites.length) return; const r = rnd(base + 50000 + i * 104729), per = 2.2 + r() * 1.2, ph = ((t / per) + r()) % 1, s = P.sprites[P.used++], m = s.material
    m.map = T_.puff; m.blending = T.NormalBlending; m.needsUpdate = true; m.color.set(dark ? '#4a4a50' : '#9a9aa2')
    s.position.set(x + (r() - 0.5) * size + Math.sin(t * 0.8 + i) * 0.4 * size * ph, y0 + ph * rise * size, z + (r() - 0.5) * size * 0.6); const sc = size * (1 + ph * 2.4); s.scale.set(sc, sc, 1); m.opacity = 0.55 * Math.sin(Math.PI * ph); s.visible = true }
  if (kind === 'fire') { for (let i = 0; i < (o.n ?? 18); i++) flame(i); for (let i = 0; i < 6; i++) puff(i, y + 2 * size, 4, true) }
  else if (kind === 'smoke') for (let i = 0; i < (o.n ?? 10); i++) puff(i, y, 5, false)
  else throw new Error(`loopFx: unknown kind "${kind}". Use fire, smoke.`)
}
export const LOOP_FX = ['fire', 'smoke']

