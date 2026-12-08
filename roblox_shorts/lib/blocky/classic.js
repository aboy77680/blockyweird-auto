// The classic avatar: six blocky parts, a rounded cylinder head with a flat pixel face, printed clothes and sculpted hair.
// Matched part by part against a real viral short (videos/reference/nn3_MOuxoho). Units are studs: the torso is 2 wide,
// 2 tall, 1 deep; arms and legs are 1 x 2 x 1; the head is 1.24 across. three.js axes: Y up, the character faces +Z.
// Works with the collision check (parts: torso, head, armL, armR, legL, legR, soleL, soleR).
import { resolvePair, isPair, talkFor, faceFor } from './facepair.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { T, D } from './core.js'

// ---------- small helpers ----------
function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
  return t
}
// ---- classic Roblox clothing templates (the 585 x 559 Shirt / Pants images every classic outfit is made of)
// Regions [x, y, w, h] of the standard template. A shirt covers the torso and both arms; pants cover the legs (and the
// bottom of the torso, under the shirt). loadTemplate(url) first, then Classic({ template: { shirt, pants } }).
const TPL = { torso: { front: [231, 74, 128, 128], back: [427, 74, 128, 128], right: [165, 74, 64, 128], left: [361, 74, 64, 128], up: [231, 8, 128, 64] },
  armR: { front: [217, 355, 64, 128], back: [85, 355, 64, 128], left: [151, 355, 64, 128], right: [19, 355, 64, 128], up: [217, 289, 64, 64] },
  armL: { front: [308, 355, 64, 128], back: [440, 355, 64, 128], left: [506, 355, 64, 128], right: [374, 355, 64, 128], up: [308, 289, 64, 64] } }
const TEMPLATES = {}
/** Load a clothing template image (a URL the page can read: a file in the project, e.g. 'clothes/shirt.png'). */
export async function loadTemplate(url) { if (TEMPLATES[url]) return TEMPLATES[url]; const i = new Image(); i.crossOrigin = 'anonymous'; await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = url }); return (TEMPLATES[url] = i) }
function tplTex(imgs, r, w = 256, h = 512, under = null) { return canvas(w, h, (g) => { g.imageSmoothingEnabled = true; if (under) { g.fillStyle = under; g.fillRect(0, 0, w, h) }   /* skin shows where the template is see-through (a sleeveless top) */ for (const im of imgs) if (im) { const I = typeof im === 'string' ? TEMPLATES[im] : im; if (I) g.drawImage(I, r[0], r[1], r[2], r[3], 0, 0, w, h) } }) }
const shade = (hex, k) => { const c = new T.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString() }
// smooth toy plastic: a clear coat gives the small bright highlight on edges without greying the colour
const mat = (map) => new T.MeshPhysicalMaterial({ map, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 })   // v3.8: glossy toy plastic (catches the window light and the room)
const flat = (color) => new T.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 })
/** Soft light and dark patches: the washed, slightly shiny look of the printed clothes. */
function mottle(g, w, h, color, r, n = 26, amt = 0.3) {
  g.fillStyle = color; g.fillRect(0, 0, w, h)
  for (let i = 0; i < n * 2; i++) {
    const x = r() * w, y = r() * h, rad = (0.03 + r() * 0.1) * Math.max(w, h), light = r() < 0.55
    const gr = g.createRadialGradient(x, y, 0, x, y, rad)
    gr.addColorStop(0, light ? `rgba(255,255,255,${amt * 0.55})` : `rgba(0,0,0,${amt})`); gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
  }
}
/** Shading painted into the cloth, so a part never reads as one flat colour: lighter up top, darker toward the bottom and the edges. */
function shadeFace(g, w, h, amt = 1) {
  const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, `rgba(255,255,255,${0.03 * amt})`); v.addColorStop(0.35, 'rgba(255,255,255,0)'); v.addColorStop(1, `rgba(0,0,0,${0.3 * amt})`); g.fillStyle = v; g.fillRect(0, 0, w, h)
  for (const [x0, x1] of [[0, w * 0.2], [w, w * 0.8]]) { const e = g.createLinearGradient(x0, 0, x1, 0); e.addColorStop(0, `rgba(0,0,0,${0.2 * amt})`); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(0, 0, w, h) }
}
/** A ribbed band (cuffs, hems): thin vertical lines. */
function ribs(g, x, y, w, h, color) {
  g.fillStyle = shade(color, 0.86); g.fillRect(x, y, w, h)
  g.strokeStyle = shade(color, 0.6); g.lineWidth = 2
  for (let i = x + 3; i < x + w; i += 7) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke() }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y, w, 3)
}
function star(g, x, y, r, rot = 0) {
  g.beginPath()
  for (let i = 0; i < 10; i++) { const a = rot + (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr) }
  g.closePath()
}

// ---------- clothes: printed textures on the boxes ----------
/** top: { kind: 'jacket' | 'hoodie' | 'tee' | 'plaid' | 'suit' | 'zip' | 'denim' (stripes: true) | 'vest' | 'uniform' | 'letter' (text) | 'stripes', color, inner?, print?: 'stars' | 'none', seed? } */
/** Real-clothes shading: soft vertical creases (darker) and ridges (lighter), heavier near seams and hems. */
function folds(g, w, h, r, amt = 1) { amt *= 0.35   // the OG look: flat clothes, just a hint of fabric
  g.save()
  for (let i = 0; i < 9; i++) { const x = r() * w, wd = 18 + r() * 46, dark = r() < 0.6, a = (dark ? 0.16 : 0.09) * amt * (0.5 + r())
    const grd = g.createLinearGradient(x - wd, 0, x + wd, 0); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.5, dark ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`); grd.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grd; g.beginPath(); const y0 = r() * h * 0.3, y1 = h * (0.55 + r() * 0.45), lean = (r() - 0.5) * 60; g.moveTo(x - wd, y0); g.lineTo(x + wd, y0); g.lineTo(x + wd + lean, y1); g.lineTo(x - wd + lean, y1); g.closePath(); g.fill() }
  const hem = g.createLinearGradient(0, h * 0.82, 0, h); hem.addColorStop(0, 'rgba(0,0,0,0)'); hem.addColorStop(1, `rgba(0,0,0,${0.14 * amt})`); g.fillStyle = hem; g.fillRect(0, h * 0.82, w, h * 0.18)
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.025 + r() * 0.04})`; g.fillRect(r() * w, r() * h, 2, 2) }   // weave
  g.restore()
}
/** Fair Isle knit: bands of tiny diamonds, zigzags and a motif row on a knitted base. */
function fairIsle(g, w, h, c, inner, r) {
  mottle(g, w, h, c, r, 20, 0.05); const dk = inner, lt = shade(c, 1.35)
  const band = (y, kind) => { g.fillStyle = dk; for (let x = 0; x < w + 32; x += 32) { if (kind === 0) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y - 14); g.lineTo(x + 32, y); g.lineTo(x + 16, y + 14); g.closePath(); g.fill() }
      else if (kind === 1) { g.fillRect(x, y - 4, 14, 8) } else { g.beginPath(); g.moveTo(x, y + 10); g.lineTo(x + 16, y - 10); g.lineTo(x + 32, y + 10); g.lineWidth = 6; g.strokeStyle = dk; g.stroke() } } }
  for (const [y, k] of [[70, 2], [110, 0], [150, 1], [250, 0], [300, 2], [400, 1], [440, 0]]) band(y, k)
  g.fillStyle = lt; for (let x = 20; x < w; x += 64) { g.fillRect(x, 196, 10, 26); g.fillRect(x - 8, 204, 26, 10) }   // a row of little crosses
  g.strokeStyle = 'rgba(0,0,0,0.1)'; g.lineWidth = 2; for (let x = 6; x < w; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() }   // knit ribs
}
function topTextures(top, skin) {
  const c = top.color ?? '#0e21a4', inner = top.inner ?? '#eeeeee', r = rng(top.seed ?? 3)
  const bare = top.kind === 'muscle' || top.kind === 'tank'   // skin shows on the body
  const base = (g, w, h) => {
    if (top.kind === 'muscle') { g.fillStyle = skin; g.fillRect(0, 0, w, h) }
    else if (top.kind === 'fairisle') fairIsle(g, w, h, c, inner, r)
    else if (top.kind === 'tracksuit' || top.kind === 'graphic') { mottle(g, w, h, c, r, 16, 0.04) }
    else if (top.kind === 'argyle') { mottle(g, w, h, c, r, 20, 0.04); const dc = top.inner ?? shade(c, 0.72); for (let y = -40; y < h + 80; y += 96) for (let x = (Math.round(y / 96) % 2) * 48 - 48; x < w + 96; x += 96) { g.fillStyle = dc; g.beginPath(); g.moveTo(x, y - 48); g.lineTo(x + 48, y); g.lineTo(x, y + 48); g.lineTo(x - 48, y); g.closePath(); g.fill() } g.strokeStyle = top.line ?? 'rgba(255,255,255,0.55)'; g.lineWidth = 3; for (let x = -h; x < w + h; x += 96) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke(); g.beginPath(); g.moveTo(x + h, 0); g.lineTo(x, h); g.stroke() } }   // argyle: diamonds and thin crossing lines
    else if (top.kind === 'sweater') { mottle(g, w, h, c, r, 20, 0.04); g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3; for (let x = 8; x < w; x += 18) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() } }   // knit ribs
    else if (top.kind === 'plaid') {
      g.fillStyle = c; g.fillRect(0, 0, w, h)
      for (let i = 0; i < w; i += 64) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(i, 0, 26, h); g.fillRect(0, i, w, 26); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(i + 40, 0, 6, h); g.fillRect(0, i + 40, w, 6) }
    } else mottle(g, w, h, c, r, 20, top.kind === 'jacket' ? 0.05 : 0.025)
  }
  const crop = (g, w, h) => { if (top.crop) { g.fillStyle = skin; g.fillRect(0, h * 0.58, w, h); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * 0.58 - 6, w, 6) } } // crop: true shows the waist
  const hem = (g, w, h) => { if (top.kind === 'jacket' || top.kind === 'hoodie' || top.kind === 'zip') ribs(g, 0, h - 54, w, 54, c) }
  const front = canvas(512, 512, (g, w, h) => {
    base(g, w, h)
    if (top.kind === 'jacket') {
      // open collar with the inner shirt, then the zip
      g.fillStyle = inner; g.beginPath(); g.moveTo(206, 0); g.lineTo(306, 0); g.lineTo(256, 96); g.closePath(); g.fill()
      g.strokeStyle = shade(c, 0.55); g.lineWidth = 9; g.beginPath(); g.moveTo(202, 0); g.lineTo(256, 100); g.lineTo(310, 0); g.stroke()
      g.strokeStyle = '#c9cede'; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 98); g.lineTo(256, h); g.stroke()
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(256, 98); g.lineTo(256, h); g.stroke(); g.setLineDash([])
    } else if (top.kind === 'suit' || top.kind === 'school') {
      // shirt and tie in the opening, dark lapels, three buttons, a belt line
      g.fillStyle = inner; g.beginPath(); g.moveTo(176, 0); g.lineTo(336, 0); g.lineTo(256, 190); g.closePath(); g.fill()
      g.fillStyle = shade(inner, 0.86); g.beginPath(); g.moveTo(176, 0); g.lineTo(226, 0); g.lineTo(250, 62); g.lineTo(214, 84); g.closePath(); g.fill(); g.beginPath(); g.moveTo(336, 0); g.lineTo(286, 0); g.lineTo(262, 62); g.lineTo(298, 84); g.closePath(); g.fill()
      g.fillStyle = top.tie ?? shade(c, 0.62); g.beginPath(); g.moveTo(240, 22); g.lineTo(272, 22); g.lineTo(266, 60); g.lineTo(282, 150); g.lineTo(256, 186); g.lineTo(230, 150); g.lineTo(246, 60); g.closePath(); g.fill()
      for (const sx of [-1, 1]) { g.fillStyle = shade(c, 0.74); g.beginPath(); g.moveTo(256 + sx * 86, 0); g.lineTo(256 + sx * 150, 0); g.lineTo(256 + sx * 118, 150); g.lineTo(256 + sx * 8, 262); g.lineTo(256 + sx * 4, 196); g.closePath(); g.fill()
        g.strokeStyle = shade(c, 0.3); g.lineWidth = 10; g.lineJoin = 'round'; g.beginPath(); g.moveTo(256 + sx * 86, 0); g.lineTo(256 + sx * 4, 196); g.lineTo(256 + sx * 8, 262); g.lineTo(256 + sx * 118, 150); g.lineTo(256 + sx * 150, 0); g.stroke() }
      g.strokeStyle = shade(c, 0.3); g.lineWidth = 8; g.beginPath(); g.moveTo(256, 262); g.lineTo(256, h); g.stroke()
      for (const y of [300, 352, 404]) { g.fillStyle = '#e8e2d2'; g.beginPath(); g.arc(272, y, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(272, y, 3.5, 0, 7); g.fill() }
      g.fillStyle = shade(c, 0.3); g.fillRect(0, h - 66, w, 12); g.fillStyle = shade(c, 0.8); g.fillRect(0, h - 54, w, 54)
      g.strokeStyle = shade(c, 0.5); g.lineWidth = 4; for (const x of [70, 380]) { g.beginPath(); g.moveTo(x, 330); g.lineTo(x + 62, 330); g.stroke() }
      if (top.kind === 'school') { g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(370, 150); g.lineTo(440, 150); g.lineTo(440, 200); g.lineTo(405, 236); g.lineTo(370, 200); g.closePath(); g.fill(); g.fillStyle = shade(c, 0.5); g.beginPath(); g.arc(405, 186, 14, 0, 7); g.fill()
        g.strokeStyle = '#f2c230'; g.lineWidth = 6; for (let y = 40; y < 180; y += 30) { g.beginPath(); g.moveTo(238, y); g.lineTo(276, y + 14); g.stroke() } }
    } else if (top.kind === 'hoodie') {
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 6; g.beginPath(); g.moveTo(150, 0); g.quadraticCurveTo(256, 120, 362, 0); g.stroke()
      g.strokeStyle = '#f0f0f0'; g.lineWidth = 6; for (const x of [228, 284]) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x, 190); g.stroke() }
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 5; g.strokeRect(150, 300, 212, 130)
    } else if (top.kind === 'tee') {
      g.strokeStyle = shade(c, 0.7); g.lineWidth = 12; g.beginPath(); g.arc(256, -20, 86, 0.25, Math.PI - 0.25); g.stroke()
    } else if (top.kind === 'plaid') {
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 5; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, h); g.stroke()
      g.fillStyle = '#e8e8e8'; for (let y = 70; y < h; y += 90) { g.beginPath(); g.arc(256, y, 8, 0, 7); g.fill() }
    } else if (top.kind === 'zip') {
      // a zip hoodie: the inner shirt at the neck, drawstrings, a zip, two pockets
      g.fillStyle = inner; g.beginPath(); g.moveTo(190, 0); g.lineTo(322, 0); g.lineTo(256, 120); g.closePath(); g.fill()
      g.strokeStyle = shade(c, 0.4); g.lineWidth = 10; g.lineJoin = 'round'; g.beginPath(); g.moveTo(186, 0); g.lineTo(256, 124); g.lineTo(326, 0); g.stroke()
      g.strokeStyle = '#d8dbe2'; g.lineWidth = 9; g.beginPath(); g.moveTo(256, 122); g.lineTo(256, h); g.stroke(); g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 3; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(256, 122); g.lineTo(256, h); g.stroke(); g.setLineDash([])
      g.fillStyle = '#c9ced6'; g.fillRect(246, 116, 20, 26)
      g.strokeStyle = '#e9e9e9'; g.lineWidth = 6; for (const x of [214, 298]) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x + (x < 256 ? -6 : 6), 210); g.stroke() }
      g.strokeStyle = shade(c, 0.45); g.lineWidth = 7; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(256 + sx * 24, 300); g.lineTo(256 + sx * 150, 300); g.lineTo(256 + sx * 186, 440); g.lineTo(256 + sx * 24, 440); g.stroke() }
    } else if (top.kind === 'denim') {
      // an open denim jacket over a shirt (inner colour; stripes: true for a striped shirt)
      g.fillStyle = inner; g.fillRect(170, 0, 172, h)
      if (top.stripes) { g.fillStyle = shade(inner, 0.72); for (let y = 30; y < h; y += 46) g.fillRect(170, y, 172, 16) }
      g.strokeStyle = shade(inner, 0.6); g.lineWidth = 8; g.beginPath(); g.arc(256, -26, 70, 0.3, Math.PI - 0.3); g.stroke()
      for (const sx of [-1, 1]) { const x0 = sx < 0 ? 0 : 342
        g.fillStyle = c; g.fillRect(x0, 0, 170, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.07})`; g.fillRect(x0 + r() * 170, r() * h, 2, 3 + r() * 8) }
        g.fillStyle = shade(c, 0.78); g.beginPath(); g.moveTo(256 + sx * 86, 0); g.lineTo(256 + sx * 170, 0); g.lineTo(256 + sx * 86, 150); g.closePath(); g.fill()
        g.strokeStyle = '#d9b46a'; g.lineWidth = 4; g.setLineDash([10, 7]); g.beginPath(); g.moveTo(256 + sx * 92, 0); g.lineTo(256 + sx * 92, h); g.moveTo(256 + sx * 110, 210); g.lineTo(256 + sx * 230, 210); g.lineTo(256 + sx * 230, 290); g.lineTo(256 + sx * 110, 290); g.stroke(); g.setLineDash([])
        g.fillStyle = '#d9b46a'; for (const y of [60, 180, 300, 420]) { g.beginPath(); g.arc(256 + sx * 104, y, 9, 0, 7); g.fill() } }
    } else if (top.kind === 'vest') {
      // a work vest with reflective bands over a shirt (inner colour)
      g.fillStyle = inner; g.beginPath(); g.moveTo(180, 0); g.lineTo(332, 0); g.lineTo(256, 170); g.closePath(); g.fill()
      for (const y of [250, 380]) { g.fillStyle = '#e9edf0'; g.fillRect(0, y, w, 50); g.fillStyle = '#f7e24a'; g.fillRect(0, y + 14, w, 22) }
      for (const x of [110, 366]) { g.fillStyle = '#e9edf0'; g.fillRect(x, 0, 36, 250); g.fillStyle = '#f7e24a'; g.fillRect(x + 10, 0, 16, 250) }
      g.strokeStyle = shade(c, 0.45); g.lineWidth = 7; g.beginPath(); g.moveTo(256, 170); g.lineTo(256, h); g.stroke()
    } else if (top.kind === 'uniform') {
      // a uniform shirt: collar, tie, pocket flaps, a gold badge, shoulder straps
      g.fillStyle = shade(c, 0.8); for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(256, 60); g.lineTo(256 + sx * 96, 0); g.lineTo(256 + sx * 60, 110); g.closePath(); g.fill() }
      g.fillStyle = top.tie ?? '#1c2233'; g.beginPath(); g.moveTo(240, 50); g.lineTo(272, 50); g.lineTo(284, 300); g.lineTo(256, 340); g.lineTo(228, 300); g.closePath(); g.fill()
      g.strokeStyle = shade(c, 0.5); g.lineWidth = 6; for (const x of [70, 330]) { g.strokeRect(x, 190, 110, 100); g.beginPath(); g.moveTo(x, 222); g.lineTo(x + 110, 222); g.stroke() }
      g.fillStyle = '#f2c230'; star(g, 385, 150, 34, 0); g.fill(); g.strokeStyle = '#a8801c'; g.lineWidth = 4; g.stroke()
      g.fillStyle = shade(c, 0.5); g.fillRect(0, h - 70, w, 34); g.fillStyle = '#d9c36a'; g.fillRect(232, h - 76, 48, 46)
    } else if (top.kind === 'letter') {
      // a tee with a big letter or number in a box (top.text)
      g.fillStyle = top.box ?? '#ffffff'; g.fillRect(126, 130, 260, 260); g.strokeStyle = top.ink ?? '#d8322c'; g.lineWidth = 14; g.strokeRect(126, 130, 260, 260)
      g.fillStyle = top.ink ?? '#d8322c'; g.font = '700 220px Montserrat, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(top.text ?? 'A').slice(0, 2), 256, 268)
    } else if (top.kind === 'stripes') {
      g.fillStyle = inner; for (let y = 50; y < h; y += 100) g.fillRect(0, y, w, 46)
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 12; g.beginPath(); g.arc(256, -20, 86, 0.25, Math.PI - 0.25); g.stroke()
    } else if (top.kind === 'muscle') {
      // no shirt: pecs, a six-pack and a centre line, shaded into the skin
      const ink = shade(skin, 0.72); g.strokeStyle = ink; g.lineCap = 'round'; g.lineWidth = 10
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(256 + sx * 20, 60); g.quadraticCurveTo(256 + sx * 120, 205, 256 + sx * 222, 120); g.stroke() }
      g.lineWidth = 8; g.beginPath(); g.moveTo(256, 60); g.lineTo(256, 470); g.stroke()
      for (const y of [270, 340, 410]) for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(256 + sx * 22, y); g.quadraticCurveTo(256 + sx * 70, y + 8, 256 + sx * 112, y - 4); g.stroke() }
      g.fillStyle = shade(skin, 0.86); for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(256 + sx * 116, 140, 70, 40, 0, 0, 7); g.fill() }
    } else if (top.kind === 'tank') {
      // a vest top: wide straps, a deep scoop neck, skin at the shoulders
      g.fillStyle = skin; g.fillRect(0, 0, w, h); mottle(g, w, h, c, r, 20, 0.03)
      g.save(); g.globalCompositeOperation = 'destination-over'; g.restore()
      g.fillStyle = skin; g.fillRect(0, 0, 110, 150); g.fillRect(w - 110, 0, 110, 150); g.beginPath(); g.ellipse(256, 0, 92, 150, 0, 0, 7); g.fill()
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 8; g.beginPath(); g.ellipse(256, 0, 92, 150, 0, 0.05, Math.PI - 0.05); g.stroke()
    } else if (top.kind === 'labcoat' || top.kind === 'chef' || top.kind === 'scrubs' || top.kind === 'pilot' || top.kind === 'blouse') {
      const k = top.kind
      if (k === 'labcoat') {   // an open white coat over a shirt and tie, two pockets, a pen
        g.fillStyle = inner; g.fillRect(186, 0, 140, h); g.fillStyle = top.tie ?? '#2f5aa8'; g.beginPath(); g.moveTo(244, 10); g.lineTo(268, 10); g.lineTo(276, 230); g.lineTo(256, 262); g.lineTo(236, 230); g.closePath(); g.fill()
        g.strokeStyle = shade(c, 0.7); g.lineWidth = 8; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(256 + sx * 70, 0); g.lineTo(256 + sx * 70, h); g.stroke(); g.beginPath(); g.moveTo(256 + sx * 70, 0); g.lineTo(256 + sx * 130, 120); g.lineTo(256 + sx * 70, 220); g.stroke() }
        g.strokeRect(36, 300, 120, 110); g.strokeRect(356, 300, 120, 110); g.strokeRect(370, 150, 90, 70); g.fillStyle = '#2f5aa8'; g.fillRect(392, 128, 10, 50); g.fillStyle = '#d8322c'; g.fillRect(410, 132, 10, 46)
      } else if (k === 'chef') {   // double-breasted with two rows of buttons and a neckerchief
        g.fillStyle = top.tie ?? '#d8322c'; g.beginPath(); g.moveTo(170, 0); g.lineTo(342, 0); g.lineTo(256, 80); g.closePath(); g.fill()
        g.strokeStyle = shade(c, 0.72); g.lineWidth = 6; g.beginPath(); g.moveTo(140, 70); g.lineTo(380, 150); g.lineTo(380, h); g.stroke()
        for (const x of [196, 316]) for (const y of [180, 270, 360, 450]) { g.fillStyle = shade(c, 0.6); g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill() }
      } else if (k === 'scrubs') {   // a V neck and a chest pocket
        g.fillStyle = shade(c, 0.6); g.beginPath(); g.moveTo(180, 0); g.lineTo(332, 0); g.lineTo(256, 150); g.closePath(); g.fill(); g.fillStyle = skin; g.beginPath(); g.moveTo(196, 0); g.lineTo(316, 0); g.lineTo(256, 126); g.closePath(); g.fill()
        g.strokeStyle = shade(c, 0.6); g.lineWidth = 6; g.strokeRect(330, 180, 110, 100)
      } else if (k === 'pilot') {   // a white shirt, a dark tie, gold wings, a pocket
        g.fillStyle = shade(c, 0.86); for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(256, 54); g.lineTo(256 + sx * 90, 0); g.lineTo(256 + sx * 56, 96); g.closePath(); g.fill() }
        g.fillStyle = top.tie ?? '#1c2233'; g.beginPath(); g.moveTo(242, 44); g.lineTo(270, 44); g.lineTo(280, 320); g.lineTo(256, 356); g.lineTo(232, 320); g.closePath(); g.fill()
        g.fillStyle = '#e2b53a'; g.beginPath(); g.ellipse(390, 150, 64, 14, 0, 0, 7); g.fill(); g.beginPath(); g.arc(390, 150, 18, 0, 7); g.fill()
        g.strokeStyle = shade(c, 0.7); g.lineWidth = 5; g.strokeRect(330, 190, 110, 96)
      } else {   // blouse: a pointed collar and a row of buttons
        g.fillStyle = shade(c, 1.12); for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(256, 30); g.lineTo(256 + sx * 110, 0); g.lineTo(256 + sx * 80, 90); g.closePath(); g.fill() }
        g.strokeStyle = shade(c, 0.65); g.lineWidth = 5; g.beginPath(); g.moveTo(256, 40); g.lineTo(256, h); g.stroke()
        for (const y of [120, 210, 300, 390]) { g.fillStyle = '#fafafa'; g.beginPath(); g.arc(256, y, 9, 0, 7); g.fill() }
      }
    } else if (top.kind === 'overalls') {
      // a shirt (inner) under an overall bib with straps and two buttons
      g.fillStyle = inner; g.fillRect(0, 0, w, h); g.fillStyle = c; g.fillRect(120, 180, 272, h - 180); for (const x of [126, 336]) g.fillRect(x, 0, 50, 190)
      g.fillStyle = '#d9c36a'; for (const x of [151, 361]) { g.beginPath(); g.arc(x, 190, 16, 0, 7); g.fill() } g.strokeStyle = shade(c, 0.6); g.lineWidth = 6; g.strokeRect(190, 250, 132, 110)
    } else if (top.kind === 'tracksuit') {
      g.fillStyle = top.stripe ?? '#f4f4f4'; for (const sx of [-1, 1]) { g.fillRect(256 + sx * 150 - 9, 0, 18, h); g.fillRect(256 + sx * 120 - 5, 0, 10, 190) }   // shoulder piping
      g.strokeStyle = shade(c, 0.55); g.lineWidth = 7; g.beginPath(); g.moveTo(256, 30); g.lineTo(256, h); g.stroke(); g.fillStyle = '#d0d0d4'; g.fillRect(250, 40, 12, 26)   // the zip and its pull
      g.fillStyle = shade(c, 0.8); g.beginPath(); g.moveTo(170, 0); g.lineTo(342, 0); g.lineTo(300, 50); g.lineTo(212, 50); g.closePath(); g.fill()   // the stand-up collar
      g.fillStyle = top.stripe ?? '#f4f4f4'; for (const k of [0, 1, 2]) g.fillRect(360 + k * 14, 120, 8, 30)   // a small three-stripe logo
    } else if (top.kind === 'graphic') {
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 14; g.beginPath(); g.arc(256, -30, 104, 0.2, Math.PI - 0.2); g.stroke()
      const ink = top.ink ?? '#f4f4f4'; g.fillStyle = ink; g.strokeStyle = ink; g.font = `900 ${top.text && top.text.length > 4 ? 60 : 96}px "Arial Black", Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'
      if (top.text) g.fillText(top.text, 256, 250); else { g.lineWidth = 12; g.beginPath(); g.arc(256, 240, 70, 0, 7); g.stroke(); g.beginPath(); g.moveTo(206, 190); g.lineTo(306, 290); g.moveTo(306, 190); g.lineTo(206, 290); g.stroke() }   // a bold chest print
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 5; g.strokeRect(150, 330, 212, 120)   // the front pocket
    } else if (top.kind === 'fairisle') {
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 16; g.beginPath(); g.arc(256, -20, 92, 0.25, Math.PI - 0.25); g.stroke()
    } else if (top.kind === 'argyle') {
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 16; g.beginPath(); g.arc(256, -20, 92, 0.25, Math.PI - 0.25); g.stroke()   // a ribbed round neck
    } else if (top.kind === 'sweater') {
      g.fillStyle = inner; for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 230); g.lineTo(x + 32, 196); g.lineTo(x + 64, 230); g.lineTo(x + 32, 264); g.closePath(); g.fill() }   // a zigzag band
      g.strokeStyle = shade(c, 0.6); g.lineWidth = 16; g.beginPath(); g.arc(256, -20, 92, 0.25, Math.PI - 0.25); g.stroke()
    }
    // costumes and outerwear (the Avatar RBX catalogue's range): drawn over the base colour
    { const k = top.kind, dk = shade(c, 0.62), lt = shade(c, 1.3), pat = top.pattern
      if (k === 'onesie') { g.fillStyle = inner; g.beginPath(); g.ellipse(256, 300, 120, 170, 0, 0, 7); g.fill(); g.strokeStyle = dk; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 160); g.stroke()
        if (pat === 'spots') { g.fillStyle = '#16161c'; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 18 + r() * 16, 14 + r() * 12, r() * 3, 0, 7); g.fill() } }
        if (pat === 'stripes') { g.fillStyle = top.stripe ?? '#16161c'; for (let y = 30; y < h; y += 70) { g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(70, y + 30, 0, y + 46); g.fill(); g.beginPath(); g.moveTo(w, y + 20); g.quadraticCurveTo(w - 70, y + 50, w, y + 66); g.fill() } } }
      if (k === 'gi') { g.fillStyle = skin; g.beginPath(); g.moveTo(186, 0); g.lineTo(326, 0); g.lineTo(256, 150); g.closePath(); g.fill(); g.strokeStyle = dk; g.lineWidth = 22; g.beginPath(); g.moveTo(170, 0); g.lineTo(256, 170); g.lineTo(380, 360); g.stroke(); g.beginPath(); g.moveTo(342, 0); g.lineTo(256, 170); g.stroke()
        g.fillStyle = top.belt ?? '#16161c'; g.fillRect(0, 352, w, 44); g.beginPath(); g.moveTo(300, 380); g.lineTo(272, 470); g.lineTo(296, 470); g.lineTo(318, 396); g.fill(); g.beginPath(); g.moveTo(320, 380); g.lineTo(352, 466); g.lineTo(374, 460); g.lineTo(336, 390); g.fill() }
      if (k === 'armor') { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(40, 40, w - 80, 220); g.strokeStyle = dk; g.lineWidth = 8; for (const y of [270, 340, 410]) { g.beginPath(); g.moveTo(30, y); g.quadraticCurveTo(256, y + 26, w - 30, y); g.stroke() }
        g.fillStyle = inner; g.fillRect(232, 80, 48, 150); g.fillRect(186, 126, 140, 44); g.fillStyle = lt; for (const [x, y] of [[50, 50], [462, 50], [50, 250], [462, 250]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill() } }
      if (k === 'firecoat') { g.fillStyle = dk; g.fillRect(232, 0, 48, h); for (const y of [300, 420]) { g.fillStyle = '#f2d23a'; g.fillRect(0, y, w, 36); g.fillStyle = '#d8dde3'; g.fillRect(0, y + 12, w, 12) } g.fillStyle = '#16161c'; for (const y of [120, 200]) g.fillRect(222, y, 68, 16)
        g.fillStyle = dk; g.beginPath(); g.moveTo(150, 0); g.lineTo(220, 80); g.lineTo(256, 0); g.lineTo(292, 80); g.lineTo(362, 0); g.fill() }
      if (k === 'polo') { g.fillStyle = inner; g.beginPath(); g.moveTo(170, 0); g.lineTo(240, 0); g.lineTo(220, 60); g.closePath(); g.fill(); g.beginPath(); g.moveTo(342, 0); g.lineTo(272, 0); g.lineTo(292, 60); g.closePath(); g.fill(); g.fillStyle = dk; g.fillRect(244, 0, 24, 130); g.fillStyle = '#f4f4f4'; for (const y of [40, 80, 115]) { g.beginPath(); g.arc(256, y, 6, 0, 7); g.fill() } g.fillStyle = top.accent ?? '#2e9c6a'; g.beginPath(); g.arc(150, 170, 18, 0, 7); g.fill() }
      if (k === 'puffer') { for (let y = 40; y < h; y += 64) { const gr = g.createLinearGradient(0, y - 32, 0, y + 32); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)'); g.fillStyle = gr; g.fillRect(0, y - 32, w, 64); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + 30, w, 5) }
        g.fillStyle = dk; g.fillRect(150, 0, 212, 34); g.strokeStyle = '#c9cede'; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, h); g.stroke() }
      if (k === 'windbreaker') { g.fillStyle = inner; g.beginPath(); g.moveTo(0, 150); g.lineTo(w, 60); g.lineTo(w, 190); g.lineTo(0, 280); g.fill(); g.fillStyle = top.accent ?? '#f2c230'; g.beginPath(); g.moveTo(0, 280); g.lineTo(w, 190); g.lineTo(w, 230); g.lineTo(0, 320); g.fill(); g.strokeStyle = '#c9cede'; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, h); g.stroke() }
      if (k === 'bomber') { ribs(g, 150, 0, 212, 40, dk); g.strokeStyle = '#c9cede'; g.lineWidth = 6; g.beginPath(); g.moveTo(256, 30); g.lineTo(256, h); g.stroke(); g.fillStyle = dk; for (const sx of [-1, 1]) g.fillRect(256 + sx * 100 - 40, 300, 80, 12) }
      if (k === 'trench') { g.fillStyle = dk; g.beginPath(); g.moveTo(180, 0); g.lineTo(256, 140); g.lineTo(332, 0); g.lineTo(300, 0); g.lineTo(256, 96); g.lineTo(212, 0); g.fill(); g.fillStyle = inner; g.beginPath(); g.moveTo(212, 0); g.lineTo(256, 96); g.lineTo(300, 0); g.fill()
        g.fillStyle = shade(c, 0.5); for (const x of [210, 302]) for (const y of [170, 240]) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill() } g.fillStyle = dk; g.fillRect(0, 330, w, 36); g.fillStyle = '#c9a23a'; g.fillRect(236, 326, 40, 44); g.fillStyle = dk; g.fillRect(246, 336, 20, 24) }
      if (k === 'xmas') { g.fillStyle = '#f4f4f4'; for (let x = 0; x < w + 32; x += 32) { g.beginPath(); g.moveTo(x, 150); g.lineTo(x + 16, 128); g.lineTo(x + 32, 150); g.lineTo(x + 16, 172); g.fill() } g.fillStyle = top.accent ?? '#2e9c6a'; for (const x of [96, 256, 416]) { g.beginPath(); g.moveTo(x, 210); g.lineTo(x - 44, 300); g.lineTo(x + 44, 300); g.fill(); g.beginPath(); g.moveTo(x, 250); g.lineTo(x - 54, 350); g.lineTo(x + 54, 350); g.fill() }
        g.strokeStyle = '#f4f4f4'; g.lineWidth = 5; for (const [x, y] of [[176, 400], [336, 400], [40, 380], [470, 380]]) for (let a = 0; a < 3; a++) { g.beginPath(); g.moveTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20); g.lineTo(x - Math.cos(a) * 20, y - Math.sin(a) * 20); g.stroke() } }
      if (k === 'techwear') { g.strokeStyle = '#3a3d42'; g.lineWidth = 26; g.beginPath(); g.moveTo(40, 0); g.lineTo(470, 470); g.stroke(); g.beginPath(); g.moveTo(470, 0); g.lineTo(40, 470); g.stroke(); g.fillStyle = '#9aa3ad'; for (const [x, y] of [[256, 256], [120, 120], [392, 120]]) g.fillRect(x - 16, y - 12, 32, 24); g.fillStyle = '#2a2c30'; g.fillRect(300, 300, 120, 110); g.fillStyle = top.accent ?? '#d8322c'; g.fillRect(300, 300, 120, 10) }
      if (k === 'spacesuit') { g.fillStyle = '#cfd4dc'; g.fillRect(160, 150, 192, 150); g.fillStyle = '#22242c'; g.fillRect(176, 166, 160, 54); for (const [x, cc] of [[196, '#d8322c'], [236, '#2f7de8'], [276, '#2e9c6a'], [316, '#f2c230']]) { g.fillStyle = cc; g.beginPath(); g.arc(x, 250, 13, 0, 7); g.fill() } g.fillStyle = top.accent ?? '#2f5aa8'; g.fillRect(60, 60, 70, 46); g.fillStyle = '#d8322c'; g.fillRect(382, 60, 70, 12) }
      if (k === 'furvest') { g.fillStyle = inner; g.fillRect(180, 0, 152, h); g.fillStyle = '#e8dcc8'; for (let x = 0; x < w; x += 36) { g.beginPath(); g.arc(x + 18, 20, 30, 0, 7); g.fill() } g.fillStyle = dk; g.fillRect(0, 380, w, 30); g.fillStyle = '#c9a23a'; g.beginPath(); g.arc(256, 395, 22, 0, 7); g.fill() }
      if (k === 'corset') { g.fillStyle = skin; g.fillRect(0, 0, w, 70); g.fillStyle = inner; for (let x = 0; x < w; x += 40) { g.beginPath(); g.arc(x + 20, 76, 22, 0, Math.PI); g.fill() } g.strokeStyle = top.accent ?? '#8a1c24'; g.lineWidth = 5; for (let y = 120; y < 420; y += 40) { g.beginPath(); g.moveTo(226, y); g.lineTo(286, y + 40); g.moveTo(286, y); g.lineTo(226, y + 40); g.stroke() } }
      if (k === 'leotard') { g.fillStyle = skin; g.beginPath(); g.moveTo(140, 0); g.quadraticCurveTo(256, 160, 372, 0); g.fill(); g.strokeStyle = lt; g.lineWidth = 8; g.beginPath(); g.moveTo(140, 0); g.quadraticCurveTo(256, 160, 372, 0); g.stroke() } }
    // chest details (badge, medals, a logo, stars): a top without a print gets one from its seed about half the time
    const PR = top.print ?? (top.kind === 'jacket' ? 'stars' : ['tee', 'hoodie', 'zip', 'sweater', 'uniform', 'tracksuit', 'graphic'].includes(top.kind) ? ['none', 'none', 'badge', 'logo', 'stars', 'medals', 'none', 'badge'][Math.floor(rng((top.seed ?? 3) * 31 + 7)() * 8)] : 'none')
    const acc = ['#d8433b', '#2f7de8', '#2e9c6a', '#f2a33a', '#9b6ad8'][Math.floor(rng((top.seed ?? 3) * 13 + 1)() * 5)]
    if (PR === 'badge') { g.fillStyle = '#f2b233'; g.beginPath(); g.arc(150, 250, 66, 0, 7); g.fill(); g.fillStyle = acc; g.beginPath(); g.arc(150, 250, 52, 0, 7); g.fill()
      g.fillStyle = '#f2c94c'; g.beginPath(); g.moveTo(112, 276); g.lineTo(112, 236); g.lineTo(130, 256); g.lineTo(150, 222); g.lineTo(170, 256); g.lineTo(188, 236); g.lineTo(188, 276); g.closePath(); g.fill() }   // a round emblem with a crown
    if (PR === 'medals') { const bars = ['#d8433b', '#2f7de8', '#f2c230', '#2e9c6a', '#ffffff', '#9b6ad8']; for (let i = 0; i < 6; i++) { g.fillStyle = bars[i]; g.fillRect(320 + (i % 3) * 34, 150 + Math.floor(i / 3) * 18, 32, 15) }
      g.fillStyle = '#f2b233'; for (const x of [338, 386]) { g.fillRect(x - 6, 192, 12, 26); g.beginPath(); g.arc(x, 236, 20, 0, 7); g.fill() } g.fillStyle = '#f2c230'; g.fillRect(96, 170, 60, 14); g.fillStyle = '#d8433b'; g.fillRect(116, 196, 22, 22) }   // ribbon bars, two medals, a pocket tab
    if (PR === 'logo') { g.fillStyle = acc; g.beginPath(); g.arc(256, 240, 72, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.font = '900 96px Montserrat, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(top.letter ?? 'ABCDEFGHKMPRSTWXY'[Math.floor(rng((top.seed ?? 3) * 7 + 3)() * 17)], 256, 246) }
    if (PR === 'stars') {
      g.strokeStyle = '#ffffff'; g.lineJoin = 'round'
      for (const [x, y, s, w2] of [[120, 372, 46, 9], [60, 396, 20, 5], [176, 414, 16, 5], [396, 250, 16, 5], [440, 300, 22, 6]]) { g.lineWidth = w2; star(g, x, y, s, 0.2); g.stroke() }
      g.lineWidth = 12; g.beginPath(); g.ellipse(400, 190, 74, 26, -0.35, 0, 7); g.stroke()
      g.fillStyle = '#ffffff'; star(g, 372, 176, 26, -0.3); g.fill()
    }
    if (!bare) folds(g, w, h, r, top.kind === 'suit' ? 0.6 : 1)
    hem(g, w, h); crop(g, w, h); shadeFace(g, w, h)
  })
  const suitBelt = (g, w, h) => { if (top.kind === 'suit' || top.kind === 'school') { g.fillStyle = shade(c, 0.55); g.fillRect(0, h - 64, w, 10); g.fillStyle = shade(c, 0.86); g.fillRect(0, h - 54, w, 54) } }
  const plain = canvas(256, 512, (g, w, h) => { base(g, w, h); if (top.kind === 'overalls') { g.fillStyle = inner; g.fillRect(0, 0, w, 190) } hem(g, w, h); suitBelt(g, w, h); crop(g, w, h); shadeFace(g, w, h) })
  const back = canvas(512, 512, (g, w, h) => { base(g, w, h); hem(g, w, h); suitBelt(g, w, h); if (top.kind === 'suit' || top.kind === 'school' || top.kind === 'labcoat') { g.strokeStyle = shade(c, 0.6); g.lineWidth = 5; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, h - 64); g.stroke() } if (top.kind === 'tank') { g.fillStyle = skin; g.fillRect(0, 0, 110, 150); g.fillRect(w - 110, 0, 110, 150); g.beginPath(); g.ellipse(256, 0, 80, 80, 0, 0, 7); g.fill() } if (top.kind === 'overalls') { g.fillStyle = inner; g.fillRect(0, 0, w, 190); g.fillStyle = c; for (const x of [126, 336]) g.fillRect(x, 0, 50, 190) } crop(g, w, h); shadeFace(g, w, h) })
  const short = ['tee', 'letter', 'stripes', 'uniform', 'scrubs', 'pilot', 'overalls', 'polo'].includes(top.kind) && !top.long, sleeve = top.sleeve ?? (['vest', 'furvest', 'corset', 'leotard'].includes(top.kind) || bare ? 0 : short ? 0.35 : top.kind === 'onesie' || top.kind === 'spacesuit' || top.kind === 'armor' ? 1 : 0.74) // how far down the arm the sleeve goes
  const arm = canvas(256, 512, (g, w, h) => {
    g.fillStyle = skin; g.fillRect(0, 0, w, h)
    if (top.kind === 'vest' || top.kind === 'furvest') { g.fillStyle = inner; g.fillRect(0, 0, w, h * 0.7); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * 0.7 - 6, w, 6) }
    g.save(); g.beginPath(); g.rect(0, 0, w, h * sleeve); g.clip(); base(g, w, h); if (top.kind === 'overalls') { g.fillStyle = inner; g.fillRect(0, 0, w, h) } if (top.kind === 'stripes') { g.fillStyle = inner; for (let y = 50; y < h; y += 100) g.fillRect(0, y, w, 46) } g.restore()
    if (top.kind === 'jacket' || top.kind === 'hoodie' || top.kind === 'zip') ribs(g, 0, h * sleeve - 46, w, 46, c)
    else if (top.kind === 'denim') { g.fillStyle = shade(c, 1.5); g.fillRect(0, h * sleeve - 50, w, 50); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * sleeve - 56, w, 6) }
    else { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * sleeve - 6, w, 6) }
    if (top.kind === 'tracksuit') { g.fillStyle = top.stripe ?? '#f4f4f4'; for (const k of [0, 1, 2]) g.fillRect(w / 2 - 34 + k * 26, 0, 14, h * sleeve) }
    if (sleeve > 0) folds(g, w, h * sleeve, r, 0.8)
    if (top.kind === 'pilot') { g.fillStyle = '#1c2233'; g.fillRect(0, 0, w, 30); g.fillStyle = '#e2b53a'; g.fillRect(0, 8, w, 6); g.fillRect(0, 18, w, 6) }   // shoulder boards
    if (top.kind === 'muscle' || top.kind === 'tank') { g.strokeStyle = shade(skin, 0.75); g.lineWidth = 7; g.beginPath(); g.arc(w / 2, 120, 60, 0.3, Math.PI - 0.3); g.stroke() }   // a bicep line
    if (top.kind === 'suit') { g.fillStyle = inner; g.fillRect(0, h * sleeve - 16, w, 16); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, h * sleeve - 22, w, 6) }
    shadeFace(g, w, h, 0.8)
  })
  const cap = canvas(64, 64, (g, w, h) => base(g, w, h))
  return { front, back, plain, arm, cap }
}
/** pants: { kind: 'jeans' | 'plain' | 'stripe' | 'shorts' | 'skirt', color, shoes?, sole?, seed? } */
function pantsTextures(pants, skin = '#c09670') {
  const c = pants.color ?? '#1a2542', r = rng(pants.seed ?? 5)
  const leg = (side) => canvas(256, 512, (g, w, h) => {
    mottle(g, w, h, c, r, 12, pants.kind === 'jeans' ? 0.1 : 0.03)
    if (pants.kind === 'jeans') {
      const wash = g.createLinearGradient(0, 0, w, 0); wash.addColorStop(0, 'rgba(0,0,0,0)'); wash.addColorStop(0.5, 'rgba(150,175,225,0.32)'); wash.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = wash; g.fillRect(0, 40, w, h - 110)
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.05 + r() * 0.08})`; g.fillRect(r() * w, r() * h, 2, 2 + r() * 6) }
      g.strokeStyle = '#c8b28a'; g.lineWidth = 3; g.setLineDash([9, 6])
      if (side === 'front') { g.beginPath(); g.moveTo(20, 0); g.quadraticCurveTo(40, 110, 210, 120); g.stroke() }
      g.beginPath(); g.moveTo(w - 12, 0); g.lineTo(w - 12, h); g.stroke()
      g.beginPath(); g.moveTo(0, h - 34); g.lineTo(w, h - 34); g.stroke(); g.setLineDash([])
    } else if (pants.kind === 'stripe') { g.fillStyle = '#f2f2f2'; for (const y of [h - 150, h - 110, h - 70]) g.fillRect(0, y, w, 20) }
    if (pants.kind === 'ripped') { const wash = g.createLinearGradient(0, 0, w, 0); wash.addColorStop(0, 'rgba(0,0,0,0)'); wash.addColorStop(0.5, 'rgba(170,195,235,0.38)'); wash.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = wash; g.fillRect(0, 40, w, h - 110)
      if (side === 'front') for (const [y, hh] of [[230, 46], [330, 24]]) { g.fillStyle = skin; g.fillRect(w * 0.22, y, w * 0.56, hh); g.strokeStyle = '#eef2f8'; g.lineWidth = 3; for (let x = w * 0.22; x < w * 0.78; x += 10) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + hh); g.stroke() } } }   // knee rips with threads
    if (pants.kind === 'track') { g.fillStyle = pants.stripe ?? '#f4f4f4'; if (side === 'side') for (const k of [0, 1, 2]) g.fillRect(w / 2 - 34 + k * 26, 0, 14, h - 60) }
    if (pants.kind === 'cargo' && side === 'side') { g.fillStyle = shade(c, 0.85); g.fillRect(w * 0.18, 220, w * 0.64, 120); g.strokeStyle = shade(c, 0.6); g.lineWidth = 5; g.strokeRect(w * 0.18, 220, w * 0.64, 120); g.fillRect(w * 0.18, 220, w * 0.64, 26) }   // a big side pocket
    if (pants.kind !== 'shorts' && pants.kind !== 'skirt') folds(g, w, h - 60, r, 0.8)
    if (pants.kind === 'plain' && side === 'front') { g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, 20); g.lineTo(w / 2, h - 50); g.stroke() } // a pressed crease
    if (pants.kind === 'shorts' || pants.kind === 'skirt') { const cut = pants.kind === 'skirt' ? 0.5 : 0.42; g.fillStyle = skin; g.fillRect(0, h * cut, w, h); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * cut - 6, w, 6); if (pants.kind === 'skirt') { g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 4; for (let x = 20; x < w; x += 44) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h * cut - 6); g.stroke() } } }
    const sh = pants.shoes === 'sneakers' ? '#f2f2f2' : (pants.shoes ?? shade(c, 0.5)); if (pants.shoes === 'sneakers') pants.sole ??= '#d6d6d6'; g.fillStyle = sh; g.fillRect(0, h - 58, w, 58); g.fillStyle = pants.sole ?? shade(sh, 0.45); g.fillRect(0, h - 14, w, 14) // the shoe and its sole
    if (side === 'front') { g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(w * 0.25, h - 50, w * 0.5, 8) }
    shadeFace(g, w, h)
  })
  return { front: leg('front'), side: leg('side'), cap: canvas(64, 64, (g, w, h) => { g.fillStyle = pants.sole ?? shade(pants.shoes ?? c, 0.5); g.fillRect(0, 0, w, h) }) }
}

// ---------- the face: a pixel-art decal on the front of the head ----------
// Matched against the faces of the reference short (videos/reference/nn3_MOuxoho/frames/faces/ref-faces.jpg): tall black
// oval eyes, thin mouths, white ring eyes for shock, cyan tears. Everything is rasterised by hand at decal size (no
// smoothing), then scaled up, so the edges show hard pixel steps like a real face decal.
// Positions are in studs from the head's centre (x to the viewer's right, y up); the head is 1.24 across and 1.2 tall.
const FACE_W = 1024, FACE_H = 512, HEAD_R = 0.62, HEAD_H = 1.2, DPX = 100 // decal pixels per stud
const ON_BODY = ['necklace', 'scarf', 'bowtie', 'bag', 'backpack', 'cape', 'wings', 'badge', 'pet', 'nametag', 'tail', 'tutu'], IN_HAND = ['hammer', 'sword', 'wand', 'phone', 'book', 'balloon', 'lollipop', 'cane']
/** Everything c.wear() knows, by where it goes. */
export const WEAR = {
  hats: ['hardhat', 'cap', 'tophat', 'fedora', 'cowboy', 'strawhat', 'beanie', 'slouchy', 'bucket', 'crown', 'halo', 'hood', 'hoodup', 'chefhat', 'pilotcap', 'animalhood', 'knighthelm', 'vikinghelm', 'firehelmet', 'spacehelmet', 'tricorn', 'visor'],
  head: ['ears', 'bunny', 'horns', 'antlers', 'mask', 'headphones', 'headband', 'bow', 'clips', 'flower'],
  face: ['glasses', 'nerd', 'shades', 'goggles', 'moustache', 'beard', 'robbermask', 'pacifier', 'eyepatch', 'ninjamask'],
  body: ON_BODY.concat('bracelet'),
  hand: IN_HAND,
}
export const WEARABLES = Object.values(WEAR).flat()
export const CLASSIC_FACES = ['neutral', 'smile', 'smirk', 'frown', 'sad', 'angry', 'determined', 'oh', 'talk', 'scream', 'shout', 'scared', 'freezing', 'cry', 'glasses', 'happy', 'sleep', 'grin', 'cute', 'wink', 'love', 'cool', 'worried', 'teeth', 'dizzy', 'epic', 'laugh', 'squint', 'bored', 'cat', 'tongue', 'stare', 'star', 'spiral', 'fang', 'lash', 'buck', 'shy', 'sharp', 'fangs', 'xd', 'shock', 'sweat', 'tear', 'shine', 'mad', 'blank']
const INK = [10, 8, 6], WHITE = [255, 255, 255], CYAN = [53, 214, 245], ICE = [200, 246, 255], PINK = [222, 106, 168], TONGUE = [240, 138, 160], BLUSH = [240, 130, 140]

/** A tiny pixel canvas: shapes are filled pixel by pixel, in stud coordinates. Colour null erases back to skin. */
function pixelPad() {
  const w = Math.round(2 * Math.PI * HEAD_R * DPX), h = Math.round(HEAD_H * DPX), data = new Uint8ClampedArray(w * h * 4)
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; if (c) { data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255 } else data[i + 3] = 0 }
  const PX = (sx) => w / 2 + sx * DPX, PY = (sy) => h / 2 - sy * DPX
  const area = (x0, y0, x1, y1, test, c) => { for (let y = Math.floor(PY(y1)) - 1; y <= Math.ceil(PY(y0)) + 1; y++) for (let x = Math.floor(PX(x0)) - 1; x <= Math.ceil(PX(x1)) + 1; x++) { const sx = (x + 0.5 - w / 2) / DPX, sy = (h / 2 - y - 0.5) / DPX; if (test(sx, sy)) put(x, y, c) } }
  const P = {
    w, h, data,
    ellipse(cx, cy, rx, ry, c) { area(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c) },
    /** A line or a chain of lines with round ends. pts: [[x, y], ...] */
    line(pts, wd, c) {
      for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-9
        area(Math.min(ax, bx) - wd, Math.min(ay, by) - wd, Math.max(ax, bx) + wd, Math.max(ay, by) + wd, (x, y) => { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= (wd / 2) ** 2 }, c) }
    },
    /** A curve through three points (start, control, end). */
    curve(a, ctl, b, wd, c) { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * ctl[0] + t * t * b[0], u * u * a[1] + 2 * u * t * ctl[1] + t * t * b[1]]) } P.line(pts, wd, c) },
    poly(pts, c) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
      area(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => { let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside } return inside }, c)
    },
    /** A filled shape with an ink outline: draw the ink a little bigger, then the fill. */
    outlined(draw, grow) { draw(grow, INK); draw(0, null) },
  }
  return P
}
/** Faces whose mouth is a plain line or curve: these can lip-sync (the open, yelling and crying mouths keep their shape). */
const LIPSYNC = new Set(['neutral', 'smile', 'smirk', 'frown', 'sad', 'angry', 'determined', 'oh', 'talk', 'freezing', 'happy', 'sleep', 'cute', 'wink', 'love', 'cool', 'worried', 'bored', 'cat', 'stare', 'star', 'spiral', 'lash', 'shy', 'squint'])
/** The talking mouth, in the same pixel style. talk = { level: 1..3 (how open), shape: 'mid' | 'wide' (ee) | 'round' (oo) }. */
function drawTalk(P, talk) {
  P.poly([[-0.34, -0.2], [0.34, -0.2], [0.34, -0.52], [-0.34, -0.52]], null) // wipe the resting mouth
  const k = talk.shape === 'wide' ? 1.32 : talk.shape === 'round' ? 0.6 : 1, y = -0.325
  const rx = [0, 0.075, 0.09, 0.1][talk.level] * k, ry = [0, 0.03, 0.06, 0.098][talk.level] * (talk.shape === 'round' ? 1.15 : talk.shape === 'wide' ? 0.85 : 1)
  P.ellipse(0, y, rx, ry, INK)
  if (talk.level >= 2) P.ellipse(0, y - ry * 0.52, rx * 0.6, ry * 0.36, TONGUE)
  if (talk.level >= 2 && talk.shape === 'wide') P.ellipse(0, y + ry * 0.6, rx * 0.72, ry * 0.2, WHITE) // top teeth on "ee"
}
function drawFace(P, name, talk) {
  const E = 0.165, EY = 0.1, both = (f) => { f(-1); f(1) }
  const eyes = (rx = 0.066, ry = 0.135, y = EY) => both((s) => P.ellipse(s * E, y, rx, ry, INK))
  const ring = (cx, cy, r, pupil = [0, 0], pr = 0.024) => { P.ellipse(cx, cy, r + 0.022, r + 0.022, INK); P.ellipse(cx, cy, r, r, WHITE); P.ellipse(cx + pupil[0], cy + pupil[1], pr, pr, INK) }
  const mouthLine = (hw, y = -0.31, wd = 0.022) => P.line([[-hw, y], [hw, y]], wd, INK)
  /** The open, yelling mouth: a bell that is narrow on top and wide below, with a teeth band under its top edge. */
  const yell = (cy, top, bot, hgt, wave = 0) => {
    const pts = []; for (let i = 0; i <= 12; i++) { const a = Math.PI - (i / 12) * Math.PI; pts.push([Math.cos(a) * top, cy + hgt / 2 - 0.11 + Math.sin(a) * 0.11]) }
    for (let i = 0; i <= 6; i++) { const x = bot - (i / 6) * 2 * bot; pts.push([x, cy - hgt / 2 + (wave ? Math.sin((i / 6) * Math.PI * 3) * wave : 0) - Math.abs(x) * 0.08]) }
    P.poly(pts, INK)
    P.poly(pts.slice(0, 13).map(([x, y]) => [x * 0.8, y - 0.045]).concat(pts.slice(0, 13).reverse().map(([x, y]) => [x * 0.72, y - 0.09])), WHITE)
  }
  switch (name) {
    case 'smile': eyes(); P.curve([-0.18, -0.27], [0, -0.4], [0.18, -0.27], 0.022, INK); break
    case 'smirk': eyes(); P.curve([-0.21, -0.33], [0, -0.4], [0.23, -0.28], 0.022, INK); break
    case 'frown': eyes(0.055, 0.1, 0.08); both((s) => P.curve([s * 0.26, 0.2], [s * 0.18, 0.25], [s * 0.09, 0.235], 0.014, INK)); P.curve([-0.14, -0.34], [0, -0.325], [0.14, -0.34], 0.02, INK); break
    case 'sad': eyes(0.055, 0.1, 0.08); both((s) => P.curve([s * 0.27, 0.19], [s * 0.18, 0.25], [s * 0.08, 0.25], 0.016, INK)); P.curve([-0.15, -0.37], [0, -0.28], [0.15, -0.37], 0.022, INK); break
    case 'angry': // the brows cut the tops of the eyes flat
      eyes(0.068, 0.135)
      both((s) => { P.poly([[s * 0.3, 0.34], [s * 0.03, 0.215], [s * 0.03, 0.4], [s * 0.3, 0.4]], null); P.line([[s * 0.29, 0.3], [s * 0.065, 0.195]], 0.032, INK); P.line([[s * 0.21, 0.325], [s * 0.14, 0.3]], 0.016, INK) })
      P.curve([-0.21, -0.33], [0, -0.4], [0.23, -0.28], 0.022, INK); break
    case 'determined': eyes(); both((s) => P.line([[s * 0.24, 0.3], [s * 0.1, 0.25]], 0.026, INK)); P.ellipse(0, -0.3, 0.15, 0.045, INK); P.ellipse(0, -0.302, 0.125, 0.022, PINK); break
    case 'oh': eyes(); P.ellipse(0, -0.33, 0.055, 0.07, INK); break
    case 'talk': eyes(); P.ellipse(0, -0.31, 0.09, 0.06, INK); P.ellipse(0, -0.33, 0.055, 0.024, TONGUE); break
    case 'scream':
      both((s) => { ring(s * 0.155, 0.14, 0.097, [-0.03, 0.03], 0.026); P.line([[s * 0.27, 0.35], [s * 0.18, 0.3], [s * 0.09, 0.345]], 0.022, INK) })
      yell(-0.27, 0.2, 0.24, 0.46, 0.014); break
    case 'shout':
      both((s) => { ring(s * 0.155, 0.14, 0.088, [0.016, -0.008], 0.024); P.curve([s * 0.28, 0.27], [s * 0.2, 0.36], [s * 0.09, 0.33], 0.02, INK) })
      yell(-0.28, 0.18, 0.215, 0.42, 0.016); break
    case 'scared': both((s) => { ring(s * 0.17, 0.12, 0.075, [0, 0], 0.018); P.curve([s * 0.28, 0.24], [s * 0.2, 0.33], [s * 0.09, 0.32], 0.018, INK) }); P.line([[-0.21, -0.33], [-0.105, -0.29], [0, -0.34], [0.105, -0.29], [0.21, -0.33]], 0.022, INK); break
    case 'freezing': // heavy slanted lids, a cyan tear under each eye
      eyes(0.08, 0.165)
      both((s) => { P.poly([[s * 0.05, 0.36], [s * 0.32, 0.36], [s * 0.32, 0.2], [s * 0.05, 0.245]], null); P.line([[s * 0.095, 0.24], [s * 0.235, 0.215]], 0.034, INK); P.ellipse(s * E, -0.068, 0.062, 0.04, CYAN); P.ellipse(s * E, -0.04, 0.064, 0.032, INK) })
      mouthLine(0.22, -0.33); break
    case 'cry': { // spiky cyan burst eyes, tear streaks, a wide wobbly mouth
      both((s) => {
        const cx = s * 0.235, cy = 0.17, burst = (ro, ri) => { const pts = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + 0.2, r = i % 2 ? ri : ro * (0.82 + 0.18 * Math.sin(i * 2.3)); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9]) } return pts }
        P.poly(burst(0.29, 0.16), INK); P.poly(burst(0.26, 0.14), CYAN); P.poly(burst(0.18, 0.1), ICE); P.ellipse(cx, cy, 0.06, 0.06, WHITE)
        P.line([[s * 0.42, 0.0], [s * 0.47, -0.12]], 0.022, CYAN); P.line([[s * 0.36, -0.1], [s * 0.4, -0.2]], 0.02, CYAN)
      })
      const lip = (grow) => { const pts = []; for (let i = 0; i <= 10; i++) pts.push([-0.31 - grow + (i / 10) * (0.62 + 2 * grow), -0.13 + grow + Math.sin((i / 10) * Math.PI) * 0.04]); for (let i = 0; i <= 10; i++) pts.push([0.31 + grow - (i / 10) * (0.62 + 2 * grow), -0.36 - grow + Math.sin((i / 10) * Math.PI * 4) * 0.026]); return pts }
      P.poly(lip(0.022), INK); P.poly(lip(0), WHITE); P.line([[-0.24, -0.25], [0.24, -0.25]], 0.014, INK)
      both((s) => P.curve([s * 0.33, -0.4], [s * 0.22, -0.46], [s * 0.08, -0.43], 0.016, INK)); break
    }
    case 'glasses':
      both((s) => ring(s * 0.235, 0.1, 0.2, [s * -0.04, 0.0], 0.026)); P.line([[-0.03, 0.12], [0.03, 0.12]], 0.022, INK)
      P.ellipse(0.02, -0.37, 0.062, 0.078, INK); P.ellipse(0.02, -0.4, 0.04, 0.04, TONGUE); break
    case 'happy': both((s) => { P.curve([s * E - 0.07, 0.07], [s * E, 0.17], [s * E + 0.07, 0.07], 0.024, INK); P.ellipse(s * 0.3, -0.07, 0.06, 0.035, BLUSH) }); P.curve([-0.14, -0.28], [0, -0.39], [0.14, -0.28], 0.022, INK); break
    case 'sleep': both((s) => P.curve([s * E - 0.07, 0.1], [s * E, 0.05], [s * E + 0.07, 0.1], 0.02, INK)); mouthLine(0.08, -0.32); break
    case 'grin': { // the wide open smile: a big half-moon mouth with a tongue
      eyes(); const pts = [[-0.24, -0.22]]; for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; pts.push([Math.cos(a) * 0.24, -0.22 + Math.sin(a) * 0.2]) } P.poly(pts, INK); P.ellipse(0, -0.35, 0.11, 0.055, TONGUE); break }
    case 'cute': // big shiny eyes, blush, a small smile
      both((s) => { P.ellipse(s * 0.19, 0.09, 0.095, 0.155, INK); P.ellipse(s * 0.19 + 0.03, 0.15, 0.034, 0.044, WHITE); P.ellipse(s * 0.19 - 0.03, 0.02, 0.018, 0.022, WHITE); P.ellipse(s * 0.33, -0.12, 0.075, 0.04, BLUSH) })
      P.curve([-0.1, -0.28], [0, -0.36], [0.1, -0.28], 0.022, INK); break
    case 'wink': P.ellipse(-E, EY, 0.066, 0.135, INK); P.curve([E - 0.09, EY + 0.02], [E, EY + 0.09], [E + 0.09, EY + 0.02], 0.024, INK); P.curve([-0.18, -0.27], [0.02, -0.41], [0.2, -0.25], 0.022, INK); break
    case 'love': { const RED = [226, 52, 74]; both((s) => { P.ellipse(s * 0.19 - 0.05, 0.14, 0.06, 0.06, RED); P.ellipse(s * 0.19 + 0.05, 0.14, 0.06, 0.06, RED); P.poly([[s * 0.19 - 0.11, 0.12], [s * 0.19 + 0.11, 0.12], [s * 0.19, -0.03]], RED) }); P.curve([-0.16, -0.27], [0, -0.4], [0.16, -0.27], 0.022, INK); break }
    case 'cool': eyes(0.07, 0.12); both((s) => P.poly([[s * 0.28, 0.13], [s * 0.05, 0.13], [s * 0.05, 0.3], [s * 0.28, 0.3]], null)); both((s) => P.line([[s * 0.27, 0.13], [s * 0.06, 0.13]], 0.026, INK)); P.curve([-0.2, -0.32], [0.02, -0.38], [0.22, -0.27], 0.022, INK); break
    case 'worried': eyes(0.06, 0.12, 0.07); both((s) => P.line([[s * 0.28, 0.25], [s * 0.08, 0.33]], 0.02, INK)); P.line([[-0.14, -0.33], [-0.07, -0.3], [0, -0.33], [0.07, -0.3], [0.14, -0.33]], 0.02, INK); P.ellipse(0.4, 0.2, 0.035, 0.055, CYAN); break
    case 'teeth': eyes(0.068, 0.135); both((s) => { P.poly([[s * 0.3, 0.34], [s * 0.03, 0.215], [s * 0.03, 0.4], [s * 0.3, 0.4]], null); P.line([[s * 0.29, 0.3], [s * 0.065, 0.195]], 0.032, INK) }); P.poly([[-0.2, -0.24], [0.2, -0.24], [0.2, -0.4], [-0.2, -0.4]], INK); P.poly([[-0.175, -0.265], [0.175, -0.265], [0.175, -0.375], [-0.175, -0.375]], WHITE); for (const x of [-0.09, 0, 0.09]) P.line([[x, -0.265], [x, -0.375]], 0.012, INK); P.line([[-0.175, -0.32], [0.175, -0.32]], 0.012, INK); break
    case 'epic': { // eyes rolled up, a huge open laugh
      both((s) => ring(s * 0.2, 0.17, 0.115, [0.02, 0.055], 0.05))
      const pts = [[-0.33, -0.1]]; for (let i = 0; i <= 14; i++) { const a = Math.PI + (i / 14) * Math.PI; pts.push([Math.cos(a) * 0.33, -0.1 + Math.sin(a) * 0.36]) } P.poly(pts, INK)
      P.poly([[-0.27, -0.13], [0.27, -0.13], [0.25, -0.2], [-0.25, -0.2]], WHITE); P.ellipse(0, -0.36, 0.17, 0.075, TONGUE); break }
    case 'laugh': { // eyes shut in arcs, blush, an open laugh
      both((s) => { P.curve([s * E - 0.1, EY - 0.02], [s * E, EY + 0.12], [s * E + 0.1, EY - 0.02], 0.028, INK); P.ellipse(s * 0.33, -0.08, 0.07, 0.035, BLUSH) })
      const pts = [[-0.2, -0.2]]; for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; pts.push([Math.cos(a) * 0.2, -0.2 + Math.sin(a) * 0.22]) } P.poly(pts, INK); P.ellipse(0, -0.35, 0.1, 0.05, TONGUE); break }
    case 'squint': both((s) => P.line([[s * E + s * 0.09, EY + 0.08], [s * E - s * 0.07, EY], [s * E + s * 0.09, EY - 0.08]], 0.03, INK)); P.line([[-0.06, -0.35], [0, -0.3], [0.06, -0.35]], 0.022, INK); break
    case 'bored': eyes(0.08, 0.1, 0.07); both((s) => { P.poly([[s * 0.29, 0.09], [s * 0.04, 0.09], [s * 0.04, 0.3], [s * 0.29, 0.3]], null); P.line([[s * 0.27, 0.09], [s * 0.06, 0.09]], 0.026, INK) }); mouthLine(0.15, -0.33); break
    case 'cat': eyes(0.05, 0.1); P.curve([-0.13, -0.28], [-0.065, -0.38], [0, -0.29], 0.022, INK); P.curve([0, -0.29], [0.065, -0.38], [0.13, -0.28], 0.022, INK); break
    case 'tongue': both((s) => { P.curve([s * E - 0.09, EY - 0.02], [s * E, EY + 0.1], [s * E + 0.09, EY - 0.02], 0.026, INK); P.ellipse(s * 0.33, -0.08, 0.07, 0.035, BLUSH) }); P.ellipse(0, -0.36, 0.075, 0.09, INK); P.ellipse(0, -0.36, 0.055, 0.07, TONGUE); P.curve([-0.12, -0.28], [0, -0.33], [0.12, -0.28], 0.022, INK); break
    case 'stare': both((s) => ring(s * 0.2, 0.1, 0.115, [0, 0], 0.04)); break
    case 'star': { const st = (cx, cy, r) => { const pts = []; for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, rr = i % 2 ? r * 0.42 : r; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]) } return pts }
      both((s) => { P.ellipse(s * 0.19, 0.09, 0.1, 0.14, INK); P.poly(st(s * 0.19, 0.09, 0.085), WHITE); P.ellipse(s * 0.33, -0.12, 0.075, 0.04, BLUSH) }); P.curve([-0.08, -0.29], [0, -0.35], [0.08, -0.29], 0.022, INK); break }
    case 'spiral': both((s) => { P.ellipse(s * 0.2, 0.1, 0.135, 0.135, INK); P.ellipse(s * 0.2, 0.1, 0.115, 0.115, WHITE); const pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 5, r = 0.1 * (i / 40); pts.push([s * 0.2 + Math.cos(a) * r, 0.1 + Math.sin(a) * r]) } P.line(pts, 0.018, INK) }); P.line([[-0.1, -0.33], [-0.03, -0.3], [0.03, -0.34], [0.1, -0.31]], 0.02, INK); break
    case 'fang': eyes(0.07, 0.12); both((s) => { P.poly([[s * 0.28, 0.13], [s * 0.05, 0.13], [s * 0.05, 0.3], [s * 0.28, 0.3]], null); P.line([[s * 0.27, 0.15], [s * 0.06, 0.11]], 0.026, INK) }); P.curve([-0.2, -0.32], [0.02, -0.38], [0.22, -0.26], 0.022, INK); P.poly([[0.1, -0.31], [0.18, -0.29], [0.15, -0.4]], INK); P.poly([[0.115, -0.325], [0.165, -0.31], [0.148, -0.375]], WHITE); break
    case 'lash': both((s) => { P.ellipse(s * 0.19, 0.08, 0.09, 0.125, INK); P.ellipse(s * 0.19 + 0.03, 0.13, 0.03, 0.04, WHITE); P.line([[s * 0.27, 0.17], [s * 0.345, 0.24]], 0.02, INK); P.line([[s * 0.285, 0.11], [s * 0.36, 0.14]], 0.02, INK); P.curve([s * 0.3, 0.3], [s * 0.19, 0.34], [s * 0.09, 0.3], 0.014, INK); P.ellipse(s * 0.33, -0.12, 0.075, 0.04, BLUSH) }); P.curve([-0.06, -0.3], [0, -0.34], [0.06, -0.3], 0.02, INK); break
    case 'buck': eyes(); P.curve([-0.2, -0.26], [0, -0.4], [0.2, -0.26], 0.022, INK); P.poly([[-0.085, -0.31], [0.085, -0.31], [0.085, -0.45], [-0.085, -0.45]], INK); P.poly([[-0.068, -0.325], [-0.008, -0.325], [-0.008, -0.435], [-0.068, -0.435]], WHITE); P.poly([[0.008, -0.325], [0.068, -0.325], [0.068, -0.435], [0.008, -0.435]], WHITE); break
    case 'shy': both((s) => { P.curve([s * E - 0.09, EY + 0.02], [s * E, EY - 0.03], [s * E + 0.09, EY + 0.02], 0.024, INK); P.ellipse(s * 0.3, -0.1, 0.1, 0.05, BLUSH) }); P.ellipse(0, -0.3, 0.025, 0.02, INK); break
    case 'sharp': { // narrow glaring eyes and a wide grin full of pointed teeth
      both((s) => { P.poly([[s * 0.32, 0.22], [s * 0.05, 0.07], [s * 0.2, 0.02], [s * 0.32, 0.12]], INK); P.poly([[s * 0.28, 0.17], [s * 0.11, 0.08], [s * 0.2, 0.06]], WHITE) })
      const top = [], bot = []; for (let i = 0; i <= 12; i++) { const x = -0.34 + (i / 12) * 0.68, sag = -0.07 * (1 - (x / 0.34) ** 2); top.push([x, -0.2 + sag]); bot.push([x, -0.36 + sag * 1.8]) }
      P.poly(top.concat(bot.slice().reverse()), INK)
      for (let i = 0; i < 12; i++) { const a = top[i], b = top[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.075]; P.poly([[a[0] + 0.006, a[1] - 0.012], [b[0] - 0.006, b[1] - 0.012], m], WHITE); const c = bot[i], e = bot[i + 1]; if (i % 2) P.poly([[c[0] + 0.006, c[1] + 0.012], [e[0] - 0.006, e[1] + 0.012], [(c[0] + e[0]) / 2, (c[1] + e[1]) / 2 + 0.06]], WHITE) } break }
    case 'fangs': { // eyes shut with a lash, striped blush, an open mouth with two fangs
      both((s) => { P.curve([s * E - 0.1, EY + 0.02], [s * E, EY + 0.13], [s * E + 0.1, EY + 0.02], 0.028, INK); P.line([[s * E + s * 0.1, EY + 0.02], [s * E + s * 0.15, EY + 0.08]], 0.02, INK); for (const k of [0, 1, 2]) P.line([[s * 0.27 + k * 0.045, -0.06], [s * 0.27 + k * 0.045 - 0.03, -0.13]], 0.016, BLUSH) })
      const pts = [[-0.2, -0.18]]; for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; pts.push([Math.cos(a) * 0.2, -0.18 + Math.sin(a) * 0.26]) } P.poly(pts, INK); P.ellipse(0, -0.36, 0.12, 0.06, TONGUE)
      for (const sx of [-1, 1]) P.poly([[sx * 0.15, -0.19], [sx * 0.07, -0.19], [sx * 0.11, -0.29]], WHITE); break }
    case 'xd': { // eyes squeezed shut, laughing with the tongue showing
      both((s) => { P.line([[s * E + s * 0.1, EY + 0.09], [s * E - s * 0.08, EY], [s * E + s * 0.1, EY - 0.09]], 0.032, INK); for (const k of [0, 1]) P.line([[s * 0.3 + k * 0.045, -0.1], [s * 0.3 + k * 0.045 - 0.03, -0.16]], 0.016, BLUSH) })
      const pts = [[-0.17, -0.2]]; for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; pts.push([Math.cos(a) * 0.17, -0.2 + Math.sin(a) * 0.22]) } P.poly(pts, INK); P.ellipse(0, -0.35, 0.1, 0.055, TONGUE); break }
    case 'shock': { // tiny dot eyes, a big red round open mouth (O)
      both((s) => P.ellipse(s * 0.19, 0.1, 0.045, 0.06, INK)); P.ellipse(0, -0.3, 0.1, 0.12, INK); P.ellipse(0, -0.3, 0.078, 0.098, [205, 32, 38]); break }
    case 'sweat': { // worried eyes, a flat mouth, a blue sweat drop by the brow
      eyes(0.07, 0.12); both((s) => P.line([[s * 0.1, 0.27], [s * 0.3, 0.23]], 0.022, INK)); P.line([[-0.09, -0.31], [0.09, -0.31]], 0.022, INK)
      P.ellipse(0.42, 0.18, 0.05, 0.065, [120, 205, 245]); P.poly([[0.385, 0.2], [0.455, 0.2], [0.42, 0.29]], [120, 205, 245]); P.ellipse(0.43, 0.17, 0.015, 0.02, WHITE); break }
    case 'tear': { // eyes squeezed sad, one tear running down
      both((s) => P.curve([s * E - 0.09, EY], [s * E, EY + 0.06], [s * E + 0.09, EY], 0.026, INK)); P.curve([-0.12, -0.36], [0, -0.28], [0.12, -0.36], 0.022, INK)
      P.line([[0.2, EY - 0.04], [0.21, -0.14], [0.2, -0.24]], 0.032, CYAN); P.ellipse(0.2, -0.26, 0.035, 0.04, CYAN); break }
    case 'shine': { // big glossy eyes with two highlights, a small smile (the cute look of the viral shorts)
      both((s) => { P.ellipse(s * 0.19, 0.08, 0.1, 0.135, INK); P.ellipse(s * 0.19 + 0.035, 0.14, 0.04, 0.05, WHITE); P.ellipse(s * 0.19 - 0.03, 0.02, 0.018, 0.022, WHITE); P.ellipse(s * 0.34, -0.11, 0.07, 0.035, BLUSH) })
      P.curve([-0.07, -0.28], [0, -0.33], [0.07, -0.28], 0.022, INK); break }
    case 'mad': { // angry brows over a wide toothy grin
      eyes(0.06, 0.1); both((s) => P.line([[s * 0.08, 0.24], [s * 0.3, 0.3]], 0.03, INK))
      const top = [], bot = []; for (let i = 0; i <= 10; i++) { const x = -0.28 + (i / 10) * 0.56, sag = -0.05 * (1 - (x / 0.28) ** 2); top.push([x, -0.22 + sag]); bot.push([x, -0.34 + sag * 1.6]) }
      P.poly(top.concat(bot.slice().reverse()), INK); P.poly(top.map(([x, y]) => [x * 0.9, y - 0.012]).concat(top.slice().reverse().map(([x, y]) => [x * 0.9, y - 0.06])), WHITE); break }
    case 'blank': break
    case 'dizzy': both((s) => { P.line([[s * E - 0.07, EY + 0.07], [s * E + 0.07, EY - 0.07]], 0.026, INK); P.line([[s * E - 0.07, EY - 0.07], [s * E + 0.07, EY + 0.07]], 0.026, INK) }); P.ellipse(0, -0.33, 0.07, 0.06, INK); break
    default: eyes(); mouthLine(0.11, -0.31) // neutral
  }
  if (talk && LIPSYNC.has(name)) drawTalk(P, talk)
}
/** The whole head wrap: skin with the face in the middle, scaled up from decal size without smoothing. */
const HAPPY_FACES = new Set(['smile', 'happy', 'grin', 'cute', 'love', 'laugh', 'epic', 'star', 'cat', 'shine', 'xd', 'buck', 'lash', 'tongue', 'wink'])
const SAD_FACES = new Set(['sad', 'cry', 'tear', 'worried', 'sweat', 'frown', 'shy'])
/** Face-pack pieces drawn only in white strokes (normal/happy eyes and mouths) vanish on pale skin: on a light face they
 * are drawn in dark ink instead. Pieces that mix white and black (scared eyes, teeth with an outline) stay as they are. */
function inked(FP, n, skin) {
  const img = FP.img[n], c = new T.Color(skin), light = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 0.55; if (!light) return img
  const W = (FP.white ??= {}); if (W[n] === undefined) { const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height).data; let op = 0, wh = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { op++; if (Math.min(d[i], d[i + 1], d[i + 2]) > 200) wh++ } W[n] = op && wh / op > 0.8 ? (() => { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#1c1c22'; x.fillRect(0, 0, cv.width, cv.height); return cv })() : null }
  return W[n] ?? img
}
function faceTexture(skin, name, talk, fx = {}) {
  const FP = globalThis.FK_FACEPACK, pair = !FP?.pack?.faces?.[name] && FP?.cat && isPair(name, FP.cat) ? resolvePair(name, FP.cat, fx.seed ?? 0) : null, set = pair && !pair.error ? [pair.eyes, pair.mouth, pair.decal] : FP?.pack?.faces?.[name]   // v3.8: "Eyes+mouth[+decal]" pairs (facepair.js)
  if (set) return canvas(FACE_W, FACE_H, (g, w, h) => {   // the face pack: eyes + mouth (+ blush or tears) drawn over the skin
    g.fillStyle = skin; g.fillRect(0, 0, w, h)
    if (fx.stubble) { const r = rng(11); for (let i = 0; i < 2600; i++) { const x = (r() - 0.5) * 0.7, y = -0.18 - r() * 0.4; g.fillStyle = `rgba(30,22,18,${0.16 + r() * 0.22})`; g.fillRect(w / 2 + x * w / (2 * Math.PI * HEAD_R), h / 2 - y * h / HEAD_H, 3, 3) } }
    let [eyes, mouth, over] = set
    const eyeCat = FP.cat ? Object.values(FP.cat.eyes).find((e) => e.file === eyes) : null, mouthMood = pair?.mood ?? (FP.cat ? Object.values(FP.cat.mouths).find((m) => m.file === mouth)?.mood : null)
    if (fx.blink && !/Closed|Happy|sleep|Blink/i.test(eyes ?? '')) { const b = eyeCat?.blink ?? 'eyes-ClosedEyes.png'; if (FP.img[b]) eyes = b }   // a blink, with the face's own closed eyes (an angry face blinks angry)
    if (talk && mouth !== null) { const L = (FP.cat && mouthMood ? talkFor(FP.cat, mouthMood) : null) ?? FP.pack.talk[HAPPY_FACES.has(name) ? 'happy' : SAD_FACES.has(name) ? 'sad' : 'neutral'];   /* talking in the face's mood: angry people talk angry */ mouth = talk.level <= 1 ? L[0] : talk.shape === 'wide' ? L[2] : talk.shape === 'round' ? L[3] : L[1] }
    const fw = (w / (2 * Math.PI * HEAD_R)) * 1.2, x0 = w / 2 - fw / 2   // the decal covers the front 1.2 x 1.2 studs of the head
    for (const n of [eyes, mouth, over]) if (n && FP.img[n]) g.drawImage(inked(FP, n, skin), x0, 0, fw, h)
    if (fx.freckles) { const r = rng(7); g.fillStyle = 'rgba(150,92,60,0.85)'; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w / 2 + s * (0.16 + r() * 0.15) * w / (2 * Math.PI * HEAD_R), h / 2 + (0.08 + r() * 0.1) * h / HEAD_H, 4, 0, 7); g.fill() } }
  })
  const P = pixelPad(); drawFace(P, name, talk)
  const ink = [40, 28, 24], freckle = [150, 92, 60]
  if (fx.lashes) for (const s of [-1, 1]) for (const k of [-1, 0, 1]) P.line([[s * 0.165 + k * 0.04, 0.23], [s * 0.165 + k * 0.06 + s * 0.02, 0.29]], 0.012, ink)   // lashes over each eye
  if (fx.freckles) { const r = rng(7); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) P.ellipse(s * (0.16 + r() * 0.16), -0.08 - r() * 0.1, 0.013, 0.013, freckle) }   // freckles across the cheeks
  const small = document.createElement('canvas'); small.width = P.w; small.height = P.h
  small.getContext('2d').putImageData(new ImageData(P.data, P.w, P.h), 0, 0)
  return canvas(FACE_W, FACE_H, (g, w, h) => { g.fillStyle = skin; g.fillRect(0, 0, w, h)
    if (fx.stubble) { const r = rng(11), sx = w / P.w * DPX, sy = h / P.h * DPX, cx = w / 2, cy = h / 2   // stubble: a shadow of tiny dark dots over the jaw and the upper lip
      for (let i = 0; i < 2600; i++) { const x = (r() - 0.5) * 0.74, y = -0.17 - r() * 0.42; if (Math.abs(x) > 0.36 - (y + 0.17) * -0.3) continue; g.fillStyle = `rgba(30,22,18,${0.18 + r() * 0.25})`; g.fillRect(cx + x * sx, cy - y * sy, 3, 3) } }
    g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, w, h) })
}
/** The classic head: a cylinder with rounded top and bottom edges. */
function headGeometry() {
  const r = HEAD_R, h = HEAD_H, c = 0.2, pts = [new T.Vector2(0, -h / 2)]
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); pts.push(new T.Vector2(r - c + Math.cos(a) * c, -h / 2 + c + Math.sin(a) * c)) }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new T.Vector2(r - c + Math.cos(a) * c, h / 2 - c + Math.sin(a) * c)) }
  pts.push(new T.Vector2(0, h / 2))
  const g = new T.LatheGeometry(pts, 56), pos = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) + h / 2) / h) // the picture maps straight by height
  g.computeVertexNormals()
  return g
}

// ---------- hair: a sculpted cap plus locks, with a strand texture ----------
/** A point on the head: polar angle from the top, angle around (0 = the face, 180 = the back), distance out from the scalp. */
const onHead = (polar, around, out = 0) => { const a = D(polar), b = D(around), r = 0.63 + out; return new T.Vector3(Math.sin(a) * Math.sin(b) * r, Math.cos(a) * r * 0.97 + 0.02, Math.sin(a) * Math.cos(b) * r) }
/** Hair styles. Angles are degrees from the top of the head; front / side / back are how far down the hairline goes. */
const HAIR = {
  //         hairline: front side back | lock tips | thickness | quiff: lift, where (deg around, 0 = front) | combed to the side | locks across | groove depth
  swept: { front: 50, side: 104, back: 112, tips: 9, thick: 0.075, quiff: 0.23, quiffAt: -14, sweep: 0.35, clumps: 10, relief: 1, wave: 1, down: 128 },
  messy: { front: 56, side: 104, back: 114, tips: 16, thick: 0.1, quiff: 0.16, quiffAt: 8, sweep: -0.2, clumps: 12, relief: 1.4, wave: 2.2, down: 132 },
  long: { panel: true, front: 50, side: 116, back: 124, tips: 8, thick: 0.08, quiff: 0.1, quiffAt: 0, sweep: 0.2, clumps: 11, relief: 0.9, wave: 1.2, down: 134 },
  bun: { front: 54, side: 100, back: 104, tips: 5, thick: 0.06, quiff: 0.04, quiffAt: 0, sweep: 0, clumps: 10, relief: 0.8, wave: 0.6, down: 122 },
  buzz: { front: 58, side: 100, back: 110, tips: 2, thick: 0.012, quiff: 0, quiffAt: 0, sweep: 0, clumps: 26, relief: 0.15, wave: 0.2, down: 120 },
  slick: { front: 44, side: 102, back: 114, tips: 3, thick: 0.07, quiff: 0.2, quiffAt: 0, sweep: 0, clumps: 18, relief: 0.45, wave: 0.25, down: 124 },
  afro: { front: 52, side: 104, back: 118, tips: 3, thick: 0.44, quiff: 0.12, quiffAt: 0, sweep: 0, clumps: 22, relief: 1.2, wave: 3, down: 126 },
  bob: { front: 36, side: 120, back: 128, tips: 6, thick: 0.13, quiff: 0.16, quiffAt: 35, sweep: 0.6, clumps: 9, relief: 0.7, wave: 0.6, down: 142 },
  spiky: { front: 50, side: 100, back: 112, tips: 10, thick: 0.06, quiff: 0.1, quiffAt: 0, sweep: 0, clumps: 14, relief: 1, wave: 1, down: 122 },
  mohawk: { front: 70, side: 96, back: 106, tips: 2, thick: 0.008, quiff: 0, quiffAt: 0, sweep: 0, clumps: 26, relief: 0.1, wave: 0.2, down: 116 },
  ponytail: { front: 52, side: 100, back: 106, tips: 5, thick: 0.06, quiff: 0.06, quiffAt: 0, sweep: 0.1, clumps: 10, relief: 0.8, wave: 0.6, down: 122 },
  pigtails: { front: 44, side: 100, back: 106, tips: 6, thick: 0.06, quiff: 0.04, quiffAt: 0, sweep: 0, clumps: 10, relief: 0.8, wave: 0.6, down: 122 },
  wolf: { front: 30, side: 112, back: 150, tips: 14, thick: 0.17, quiff: 0.12, quiffAt: 10, sweep: 0.25, clumps: 9, relief: 1.6, wave: 1.8, down: 150 },   // a fluffy layered wolf cut / mullet
  fluffy: { front: 28, side: 110, back: 124, tips: 10, thick: 0.22, quiff: 0.2, quiffAt: 0, sweep: 0, clumps: 11, relief: 1.4, wave: 1.4, down: 128 },   // big curtains with a middle part
  manbun: { front: 44, side: 102, back: 110, tips: 3, thick: 0.07, quiff: 0.12, quiffAt: 0, sweep: 0, clumps: 18, relief: 0.5, wave: 0.4, down: 122 },
  curlymop: { front: 34, side: 108, back: 118, tips: 8, thick: 0.18, quiff: 0.14, quiffAt: 0, sweep: 0, clumps: 16, relief: 1.8, wave: 3.2, down: 128 },
  curly: { front: 52, side: 106, back: 116, tips: 8, thick: 0.14, quiff: 0.1, quiffAt: 0, sweep: 0, clumps: 16, relief: 1.6, wave: 3, down: 128 },
  emo: { front: 40, side: 108, back: 118, tips: 12, thick: 0.1, quiff: 0.12, quiffAt: -30, sweep: 0.9, clumps: 11, relief: 1.2, wave: 1.4, down: 130 },
}
/** Every hair style name (plus 'none' and 'bald'). */
export const HAIR_STYLES = [...Object.keys(HAIR), 'none', 'bald']
/**
 * hair: { style: 'swept' | 'messy' | 'long' | 'bun' | 'none', color, seed? }
 * One solid shape wrapped over the head, like sculpted game hair: combed locks run from the front hairline over the
 * crown to the back, rounded on top with sharp grooves between them; the hairline ends in pointed lock tips; grooves
 * are shaded darker. It closes onto the scalp at the hairline, so no skin shows through.
 */
function buildHair(hair) {
  const g = new T.Group()
  if (!hair || hair.style === 'none' || hair.style === 'bald') return g
  const st = HAIR[hair.style] ?? HAIR.swept, r = rng(hair.seed ?? 7), base = new T.Color(hair.color ?? '#6a5444'), ph0 = r() * 6
  const NT = 120, NP = 260, pos = [], col = [], idx = []
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  // the head's surface along a direction: a boxy rounded shape, 0.62 out and 0.6 up
  const headR = (th) => 1 / (Math.abs(Math.sin(th) / 0.62) ** 5 + Math.abs(Math.cos(th) / 0.6) ** 5) ** 0.2
  const sw = st.sweep, cw = Math.cos(D(38)), sw2 = Math.sin(D(38)) // the whorl sits 38 degrees behind the top
  /** The hair at one direction: where the hairline is there, and the surface point and shade. */
  const at = (th, ph) => {
    const d = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)]
    // the locks radiate from a whorl at the back of the crown: forward over the top, down the sides, down the back
    const az = Math.atan2(d[0], d[2] * cw + d[1] * sw2) + sw, fromWhorl = Math.acos(Math.max(-1, Math.min(1, d[1] * cw - d[2] * sw2)))
    const wob = st.wave * (0.05 * Math.sin(fromWhorl * 4 + az * 3 + ph0) + 0.025 * Math.sin(fromWhorl * 9 + az * 7 + ph0 * 2))
    const calm = sm(D(6), D(32), fromWhorl) // no grooves right at the whorl, where the locks would pinch together
    const lockN = 1 - calm * (1 - Math.abs(Math.sin((az + wob) * st.clumps * 0.5 + ph0))), fine = Math.abs(Math.sin((az + wob) * st.clumps * 1.7 + 1.3))
    const aph = Math.abs(ph)
    const line = D(st.front) + (D(st.side) - D(st.front)) * sm(D(30), D(60), aph) + (D(st.back) - D(st.side)) * sm(D(105), D(150), aph)
    const edge = Math.min(D(st.down) - 0.03, line + D(st.tips) * lockN ** 1.6) // a lock's middle reaches lower than the grooves beside it: pointed tips
    const fade = sm(0, D(15), edge - th) // the hair thins down to the scalp at the hairline
    const top = Math.max(0, Math.cos(th))
    const quiff = st.quiff * Math.exp(-(((th - D(40)) / D(27)) ** 2)) * Math.exp(-(((ph - D(st.quiffAt)) / D(62)) ** 2))
    const hang = th > D(118) ? 0.62 / Math.max(0.2, Math.sin(th)) : headR(th) // below the head, long hair hangs straight down
    const R = hang + (st.thick + 0.07 * top * top + quiff) * fade + 0.012 + (0.07 * Math.sqrt(lockN) + 0 * fine) * fade * st.relief
    return { edge, p: [d[0] * R, d[1] * R, d[2] * R], sh: 0.76 + 0.32 * Math.sqrt(lockN) } // a few big soft clumps: grooves a little darker (fine ripples read as brushed metal)
  }
  for (let i = 0; i <= NT; i++) for (let k = 0; k <= NP; k++) {
    const th = (i / NT) * D(st.down), ph = (k / NP) * 2 * Math.PI - Math.PI // ph = 0 is the face
    let h = at(th, ph)
    // past the hairline: pull the point back onto it, so the edge is a clean line instead of grid steps
    if (th > h.edge) { let e = h.edge; for (let n = 0; n < 3; n++) e = at(e, ph).edge; h = at(Math.min(th, e), ph) }
    pos.push(...h.p); col.push(base.r * h.sh, base.g * h.sh, base.b * h.sh)
  }
  for (let i = 0; i < NT; i++) for (let k = 0; k < NP; k++) { const a = i * (NP + 1) + k, b = a + 1, c = a + NP + 1, e = c + 1; idx.push(a, c, b, b, c, e) }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals()
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: T.DoubleSide })
  const shell = new T.Mesh(geo, m); shell.castShadow = true; g.add(shell)
  /** A loose strand: a tapered tube along a path (points in studs from the head's centre). */
  const tuft = (pts, r0, parent = g) => {
    const curve = new T.CatmullRomCurve3(pts), N = 12, RS = 7, p = [], c = [], ix = [], P0 = new T.Vector3(), tan = new T.Vector3(), nx = new T.Vector3(), ny = new T.Vector3()
    for (let i = 0; i <= N; i++) { const u = i / N, rad = r0 * (1 - u * 0.92); curve.getPoint(u, P0); curve.getTangent(u, tan); nx.copy(P0).normalize().cross(tan).normalize(); ny.crossVectors(tan, nx).normalize()
      for (let k = 0; k < RS; k++) { const a = (k / RS) * Math.PI * 2; p.push(P0.x + (nx.x * Math.cos(a) * 1.5 + ny.x * Math.sin(a) * 0.7) * rad, P0.y + (nx.y * Math.cos(a) * 1.5 + ny.y * Math.sin(a) * 0.7) * rad, P0.z + (nx.z * Math.cos(a) * 1.5 + ny.z * Math.sin(a) * 0.7) * rad); const sh = 0.8 + 0.25 * Math.abs(Math.cos(a)); c.push(base.r * sh, base.g * sh, base.b * sh) } }
    for (let i = 0; i < N; i++) for (let k = 0; k < RS; k++) { const a = i * RS + k, b = i * RS + ((k + 1) % RS); ix.push(a, a + RS, b, b, a + RS, b + RS) }
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(p, 3)); tg.setAttribute('color', new T.Float32BufferAttribute(c, 3)); tg.setIndex(ix); tg.computeVertexNormals()
    const mesh = new T.Mesh(tg, m); mesh.castShadow = true; parent.add(mesh)
  }
  if (st.panel) {
    // long hair: a wide panel lying on the back, from the nape to the middle of the back, with lock tips at the bottom.
    // It is attached to the body (not the head), so it never swings through the chest when the head nods.
    const NX = 48, NY = 16, pp = [], pc = [], pi = []
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const v = j / NY, a = (i / NX) * 2 - 1, lock = Math.abs(Math.sin(a * Math.PI * 4.5 + ph0)), hw = 0.7 - 0.05 * v
      const y = -0.15 - v * (1.5 + 0.13 * lock), z = -(0.74 - 0.12 * v) - 0.08 * Math.cos((a * Math.PI) / 2) - 0.035 * Math.sqrt(lock) + 0.3 * Math.abs(a) ** 3
      pp.push(a * hw, y, z); const sh = 0.66 + 0.46 * Math.sqrt(lock); pc.push(base.r * sh, base.g * sh, base.b * sh)
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const q = j * (NX + 1) + i; pi.push(q, q + NX + 1, q + 1, q + 1, q + NX + 1, q + NX + 2) }
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); pg.setAttribute('color', new T.Float32BufferAttribute(pc, 3)); pg.setIndex(pi); pg.computeVertexNormals()
    const panel = new T.Mesh(pg, m); panel.castShadow = true; g.userData.back = new T.Group(); g.userData.back.add(panel)
  }
  if (hair.style === 'swept') for (const [a0, dir] of [[-22, -1], [26, 1]]) tuft([onHead(48, a0, 0.1), onHead(50, a0 + dir * 9, 0.2), onHead(64, a0 + dir * 20, 0.15), onHead(78, a0 + dir * 30, 0.07)], 0.05)
  if (hair.style === 'messy') for (let i = 0; i < 9; i++) { const pol = 12 + r() * 60, ar = r() * 360; tuft([onHead(pol, ar, 0.1), onHead(pol - 6, ar + 12, 0.3 + r() * 0.1), onHead(pol + 8, ar + 30, 0.24)], 0.06) }
  if (hair.style === 'bun' || hair.style === 'manbun') {
    const bg = new T.IcosahedronGeometry(0.33, 4), bp = bg.attributes.position, bc = [], v = new T.Vector3()
    for (let i = 0; i < bp.count; i++) { v.fromBufferAttribute(bp, i); const k = Math.sqrt(Math.abs(Math.sin(Math.atan2(v.x, v.z) * 6 + v.y * 9))); v.multiplyScalar(1 + 0.09 * k); bp.setXYZ(i, v.x, v.y, v.z); const sh = 0.68 + 0.42 * k; bc.push(base.r * sh, base.g * sh, base.b * sh) }
    bg.setAttribute('color', new T.Float32BufferAttribute(bc, 3)); bg.computeVertexNormals()
    const bun = new T.Mesh(bg, m); bun.position.set(0, hair.style === 'manbun' ? 0.72 : 0.62, hair.style === 'manbun' ? -0.3 : -0.46); bun.scale.set(1.1, 0.9, 1); if (hair.style === 'manbun') bun.scale.multiplyScalar(0.8); bun.castShadow = true; g.add(bun)
    for (const sd of [-1, 1]) tuft([onHead(54, sd * 44, 0.06), onHead(80, sd * 58, 0.11), onHead(112, sd * 54, 0.08), onHead(138, sd * 46, 0.1)], 0.05)
  }
  if (hair.style === 'spiky') for (let i = 0; i < 13; i++) { const pol = 10 + (i % 4) * 18 + r() * 8, ar = (i / 13) * 300 - 150 + r() * 14; tuft([onHead(pol, ar, 0.05), onHead(pol - 14, ar + (ar > 0 ? 8 : -8), 0.42 + r() * 0.12), onHead(pol - 22, ar, 0.62 + r() * 0.1)], 0.12) }   // anime spikes
  if (hair.style === 'mohawk') for (let i = 0; i < 9; i++) { const pol = -60 + i * 18, ar = pol < 0 ? 0 : 180, pa = Math.abs(pol); tuft([onHead(pa, ar, 0.02), onHead(pa, ar, 0.4), onHead(pa + 6, ar + 180 * 0, 0.66)], 0.13) }
  if (hair.style === 'ponytail') tuft([onHead(104, 180, 0.08), onHead(118, 180, 0.32), onHead(140, 180, 0.42), onHead(162, 180, 0.38)], 0.2)
  if (hair.style === 'pigtails') for (const sd of [-1, 1]) { const ball = new T.Mesh(new T.IcosahedronGeometry(0.24, 3), m); ball.position.copy(onHead(78, sd * 100, 0.18)); g.add(ball); tuft([onHead(84, sd * 104, 0.3), onHead(104, sd * 112, 0.42), onHead(128, sd * 112, 0.4)], 0.13) }
  if (hair.style === 'curly' || hair.style === 'curlymop') for (let i = 0; i < (hair.style === 'curlymop' ? 46 : 26); i++) { const ball = new T.Mesh(new T.IcosahedronGeometry(0.12 + r() * 0.06, 2), m); ball.position.copy(onHead(10 + r() * 96, r() * 360 - 180, 0.12 + r() * 0.06)); if (ball.position.z > 0.4 && ball.position.y < 0.25) continue; g.add(ball) }
  if (hair.style === 'wolf') { for (let i = 0; i < 7; i++) tuft([onHead(120 + i % 2 * 6, 150 + i * 10, 0.1), onHead(142, 150 + i * 10, 0.2), onHead(160, 148 + i * 10, 0.22)], 0.07); for (let i = 0; i < 5; i++) tuft([onHead(30, -50 + i * 25, 0.15), onHead(50, -46 + i * 23, 0.2), onHead(66, -44 + i * 22, 0.12)], 0.06) }   // the long layered back and a choppy fringe
  if (hair.style === 'fluffy') for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) tuft([onHead(24, sd * (10 + i * 14), 0.2), onHead(46, sd * (22 + i * 14), 0.22), onHead(70, sd * (40 + i * 12), 0.14)], 0.075)   // curtains from a middle part
  if (hair.style === 'emo') tuft([onHead(30, -20, 0.12), onHead(48, 10, 0.16), onHead(66, 22, 0.1), onHead(80, 26, 0.06)], 0.17)   // a long fringe swept over one eye
  if (hair.style === 'bob') for (const sd of [-1, 1]) tuft([onHead(100, sd * 130, 0.12), onHead(118, sd * 140, 0.26), onHead(130, sd * 150, 0.36)], 0.1)   // the flicked-out back
  return g
}

// ---------- body types ----------
/** Body shapes: torso width / depth, arm and leg thickness, head size, a stoop. All keep the same height and joints. */
export const BODIES = {
  normal: { tw: 2, td: 1, aw: 1, lw: 1 },
  muscle: { tw: 2.8, td: 1.35, aw: 1.35, lw: 1.2 },
  chubby: { tw: 2.5, td: 1.6, aw: 1.1, lw: 1.2 },
  skinny: { tw: 1.7, td: 0.85, aw: 0.8, lw: 0.82 },
  baby: { tw: 2, td: 1, aw: 1, lw: 1, head: 1.45 },
  old: { tw: 2, td: 1, aw: 1, lw: 1, hunch: 14 },
  // body shapes (the catalogue's avatars aren't all the classic block): same height, different build
  woman: { tw: 1.75, td: 0.9, aw: 0.74, lw: 0.86, taper: 0.68 },
  man: { tw: 2.55, td: 1.1, aw: 1.1, lw: 1.02, taper: 0.72 },
  r15: { tw: 2.05, td: 1, aw: 0.9, lw: 0.92, round: 0.34, hands: true, taper: 0.84, limb: 0.88, feet: true },
  r15woman: { tw: 1.72, td: 0.9, aw: 0.72, lw: 0.86, taper: 0.66, round: 0.34, hands: true, limb: 0.88, feet: true },
  boy: { tw: 1.95, td: 1.0, aw: 0.84, lw: 0.86, taper: 0.8, round: 0.34, hands: true, limb: 0.86, feet: true },   // Roblox's Boy body: rounded, limbs narrowing to wrist and ankle, hands and feet
  girl: { tw: 1.75, td: 0.9, aw: 0.74, lw: 0.82, taper: 0.68, flare: true, round: 0.4, hands: true, limb: 0.88, feet: true },
}
export const BODY_SHAPES = ['normal', 'woman', 'man', 'r15', 'r15woman', 'boy', 'girl']

// ---------- the avatar ----------
/**
 * o: { name, skin?: '#c09670', top: {kind, color, inner?, print?}, pants: {kind, color}, hair: {style, color}, scale?, seed? }
 * Returns { root, parts, name, setFace(name), speak(mouth), pose({ armL, armR, legL, legR, head, torso }), walk(phase, amp?), idle(t) }.
 * Angles are degrees. An arm or leg is [swing, out?] (swing forward is positive); head is [nod, turn, tilt].
 */
const OG_SKIN = ['#f5d0a9', '#f2c9a1', '#f6d7b8', '#efc49c', '#f3cba6', '#eabf96']
/** The OG look, enforced whatever the scene asks: human skin is the classic pale peach, and no plaid shirts (a solid tee in
 * the same colour). Fantasy skins (green, blue, grey, white ghosts) are kept. o.skinKeep: true keeps a chosen tone on purpose. */
function ogLook(o) {
  o = { ...o }
  if (!o.skinKeep && o.skin) { const c = new T.Color(o.skin), hsl = {}; c.getHSL(hsl)
    if (hsl.s > 0.12 && hsl.h > 0.02 && hsl.h < 0.14 && c.r >= c.g && c.g >= c.b) o.skin = OG_SKIN[[...String(o.name ?? 'x')].reduce((h, ch) => h + ch.charCodeAt(0), 0) % OG_SKIN.length] }
  if (!o.skin) o.skin = OG_SKIN[[...String(o.name ?? 'x')].reduce((h, ch) => h + ch.charCodeAt(0), 0) % OG_SKIN.length]
  if (o.top?.kind === 'plaid') o.top = { ...o.top, kind: 'tee' }
  return o
}
export function Classic(o) {
  o = ogLook(o)
  const skin = o.skin, root = new T.Group(); root.scale.setScalar(o.scale ?? 1); root.userData.person = true   /* the cutaway opens a building only for a person inside it */
  const BD = BODIES[o.body ?? 'normal'] ?? BODIES.normal, TW = BD.tw, TD = BD.td, AW = BD.aw, LW = BD.lw, SX = TW / 2 + AW / 2, HUNCH = D(BD.hunch ?? 0)
  const tt = topTextures({ seed: o.seed, ...(o.top ?? { kind: 'tee', color: '#c41e2c' }) }, skin), pt = pantsTextures({ seed: (o.seed ?? 1) + 1, ...(o.pants ?? { kind: 'jeans' }) }, skin)
  if (o.template?.shirt || o.template?.pants) {   // a classic Roblox outfit: the template's regions on the same faces Roblox puts them
    const S = o.template.shirt, Pn = o.template.pants, base = (fill) => canvas(4, 4, (g) => { g.fillStyle = fill; g.fillRect(0, 0, 4, 4) })
    const under = (r) => [Pn, S]   // pants under the shirt on the torso, like Roblox
    if (S || Pn) { tt.front = tplTex(under(), TPL.torso.front, 512, 512, skin); tt.back = tplTex(under(), TPL.torso.back, 512, 512, skin); tt.plain = tplTex(under(), TPL.torso.right, 256, 512, skin); tt.cap = tplTex(under(), TPL.torso.up, 256, 128, skin) }
    if (S) tt.arm = tplTex([S], TPL.armR.front, 256, 512, skin)
    if (Pn) { pt.front = tplTex([Pn], TPL.armR.front, 256, 512, skin); pt.side = tplTex([Pn], TPL.armR.right, 256, 512, skin) } }
  const box = (w, h, d, mats, rr = 0.12) => { const m = new T.Mesh(new RoundedBoxGeometry(w, h, d, 3, rr), mats); // rounded edges catch the light, like moulded plastic
    m.castShadow = true; m.receiveShadow = true; return m }
  const narrow = (m, k, top) => { if (!k || k === 1) return; const pa = m.geometry.attributes.position, h = m.geometry.parameters?.height ?? 2; for (let i = 0; i < pa.count; i++) { const t = Math.min(1, Math.max(0, pa.getY(i) / h + 0.5)), f = top ? k + (1 - k) * t : 1 - (1 - k) * (1 - t) * 0 - (1 - k) * (1 - t); pa.setX(i, pa.getX(i) * f); pa.setZ(i, pa.getZ(i) * f) } pa.needsUpdate = true; m.geometry.computeVertexNormals() }   // a limb narrowing toward the wrist or ankle
  const parts = {}
  // legs: pivot at the hip
  const hip = {}
  for (const [s, x] of [['L', LW / 2], ['R', -LW / 2]]) {
    const g = new T.Group(); g.position.set(x, 2, 0); root.add(g); hip[s] = g
    const leg = box(0.99 * LW, 2, 0.99 * LW, [mat(pt.side), mat(pt.side), mat(pt.cap), mat(pt.cap), mat(pt.front), mat(pt.side)], BD.round ?? 0.12); leg.position.y = -1; g.add(leg); parts['leg' + s] = leg; narrow(leg, BD.limb, true)
    if (BD.feet) { const ft = box(0.86 * LW, 0.34, 1.12 * LW, mat(pt.cap), 0.15); ft.position.set(0, -1.83, 0.14 * LW); g.add(ft) }   // a foot that sticks out a little at the front
    const sole = new T.Mesh(new T.BoxGeometry(0.9 * LW, 0.06, 0.9 * LW), new T.MeshBasicMaterial({ visible: false })); sole.position.y = -1.97; g.add(sole); parts['sole' + s] = sole
  }
  // body: torso, arms and head turn together around the waist
  const body = new T.Group(); body.position.y = 2; root.add(body)
  const torso = box(TW, 2, TD, [mat(tt.plain), mat(tt.plain), mat(tt.cap), mat(tt.cap), mat(tt.front), mat(tt.back)], BD.round ? 0.2 : 0.12); torso.position.y = 1; body.add(torso); parts.torso = torso
  if (BD.taper) { const pa = torso.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const t = Math.min(1, Math.max(0, (pa.getY(i) + 1) / 2)), k = BD.flare ? (t < 0.3 ? 1 - (1 - BD.taper) * (t / 0.3) : BD.taper + (1 - BD.taper) * (t - 0.3) / 0.7) : BD.taper + (1 - BD.taper) * t; pa.setX(i, pa.getX(i) * k)   /* flare: an hourglass, hips out again */ } pa.needsUpdate = true; torso.geometry.computeVertexNormals() }   // a waist: narrower at the hips than the shoulders
  const sh = {}
  for (const [s, x] of [['L', SX], ['R', -SX]]) {
    const g = new T.Group(); g.position.set(x, 1.5, 0); body.add(g); sh[s] = g
    const arm = box(0.99 * AW, BD.hands ? 1.66 : 2, 0.99 * AW, [mat(tt.arm), mat(tt.arm), mat(tt.cap), flat(skin), mat(tt.arm), mat(tt.arm)], BD.round ?? 0.12); arm.position.y = BD.hands ? -0.33 : -0.5; g.add(arm); parts['arm' + s] = arm; narrow(arm, BD.limb, true)
    if (BD.hands) { const hk = BD.limb ?? 1, hand = box(0.96 * AW * hk, 0.5, 0.86 * AW * hk, flat(skin), 0.2); hand.position.set(0, -1.38, 0.04); hand.rotation.x = 0.25; g.add(hand) }   // a separate hand under the sleeve (the jointed body)
  }
  const neck = new T.Group(); neck.position.y = 2; neck.scale.setScalar(BD.head ?? 1); body.add(neck)
  const faces = {}, headMat = new T.MeshStandardMaterial({ roughness: o.hair?.style === 'bald' ? 0.5 : 0.95, metalness: 0 })   // matte like the body: a sheen on the flat face plate washed the skin out (a bald head keeps a little shine)
  let talkKey = '', blinkOn = false
  const show = () => {
    const talk = talkKey && (LIPSYNC.has(C.face) || (typeof C.face === 'string' && C.face.includes('+') && !/^(ClosedEyes|Blink|HardBlink|squintblink)/.test(C.face))) ? { level: Number(talkKey[0]), shape: talkKey.slice(1) } : null, k = C.face + (talk ? '|' + talkKey : '') + (blinkOn ? '|b' : '')
    faces[k] ??= faceTexture(skin, C.face, talk, { freckles: o.freckles, lashes: o.lashes, stubble: o.stubble, blink: blinkOn }); headMat.map = faces[k]; headMat.needsUpdate = true
  }
  const head = new T.Mesh(headGeometry(), headMat); head.rotation.y = Math.PI; head.position.y = 0.56; head.castShadow = true; neck.add(head); parts.head = head
  const hairG = buildHair(o.hair); hairG.position.y = 0.56; neck.add(hairG)
  if (hairG.userData.back) { hairG.userData.back.position.y = 2.56; hairG.userData.back.scale.set(TW / 2, 1, TD); body.add(hairG.userData.back) }
  const gm = (color, rough = 0.66) => new T.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.08, clearcoatRoughness: 0.6 })
  const cyl = (rt, rb, h, color, seg = 28) => { const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), gm(color)); m.castShadow = true; return m }
  const blk = (w, h, d, color) => { const m = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.05, h / 3)), gm(color)); m.castShadow = true; return m }
  /** Things to wear. The head's centre is the origin, +z is the face, the top of the head is y 0.6. */
  const GEAR = {
    hardhat: (c = '#f2c230') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.7, 28, 14, 0, 6.283, 0, 1.571), gm(c)); dome.scale.y = 0.78; dome.position.y = 0.42; dome.castShadow = true; const brim = cyl(0.8, 0.8, 0.08, c); brim.position.set(0, 0.42, 0.12); const rib = blk(0.16, 0.5, 1.3, c); rib.position.y = 0.7; g.add(dome, brim, rib); return g },
    cap: (c = '#d8322c') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.68, 28, 14, 0, 6.283, 0, 1.571), gm(c)); dome.scale.y = 0.7; dome.position.y = 0.4; dome.castShadow = true; const bill = blk(0.9, 0.07, 0.7, c); bill.position.set(0, 0.44, 0.86); g.add(dome, bill); return g },
    tophat: (c = '#1c1c22', band = '#d8322c') => { const g = new T.Group(), brim = cyl(1.02, 1.02, 0.05, c, 40), top = cyl(0.6, 0.55, 1.05, c, 32), lid = cyl(0.62, 0.62, 0.05, c, 32), b = cyl(0.565, 0.565, 0.14, band, 32); brim.position.y = 0.47; brim.scale.z = 0.92; top.position.y = 1.0; lid.position.y = 1.52; b.position.y = 0.58; g.add(brim, top, lid, b); return g },   // seated on the head (brim at the forehead), a crown that widens a little to the top, a slim band
    fedora: (c = '#b01818', band = '#1c1c22') => { const g = new T.Group(), brim = cyl(1.05, 1.05, 0.08, c), top = cyl(0.6, 0.7, 0.55, c), b = cyl(0.71, 0.71, 0.14, band); brim.position.y = 0.6; top.position.y = 0.9; b.position.y = 0.72; g.add(brim, top, b); return g },
    strawhat: (c = '#e3c07a', band = '#c8392f') => { const g = new T.Group(), brim = cyl(1.42, 1.42, 0.06, c), top = cyl(0.62, 0.7, 0.46, c), b = cyl(0.71, 0.71, 0.13, band); brim.position.y = 0.6; top.position.y = 0.86; b.position.y = 0.7; for (const m of [brim, top]) m.material.roughness = 0.95; g.add(brim, top, b); return g },
    cowboy: (c = '#a9794a', band = '#5d381a') => { const g = new T.Group(), brim = cyl(1.3, 1.3, 0.08, c), top = cyl(0.52, 0.68, 0.7, c), b = cyl(0.69, 0.69, 0.12, band); brim.position.y = 0.6; brim.scale.z = 0.8; top.position.y = 0.96; b.position.y = 0.7; g.add(brim, top, b); return g },
    beanie: (c = '#2f7de8') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.69, 28, 14, 0, 6.283, 0, 1.571), gm(c, 0.9)); dome.position.y = 0.3; dome.castShadow = true; const cuff = cyl(0.7, 0.7, 0.22, c); cuff.position.y = 0.36; const pom = new T.Mesh(new T.SphereGeometry(0.2, 14, 10), gm('#ffffff', 0.9)); pom.position.y = 1.02; g.add(dome, cuff, pom); return g },
    crown: (c = '#f2c230') => { const g = new T.Group(), ring = cyl(0.6, 0.6, 0.3, c); ring.position.y = 0.72; g.add(ring); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, p = new T.Mesh(new T.ConeGeometry(0.14, 0.34, 4), gm(c)); p.position.set(Math.sin(a) * 0.5, 1.02, Math.cos(a) * 0.5); g.add(p) } return g },
    glasses: (c = '#f2c230', lens = '#ffe9a0') => { const g = new T.Group(); for (const sx of [-1, 1]) { const rim = new T.Mesh(new T.TorusGeometry(0.2, 0.035, 8, 24), gm(c, 0.3)), l = new T.Mesh(new T.CircleGeometry(0.19, 24), new T.MeshBasicMaterial({ color: lens })); rim.position.set(sx * 0.25, 0.14, 0.64); l.position.set(sx * 0.25, 0.14, 0.635); g.add(rim, l) } const br = blk(0.14, 0.04, 0.04, c); br.position.set(0, 0.16, 0.64); g.add(br); return g },
    shades: (c = '#16161c') => { const g = new T.Group(), gl = new T.MeshPhysicalMaterial({ color: c, roughness: 0.12, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 })   // real sunglasses: two glossy lenses, a top bar, a bridge
      for (const sx of [-1, 1]) { const l = new T.Mesh(new RoundedBoxGeometry(0.44, 0.27, 0.05, 3, 0.1), gl); l.position.set(sx * 0.26, 0.12, 0.66); l.rotation.y = sx * 0.12; l.castShadow = true; g.add(l) }
      const top = blk(1.08, 0.06, 0.06, c); top.position.set(0, 0.26, 0.66); const br = blk(0.12, 0.05, 0.05, c); br.position.set(0, 0.17, 0.67); g.add(top, br); return g },
    robbermask: (c = '#16161c') => { const g = new T.Group(), band = new T.Mesh(new T.CylinderGeometry(0.665, 0.665, 0.34, 28, 1, true), gm(c, 0.85)); band.position.y = 0.13; band.material.side = T.DoubleSide; g.add(band)   // a burglar's eye mask with eye holes
      for (const sx of [-1, 1]) { const w = new T.Mesh(new T.CircleGeometry(0.1, 18), new T.MeshBasicMaterial({ color: '#ffffff' })); w.position.set(sx * 0.2, 0.13, 0.672); const pu = new T.Mesh(new T.CircleGeometry(0.05, 14), new T.MeshBasicMaterial({ color: '#111111' })); pu.position.set(sx * 0.2, 0.13, 0.675); g.add(w, pu) } return g },
    pacifier: (c = '#ff8fc8') => { const g = new T.Group(), guard = blk(0.36, 0.2, 0.06, c); guard.position.set(0, -0.28, 0.66); const ring = new T.Mesh(new T.TorusGeometry(0.1, 0.03, 8, 18), gm('#ffffff', 0.3)); ring.position.set(0, -0.3, 0.72); g.add(guard, ring); return g },
    chefhat: (c = '#f6f6f6') => { const g = new T.Group(), band = cyl(0.66, 0.66, 0.36, c), puff = new T.Mesh(new T.SphereGeometry(0.62, 24, 14), gm(c, 0.9)); band.position.y = 0.66; puff.scale.set(1.15, 0.8, 1.15); puff.position.y = 1.08; puff.castShadow = true; g.add(band, puff); return g },
    pilotcap: (c = '#1c2233', badge = '#e2b53a') => { const g = new T.Group(), top = cyl(0.78, 0.64, 0.3, c), visor = blk(0.9, 0.06, 0.5, '#111111'), b = blk(0.24, 0.16, 0.04, badge); top.position.y = 0.72; visor.position.set(0, 0.56, 0.62); visor.rotation.x = 0.25; b.position.set(0, 0.72, 0.72); g.add(top, visor, b); return g },
    headphones: (c = '#22242c', pad = '#d8322c') => { const g = new T.Group(), band = new T.Mesh(new T.TorusGeometry(0.68, 0.06, 8, 28, Math.PI), gm(c)); band.position.y = 0.1; g.add(band); for (const sx of [-1, 1]) { const cup = cyl(0.24, 0.24, 0.16, pad, 18); cup.rotation.z = Math.PI / 2; cup.position.set(sx * 0.7, 0.08, 0); g.add(cup) } return g },
    antlers: (c = '#8a5a2c') => { const g = new T.Group(); for (const sx of [-1, 1]) { const a = blk(0.1, 0.8, 0.1, c); a.position.set(sx * 0.36, 0.98, 0); a.rotation.z = -sx * 0.4; const b = blk(0.08, 0.4, 0.08, c); b.position.set(sx * 0.62, 1.12, 0); b.rotation.z = -sx * 1.1; g.add(a, b) } return g },
    // ---- ears and animal heads
    ears: (c = '#3a3a40', inner = '#f6b7d6') => { const g = new T.Group(); for (const sx of [-1, 1]) { const e = new T.Mesh(new T.ConeGeometry(0.2, 0.46, 4), gm(c)); e.position.set(sx * 0.36, 0.78, 0); e.rotation.set(0, Math.PI / 4, -sx * 0.25); e.castShadow = true; const i = new T.Mesh(new T.ConeGeometry(0.11, 0.3, 4), gm(inner)); i.position.set(sx * 0.36, 0.76, 0.07); i.rotation.copy(e.rotation); g.add(e, i) } return g },
    bunny: (c = '#f4f4f4', inner = '#f6b7d6') => { const g = new T.Group(); for (const sx of [-1, 1]) { const e = blk(0.2, 0.9, 0.12, c); e.position.set(sx * 0.26, 1.04, 0); e.rotation.z = -sx * 0.16; const i = blk(0.1, 0.66, 0.02, inner); i.position.set(sx * 0.26, 1.04, 0.07); i.rotation.z = -sx * 0.16; g.add(e, i) } return g },
    horns: (c = '#e8e2d2') => { const g = new T.Group(); for (const sx of [-1, 1]) { const e = new T.Mesh(new T.ConeGeometry(0.17, 0.72, 10), gm(c)); e.position.set(sx * 0.44, 0.9, 0.1); e.rotation.z = -sx * 0.5; e.castShadow = true; g.add(e) } return g },
    mask: (c = '#6b6f7a', muzzle = '#e8e2d2') => { // an animal head: a hood over the head, ears, a muzzle and a nose (wolf, raccoon, panda, fox by colour)
      const g = new T.Group(), hood = cyl(0.68, 0.68, 1.26, c); hood.position.y = 0.02; g.add(hood)
      for (const sx of [-1, 1]) { const e = new T.Mesh(new T.ConeGeometry(0.22, 0.46, 4), gm(c)); e.position.set(sx * 0.4, 0.84, 0); e.rotation.set(0, Math.PI / 4, -sx * 0.25); e.castShadow = true; const eye = blk(0.2, 0.16, 0.04, '#16161c'); eye.position.set(sx * 0.27, 0.16, 0.67); const gl = blk(0.07, 0.07, 0.05, '#ffffff'); gl.position.set(sx * 0.3, 0.19, 0.68); g.add(e, eye, gl) }
      const mz = blk(0.52, 0.36, 0.3, muzzle); mz.position.set(0, -0.2, 0.74); const nose = blk(0.2, 0.13, 0.1, '#16161c'); nose.position.set(0, -0.06, 0.92); g.add(mz, nose)
      for (const sx of [-1, 1]) { const ck = new T.Mesh(new T.ConeGeometry(0.2, 0.42, 4), gm(muzzle)); ck.rotation.z = sx * 1.9; ck.position.set(sx * 0.66, -0.26, 0.2); const inr = new T.Mesh(new T.ConeGeometry(0.12, 0.3, 4), gm(muzzle)); inr.position.set(sx * 0.4, 0.82, 0.08); inr.rotation.set(0, Math.PI / 4, -sx * 0.25); g.add(ck, inr) } return g },
    // ---- more for the head and face
    nerd: (c = '#16161c') => { const g = new T.Group(); for (const sx of [-1, 1]) { const top = blk(0.4, 0.05, 0.05, c), bot = blk(0.4, 0.05, 0.05, c), l = blk(0.05, 0.28, 0.05, c), r2 = blk(0.05, 0.28, 0.05, c); top.position.set(sx * 0.26, 0.28, 0.64); bot.position.set(sx * 0.26, 0.02, 0.64); l.position.set(sx * 0.07, 0.15, 0.64); r2.position.set(sx * 0.45, 0.15, 0.64); g.add(top, bot, l, r2) } const br = blk(0.14, 0.05, 0.05, c); br.position.set(0, 0.2, 0.64); g.add(br); return g },
    goggles: (c = '#5a5d63', lens = '#9ad4ff', up = 0) => { const g = new T.Group(), y = 0.42 + up, rr = up ? 0.68 : 0.62, strap = cyl(rr + 0.04, rr + 0.04, 0.16, '#22242c'); strap.position.y = y; g.add(strap); for (const sx of [-1, 1]) { const rim = cyl(0.2, 0.2, 0.12, c, 18), l = cyl(0.15, 0.15, 0.13, lens, 18); rim.rotation.x = l.rotation.x = Math.PI / 2; rim.position.set(sx * 0.24, y, rr); l.position.set(sx * 0.24, y, rr + 0.01); g.add(rim, l) } return g },   // up: pushed up onto the forehead or a hat band (steampunk)
    clips: (c = '#ff8fc8') => { const g = new T.Group(); for (const sx of [-1, 1]) for (const k of [-1, 1]) { const h = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), gm(c)); h.position.set(sx * 0.5 + k * 0.07, 0.42, 0.42); g.add(h) } return g },
    headband: (c = '#b5651d') => { const g = new T.Group(), b = new T.Mesh(new T.TorusGeometry(0.64, 0.09, 8, 28, Math.PI), gm(c, 0.8)); b.position.y = 0.12; g.add(b); return g },
    flower: (c = '#ff5fb0', mid = '#ffd21f') => { const g = new T.Group(); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, pt = new T.Mesh(new T.SphereGeometry(0.11, 10, 8), gm(c)); pt.position.set(0.5 + Math.cos(a) * 0.13, 0.5 + Math.sin(a) * 0.13, 0.4); g.add(pt) } const m = new T.Mesh(new T.SphereGeometry(0.09, 10, 8), gm(mid)); m.position.set(0.5, 0.5, 0.46); g.add(m); return g },
    halo: (c = '#ffe14a') => { const g = new T.Group(), h = new T.Mesh(new T.TorusGeometry(0.42, 0.05, 8, 28), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6 })); h.rotation.x = Math.PI / 2; h.position.y = 1.05; g.add(h); return g },
    hoodup: (c = '#16161c') => { const g = new T.Group(), m = gm(c, 0.85); m.side = T.DoubleSide   // a sweatshirt hood pulled up: wraps the back, sides and top of the head, the whole face open at the front, a thick rim framing it, the hood falling onto the shoulders behind
      const open = D(62), shell = new T.Mesh(new T.CylinderGeometry(0.78, 0.86, 1.3, 36, 1, true, open, Math.PI * 2 - 2 * open), m); shell.position.y = -0.02; shell.castShadow = true; g.add(shell)
      const cap = new T.Mesh(new T.SphereGeometry(0.8, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2), m); cap.position.y = 0.62; cap.scale.y = 0.5; cap.castShadow = true; g.add(cap)
      for (const sx of [-1, 1]) { const rim = new T.Mesh(new RoundedBoxGeometry(0.16, 1.5, 0.2, 3, 0.07), m); rim.position.set(sx * 0.8 * Math.sin(open), 0.05, 0.8 * Math.cos(open)); rim.rotation.y = sx * open; rim.castShadow = true; g.add(rim) }
      const brow = new T.Mesh(new T.TorusGeometry(0.62, 0.09, 10, 28, Math.PI), m); brow.position.set(0, 0.6, 0.38); brow.scale.set(1.08, 0.42, 1); brow.rotation.x = -0.35; g.add(brow)
      const drape = new T.Mesh(new RoundedBoxGeometry(1.25, 0.5, 0.36, 3, 0.14), m); drape.position.set(0, -0.62, -0.5); drape.castShadow = true; g.add(drape)
      return g },
    hood: (c = '#16161c') => { const g = new T.Group(), top = new T.Mesh(new T.CylinderGeometry(0.66, 0.66, 0.66, 28), gm(c, 0.8)), cap = new T.Mesh(new T.SphereGeometry(0.66, 28, 10, 0, 6.283, 0, 1.571), gm(c, 0.8)); top.position.y = 0.3; cap.position.y = 0.5; cap.scale.y = 0.3; top.castShadow = true; g.add(top, cap); return g }, // the top half of the head covered, mouth showing: wear it with the 'sharp' or 'fangs' face
    // ---- costume heads (the onesies and costumes of the Avatar RBX catalogue)
    animalhood: (kind = 'cat', c = '#f2a33a', inner = '#f4e9d8') => { const g = new T.Group(), hood = new T.Mesh(new T.SphereGeometry(0.74, 28, 16, 0, 6.283, 0, 1.9), gm(c, 0.9)); hood.position.y = 0.05; hood.rotation.x = -0.35; hood.castShadow = true; g.add(hood)
      const rim = new T.Mesh(new T.TorusGeometry(0.66, 0.09, 10, 28), gm(c, 0.9)); rim.position.set(0, 0.0, 0.3); rim.scale.y = 1.06; g.add(rim)   // the hood's own edge round the face (a white ring looked stuck on)
      const ear = (geo, x, y, z, rz, col = c) => { const e = new T.Mesh(geo, gm(col, 0.9)); e.position.set(x, y, z); e.rotation.z = rz; e.castShadow = true; g.add(e); return e }
      if (kind === 'cat' || kind === 'fox') for (const sx of [-1, 1]) { const tall = kind === 'fox' ? 0.75 : 0.58; ear(new T.ConeGeometry(0.3, tall, 4), sx * 0.38, 0.78 + tall / 3, -0.05, -sx * 0.3).rotation.y = Math.PI / 4; ear(new T.ConeGeometry(0.17, tall * 0.7, 4), sx * 0.38, 0.76 + tall / 3, 0.04, -sx * 0.3, inner).rotation.y = Math.PI / 4 }
      if (kind === 'bear' || kind === 'panda') for (const sx of [-1, 1]) ear(new T.SphereGeometry(0.3, 14, 10), sx * 0.48, 0.72, -0.05, 0, kind === 'panda' ? '#16161c' : c)
      if (kind === 'bunny') for (const sx of [-1, 1]) { const e = ear(new T.CapsuleGeometry(0.13, 0.75, 4, 10), sx * 0.24, 1.2, -0.05, -sx * 0.15); ear(new T.CapsuleGeometry(0.07, 0.6, 4, 8), sx * 0.24, 1.2, 0.04, -sx * 0.15, inner) }
      if (kind === 'dino') for (let k = 0; k < 5; k++) ear(new T.ConeGeometry(0.13, 0.32, 4), 0, 0.72 - k * 0.12 + Math.max(0, 0.1 - k * 0.04), 0.2 - k * 0.22, 0, inner).rotation.x = -0.4 - k * 0.15
      if (kind === 'shark') { const fin = ear(new T.ConeGeometry(0.26, 0.6, 3), 0, 1.0, -0.1, 0, c); fin.scale.z = 0.35; for (let k = 0; k < 7; k++) { const t = ear(new T.ConeGeometry(0.05, 0.12, 3), -0.42 + k * 0.14, 0.6, 0.52, Math.PI, '#ffffff') } }
      if (kind === 'cow') for (const sx of [-1, 1]) { ear(new T.ConeGeometry(0.07, 0.3, 8), sx * 0.3, 0.86, 0, -sx * 0.6, '#f4e9d8'); ear(new T.SphereGeometry(0.16, 10, 8), sx * 0.66, 0.5, 0, 0).scale.set(1.4, 0.6, 0.8) }
      if (kind === 'penguin') { const bk = ear(new T.ConeGeometry(0.1, 0.24, 8), 0, 0.68, 0.56, 0, '#f2a33a'); bk.rotation.x = Math.PI / 2 }
      return g },
    tail: (kind = 'cat', c = '#f2a33a', tip = '#f4e9d8') => { const g = new T.Group()
      if (kind === 'fox') { const t = new T.Mesh(new T.ConeGeometry(0.32, 1.4, 12), gm(c, 0.9)); t.rotation.x = -2.1; t.position.set(0, 0.35, -1.05); const tp = new T.Mesh(new T.ConeGeometry(0.16, 0.42, 12), gm(tip, 0.9)); tp.rotation.x = -2.1; tp.position.set(0, 0.08, -1.62); g.add(t, tp) }
      else if (kind === 'dino' || kind === 'shark') { const t = new T.Mesh(new T.ConeGeometry(0.36, 1.6, 12), gm(c, 0.9)); t.rotation.x = -1.9; t.position.set(0, 0.2, -1.2); g.add(t); if (kind === 'shark') { const f = new T.Mesh(new T.ConeGeometry(0.3, 0.6, 3), gm(c, 0.9)); f.position.set(0, 0.0, -1.95); f.scale.z = 0.3; g.add(f) } }
      else if (kind === 'bear' || kind === 'panda' || kind === 'bunny') { const t = new T.Mesh(new T.SphereGeometry(0.2, 12, 10), gm(kind === 'bunny' ? '#ffffff' : c, 0.9)); t.position.set(0, 0.35, -0.62); g.add(t) }
      else { for (let k = 0; k < 7; k++) { const sgm = new T.Mesh(new T.SphereGeometry(0.1, 8, 6), gm(k > 5 ? tip : c, 0.9)); sgm.position.set(0, 0.3 + Math.sin(k * 0.45) * 0.5, -0.6 - k * 0.16); g.add(sgm) } }
      g.traverse((m) => { if (m.isMesh) m.castShadow = true }); return g },
    knighthelm: (c = '#b8bec6', plume = '#c8392f') => { const g = new T.Group(), h = cyl(0.7, 0.68, 1.3, c); h.position.y = 0.05; const top = new T.Mesh(new T.SphereGeometry(0.7, 24, 10, 0, 6.283, 0, 1.571), gm(c, 0.35)); top.position.y = 0.7; const slit = blk(0.9, 0.08, 0.1, '#16161c'); slit.position.set(0, 0.25, 0.7); const p = new T.Mesh(new T.ConeGeometry(0.2, 0.9, 10), gm(plume)); p.position.y = 1.5; g.add(h, top, slit, p); h.material.metalness = top.material.metalness = 0.6; return g },
    vikinghelm: (c = '#9aa0a8', horn = '#f4e9d8') => { const g = new T.Group(), d = new T.Mesh(new T.SphereGeometry(0.7, 24, 12, 0, 6.283, 0, 1.571), gm(c, 0.4)); d.position.y = 0.32; d.material.metalness = 0.5; const band = cyl(0.71, 0.71, 0.16, '#8a5a2c'); band.position.y = 0.36; g.add(d, band); for (const sx of [-1, 1]) { const h = new T.Mesh(new T.ConeGeometry(0.14, 0.7, 12), gm(horn)); h.position.set(sx * 0.72, 0.8, 0); h.rotation.z = -sx * 0.7; g.add(h) } return g },
    firehelmet: (c = '#c8392f') => { const g = new T.Group(), d = new T.Mesh(new T.SphereGeometry(0.7, 24, 12, 0, 6.283, 0, 1.571), gm(c, 0.3)); d.scale.y = 0.85; d.position.y = 0.34; const brim = cyl(0.95, 0.95, 0.06, c); brim.position.set(0, 0.36, -0.18); brim.scale.z = 1.25; const sh = blk(0.36, 0.42, 0.06, '#f2c230'); sh.position.set(0, 0.62, 0.68); g.add(d, brim, sh); return g },
    spacehelmet: (c = '#f4f4f4') => { const g = new T.Group(), b = new T.Mesh(new T.SphereGeometry(0.95, 28, 20), new T.MeshPhysicalMaterial({ color: '#dff2ff', roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.32, clearcoat: 1 })); b.position.y = 0.05; const ring = cyl(0.8, 0.86, 0.22, c); ring.position.y = -0.62; g.add(b, ring); return g },
    tricorn: (c = '#16161c', trim = '#e2b53a') => { const g = new T.Group(), brim = cyl(0.98, 0.98, 0.08, c, 3); brim.position.y = 0.66; brim.rotation.y = Math.PI; const top = cyl(0.58, 0.64, 0.42, c); top.position.y = 0.88; const tr = new T.Mesh(new T.TorusGeometry(0.62, 0.035, 6, 3), gm(trim)); tr.rotation.x = Math.PI / 2; tr.rotation.z = Math.PI / 2; tr.position.y = 0.7; g.add(brim, top, tr); return g },
    visor: (c = '#f4f4f4') => { const g = new T.Group(), band = cyl(0.66, 0.66, 0.16, c); band.position.y = 0.42; const brim = blk(0.9, 0.05, 0.5, c); brim.position.set(0, 0.36, 0.82); g.add(band, brim); return g },
    eyepatch: (c = '#16161c') => { const g = new T.Group(), strap = cyl(0.64, 0.64, 0.05, c); strap.position.y = 0.18; strap.rotation.z = 0.25; const p = blk(0.26, 0.26, 0.05, c); p.position.set(0.22, 0.12, 0.62); g.add(strap, p); return g },
    ninjamask: (c = '#16161c') => { const g = new T.Group(), m = blk(1.28, 0.5, 0.1, c); m.position.set(0, -0.28, 0.6); const band = cyl(0.64, 0.64, 0.5, c); band.position.y = -0.28; band.scale.z = 0.98; g.add(m, band); return g },
    tutu: (c = '#ff9ec7') => { const g = new T.Group(), t = new T.Mesh(new T.CylinderGeometry(1.15, 1.6, 0.36, 28, 1, true), gm(c, 0.8)); t.material.side = T.DoubleSide; t.position.y = 0.05; const t2 = t.clone(); t2.scale.set(0.9, 0.8, 0.9); t2.position.y = 0.16; g.add(t, t2); return g },
    slouchy: (c = '#a8322c') => { const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(0.72, 28, 14, 0, 6.283, 0, 1.75), gm(c, 0.9)); dome.position.set(0, 0.34, -0.12); dome.scale.set(1, 0.95, 1.12); dome.castShadow = true; const cuff = cyl(0.7, 0.7, 0.2, c); cuff.position.y = 0.38; g.add(dome, cuff); return g },
    bucket: (c = '#22242c') => { const g = new T.Group(), top = cyl(0.6, 0.7, 0.5, c), brim = cyl(0.72, 1.02, 0.26, c); top.position.y = 0.82; brim.position.y = 0.5; g.add(top, brim); return g },
    moustache: (c = '#231d1c') => { const g = new T.Group(); for (const sx of [-1, 1]) { const m = blk(0.26, 0.1, 0.06, c); m.position.set(sx * 0.14, -0.16, 0.64); m.rotation.z = -sx * 0.25; g.add(m) } return g },
    beard: (c = '#231d1c') => { const g = new T.Group(), b = new T.Mesh(new T.CylinderGeometry(0.65, 0.56, 0.3, 28, 1, false, -1.75, 3.5), gm(c, 0.9)); b.position.y = -0.56; b.castShadow = true; g.add(b); for (const sx of [-1, 1]) { const sd = blk(0.07, 0.5, 0.3, c); sd.position.set(sx * 0.62, -0.22, 0.12); g.add(sd) } return g }, // a chin beard with sideburns; the mouth stays clear
    // ---- neck, body, shoulder, wrist (built around the body: the torso is x -1..1, y 0..2, z -0.5..0.5)
    necklace: (c = '#cfd4dc', gem = '#6fc7e8') => { const g = new T.Group(); for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 1.5, b = new T.Mesh(new T.SphereGeometry(0.07, 8, 6), gm(c, 0.25)); b.position.set(Math.sin(a) * 0.55, 1.9 - Math.cos(a) * 0.42 + 0.14, 0.53); g.add(b) } const p = new T.Mesh(new T.OctahedronGeometry(0.13), gm(gem, 0.2)); p.position.set(0, 1.5, 0.56); g.add(p); return g },
    scarf: (c = '#d8322c') => { const g = new T.Group(), w = cyl(0.72, 0.78, 0.32, c); w.position.y = 2.02; const t = blk(0.34, 0.9, 0.12, c); t.position.set(0.34, 1.5, 0.56); g.add(w, t); return g },
    bowtie: (c = '#d8322c') => { const g = new T.Group(); for (const sx of [-1, 1]) { const w = new T.Mesh(new T.ConeGeometry(0.16, 0.3, 4), gm(c)); w.rotation.z = sx * Math.PI / 2; w.position.set(sx * 0.16, 1.82, 0.56); g.add(w) } return g },
    bag: (c = '#8a5a2c', strap = '#5d381a') => { const g = new T.Group(), b = blk(0.7, 0.56, 0.3, c); b.position.set(0.86, 0.5, 0.56); const fl = blk(0.72, 0.22, 0.32, strap); fl.position.set(0.86, 0.7, 0.56); const st = blk(0.09, 2.5, 0.05, strap); st.position.set(0, 1.3, 0.53); st.rotation.z = 0.72; const sb = blk(0.09, 2.5, 0.05, strap); sb.position.set(0, 1.3, -0.53); sb.rotation.z = 0.72; g.add(b, fl, st, sb); return g },
    backpack: (c = '#2f7de8', trim = '#22242c') => { const g = new T.Group(), b = blk(1.3, 1.5, 0.5, c); b.position.set(0, 1.05, -0.76); const pk = blk(0.9, 0.6, 0.16, trim); pk.position.set(0, 0.72, -1.04); g.add(b, pk); for (const sx of [-1, 1]) { const st = blk(0.16, 1.5, 0.06, trim); st.position.set(sx * 0.56, 1.15, 0.53); g.add(st) } return g },
    cape: (c = '#c40808') => { const g = new T.Group(), k = blk(1.9, 2.9, 0.08, c); k.position.set(0, 0.55, -0.62); k.rotation.x = 0.1; const col = blk(2.04, 0.2, 1.1, c); col.position.y = 1.96; g.add(k, col); return g },
    wings: (c = '#f4f4f4') => { const g = new T.Group(); for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const len = 2.3 - i * 0.26, ang = 1.05 - i * 0.3, f = new T.Mesh(new RoundedBoxGeometry(len, 0.42, 0.07, 2, 0.03), gm(i % 2 ? c : shade(c, 0.9))); f.castShadow = true; f.position.set(sx * (0.35 + Math.cos(ang) * len * 0.5), 1.5 + Math.sin(ang) * len * 0.5, -0.62 - i * 0.015); f.rotation.z = sx * ang; g.add(f) } return g },
    nametag: (c = '#ffffff', band = '#d8322c') => { const g = new T.Group(), t = blk(0.5, 0.3, 0.03, c), b = blk(0.5, 0.08, 0.035, band); t.position.set(-0.52, 1.55, 0.52); b.position.set(-0.52, 1.66, 0.522); g.add(t, b); return g },
    badge: (c = '#f2c230') => { const g = new T.Group(), b = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.05, 6), gm(c, 0.25)); b.rotation.x = Math.PI / 2; b.position.set(0.52, 1.5, 0.53); g.add(b); return g },
    pet: (c = '#e8792c', belly = '#f4f4f4') => { const g = new T.Group(), b = blk(0.46, 0.4, 0.6, c); b.position.set(1.22, 2.28, 0); const h = blk(0.42, 0.38, 0.4, c); h.position.set(1.22, 2.62, 0.3); const mz = blk(0.2, 0.16, 0.2, belly); mz.position.set(1.22, 2.54, 0.56); const tl = blk(0.18, 0.18, 0.56, c); tl.position.set(1.22, 2.4, -0.5); tl.rotation.x = -0.6; g.add(b, h, mz, tl); for (const sx of [-1, 1]) { const e = new T.Mesh(new T.ConeGeometry(0.09, 0.22, 4), gm(c)); e.position.set(1.22 + sx * 0.13, 2.9, 0.26); const eye = blk(0.06, 0.07, 0.03, '#16161c'); eye.position.set(1.22 + sx * 0.1, 2.68, 0.51); g.add(e, eye) } return g },
    bracelet: (c = '#d9b46a') => { const g = new T.Group(), b = new T.Mesh(new T.TorusGeometry(0.56, 0.07, 8, 4), gm(c, 0.3)); b.rotation.set(Math.PI / 2, 0, Math.PI / 4); b.position.y = -0.62; g.add(b); return g },
    // ---- things to hold (in the right hand)
    hammer: (c = '#8a5a2c', head = '#8d93a3') => { const g = new T.Group(), h = blk(0.14, 1.3, 0.14, c); h.position.y = 0.3; const hd = blk(0.7, 0.34, 0.34, head); hd.position.y = 1.0; g.add(h, hd); return g },
    sword: (c = '#cfd4dc', grip = '#8a5a2c') => { const g = new T.Group(), b = blk(0.16, 1.9, 0.05, c); b.position.y = 1.1; const gd = blk(0.6, 0.1, 0.14, '#f2c230'); gd.position.y = 0.14; const gp = blk(0.12, 0.4, 0.12, grip); gp.position.y = -0.1; g.add(b, gd, gp); return g },
    wand: (c = '#22242c', tip = '#ffe14a') => { const g = new T.Group(), b = blk(0.08, 1.2, 0.08, c); b.position.y = 0.4; const s2 = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshStandardMaterial({ color: tip, emissive: tip, emissiveIntensity: 1.5 })); s2.position.y = 1.1; g.add(b, s2); return g },
    phone: (c = '#22242c', screen = '#9ad4ff') => { const g = new T.Group(), b = blk(0.4, 0.74, 0.06, c); b.position.y = 0.22; const sc = new T.Mesh(new T.PlaneGeometry(0.32, 0.6), new T.MeshBasicMaterial({ color: screen })); sc.position.set(0, 0.22, 0.04); g.add(b, sc); return g },
    book: (c = '#2e9c6a') => { const g = new T.Group(), b = blk(0.62, 0.8, 0.16, c); b.position.y = 0.2; const pg = blk(0.56, 0.74, 0.12, '#f4f1e8'); pg.position.set(0.03, 0.2, 0); g.add(pg, b); b.scale.set(1, 1, 1.2); return g },
    balloon: (c = '#e8392c') => { const g = new T.Group(), s2 = new T.Mesh(new T.SphereGeometry(0.6, 20, 14), gm(c, 0.25)); s2.scale.y = 1.15; s2.position.y = 3.0; s2.castShadow = true; const st = blk(0.03, 2.4, 0.03, '#f4f4f4'); st.position.y = 1.2; g.add(s2, st); return g },
    cane: (c = '#7a4f2a') => { const g = new T.Group(), st = blk(0.1, 2.0, 0.1, c); st.position.y = -0.4; const hook = new T.Mesh(new T.TorusGeometry(0.18, 0.05, 8, 16, Math.PI), gm(c)); hook.position.set(0.18, 0.6, 0); g.add(st, hook); return g },
    lollipop: (c = '#ff5fb0') => { const g = new T.Group(), st = blk(0.06, 0.9, 0.06, '#f4f4f4'); st.position.y = 0.3; const s2 = cyl(0.3, 0.3, 0.1, c, 20); s2.rotation.x = Math.PI / 2; s2.position.y = 0.9; g.add(st, s2); return g },
    bow: (c = '#ff5fb0') => { const g = new T.Group(); for (const sx of [-1, 1]) { const w = new T.Mesh(new T.ConeGeometry(0.22, 0.4, 4), gm(c)); w.rotation.z = sx * Math.PI / 2; w.position.set(sx * 0.22, 0.72, 0.1); g.add(w) } return g },
  }
  const C = { joints: { sh, hip, neck, body }, seed: o.seed ?? [...(o.name ?? 'x')].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7) % 997, posed: {},
    /** Put something on, hold something, or add a pet: any name in WEARABLES. Colours are optional, e.g. wear('mask', '#e8792c', '#f4f4f4') for a fox head. */
    wear(kind, ...colors) { const mk = GEAR[kind]; if (!mk) throw new Error(`wear: unknown "${kind}". Use ${Object.keys(GEAR).join(', ')}.`); const g = mk(...colors)
      if (ON_BODY.includes(kind)) { g.scale.set(TW / 2, 1, TD); body.add(g) } else if (kind === 'bracelet') parts.armL.add(g); else if (IN_HAND.includes(kind)) { g.scale.setScalar(1.5); g.position.set(0, -0.9, 0.5); g.rotation.x = Math.PI / 2; parts.armR.add(g) } else { g.position.y = 0.56; neck.add(g) }
      return g },
    root, parts, name: o.name ?? 'someone', standing: true, airborne: false, allow: [], face: null,
    setFace(name) { const n = faceFor(C.identity ?? 'classic', name); if (n !== C.face) { C.face = n; C.emotion = name; show() } },   // v3.8: through the character's face identity (facepair.js): the same face design in every shot
    /** eyes shut for a moment (the acting layer blinks everyone on their own rhythm) */
    blink(on) { if (on !== blinkOn) { blinkOn = on; show() } },
    /**
     * Lip-sync. m = { open, wide, round } (0..1, from mouthAt() in lipsync.js) while this character is speaking, or null.
     * The mouth snaps to a few pixel shapes, so the face is redrawn only when it really changes.
     */
    speak(m) {
      const level = !m || m.open < 0.12 ? 0 : m.open < 0.4 ? 1 : m.open < 0.7 ? 2 : 3
      const key = level ? `${level}${m.wide > 0.5 ? 'wide' : m.round > 0.2 ? 'round' : 'mid'}` : ''
      if (key !== talkKey) { talkKey = key; show() }
    },
    pose(p = {}) {
      for (const k in p) if (p[k]) C.posed[k] = 1   // the acting layer (act.js) leaves the parts a scene set alone
      const set = (g, a) => { if (a) g.rotation.set(-D(a[0] ?? 0), 0, D(a[1] ?? 0)) }
      set(sh.L, p.armL); set(sh.R, p.armR && [p.armR[0], -(p.armR[1] ?? 0)]); set(hip.L, p.legL); set(hip.R, p.legR && [p.legR[0], -(p.legR[1] ?? 0)])
      // an arm lifted sideways slides out a little, so its top corner doesn't cut into the torso
      for (const [g, sx] of [[sh.L, 1], [sh.R, -1]]) g.position.x = sx * (SX + 0.56 * AW * Math.abs(Math.sin(g.rotation.z)))
      if (p.head) neck.rotation.set(D(p.head[0] ?? 0), D(p.head[1] ?? 0), D(p.head[2] ?? 0))
      if (p.torso) body.rotation.set(D(p.torso[0] ?? 0) + HUNCH, D(p.torso[1] ?? 0), D(p.torso[2] ?? 0))   // an old body stoops
    },
    /** Legs and arms in step. run 0..1 swings wider and leans forward. The body twists against the stride, and dips at
     * each full stride so the feet stay on the ground (Roblox's walk). */
    walk(phase, amp = 34, run = 0) { C.walking = true; const W = C.style?.walk ?? {}   // the character's own walk (style.js)
      if (W.armL || W.armR) { const a = (C.allow ??= []); for (const k of ['armL in torso', 'armR in torso', 'handL in torso', 'handR in torso', 'armL in legL', 'armR in legR', 'handL in legL', 'handR in legR']) { const x = `${C.name}: ${k}`; if (!a.includes(x)) a.push(x) } }   // a hand held on the hip while walking rests on the body
      // v3.8: callers pass 3.6 x the distance walked; the legs are matched to it so each foot stays planted while the body
      // passes over it (a 2-stud leg swinging +-amp moves the body 4 * 2 * sin(amp) studs a full stride). 3.6 made the legs
      // pedal 2.5x too fast for the ground: feet slid, a walk read as a treadmill.
      amp *= (W.stride ?? 1) / (W.cadence ?? 1); phase *= (2 * Math.PI / (8 * Math.sin(D(Math.max(10, amp))))) / 3.6;   /* a quicker cadence = shorter steps, so the feet stay planted for every walking style */ const a = Math.sin(phase) * amp, ar = Math.abs(D(a)), sw = ((W.armL || W.armR) ? (W.arms ?? 1) : Math.max(0.85, W.arms ?? 1)) * (1 + 0.15 * run)   /* Roblox: the arms swing from the shoulder as far as the legs, opposite them; a style keeps its own size of swing, never a stiff arm (a held pose, like hands in pockets, stays held) */, out = (W.armOut ?? 0) + 2 + 4 * run
      C.pose({ armL: W.armL ?? [-a * sw, out], armR: W.armR ?? [a * sw, out], legL: [a], legR: [-a], torso: [8 * run + (W.lean ?? 0), Math.sin(phase) * (5 + 3 * run) * (W.twist ?? 1), Math.sin(phase) * (W.sway ?? 0)], head: [-6 * run + (W.head ?? 0), -Math.sin(phase) * 3, -Math.sin(phase) * (W.sway ?? 0) * 0.5] })
      root.position.y -= Math.max(0, 2 - 2 * Math.cos(ar) - 0.45 * Math.sin(ar)) * root.scale.x   /* the body dips so the lower foot stays on the ground (a lighter dip left a runner floating at full stride) */
      if (W.bounce) root.position.y += Math.abs(Math.sin(phase)) * W.bounce * root.scale.x },
    idle(t) { const b = Math.sin(t * 1.7 + (o.seed ?? 0)) * 1.4; C.pose({ armL: [b], armR: [-b], head: [0, Math.sin(t * 0.9 + (o.seed ?? 0)) * 4, 0] }) },
  }
  C.body = o.body ?? 'normal'
  for (const w of o.wear ?? []) C.wear(...[].concat(w))   // wear: ['shades', ['cap', '#d8322c']]
  C.setFace(o.face ?? 'neutral')
  return C
}

// ---------- random people ----------
const SKINS = ['#f0c39a', '#e6b98f', '#d3ab88', '#c59a74', '#b98b68', '#8a6248', '#6b4a36', '#f4f4f4', '#f5cd30', '#f5cd30', '#b9bcc2', '#7fbf6a', '#6fc7e8']
const CLOTH = ['#c40808', '#0d69ac', '#2e9c6a', '#f2b233', '#7d5bd6', '#f07a1a', '#e2574c', '#19b6a6', '#ff5fb0', '#3d6fd6', '#5a5d63', '#1c1c22', '#f4f4f4', '#8a5a2c', '#2f5fa8', '#a8404c']
const LEGS = ['#1c2a4a', '#22242c', '#3a3340', '#4b974b', '#5a5f6a', '#6b4a34', '#a8404c', '#2b2f3c', '#3b3526']
const HAIRC = ['#231d1c', '#3a2620', '#5b4636', '#b5651d', '#e2491f', '#e9d18a', '#8d8f96', '#c9562a', '#1f1c20']
/**
 * A person nobody designed: someone(seed) builds a character whose skin, outfit, colours, hair, hat and shoes all come
 * from the seed, so a crowd never repeats and no two videos share a face in the street. Any number works as a seed;
 * the same seed always gives the same person. overrides: any Classic option to force (scale, name, top...).
 * Returns the character; c.look holds what was picked.
 */
export function someone(seed, overrides = {}) {
  const r = rng(seed * 31 + 7), pick = (a) => a[Math.floor(r() * a.length)]
  const kind = pick(['tee', 'tee', 'hoodie', 'hoodie', 'jacket', 'zip', 'zip', 'denim', 'plaid', 'suit', 'vest', 'uniform', 'letter', 'stripes', 'stripes'])
  const color = pick(CLOTH), inner = pick(['#f4f4f4', '#f4f4f4', '#1c1c22', pick(CLOTH)])
  const top = { kind, color, inner, print: 'none', stripes: r() < 0.5, text: 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'[Math.floor(r() * 33)], ink: pick(CLOTH), tie: pick(CLOTH) }
  const pants = { kind: pick(['jeans', 'jeans', 'plain', 'plain', 'plain', 'stripe', 'shorts', 'skirt']), color: pick(LEGS), shoes: pick(['#f2f2f2', '#22242c', '#d8322c', '#6b4a34', undefined]), sole: pick(['#22242c', '#f2f2f2', undefined]) }
  const hatOnly = r() < 0.3, hair = hatOnly ? { style: 'none' } : { style: pick(['swept', 'messy', 'long', 'bun', 'messy', 'swept']), color: pick(HAIRC), seed: Math.floor(r() * 99) }
  const look = { name: 'someone' + seed, skin: pick(SKINS), top, pants, hair, scale: 0.86 + r() * 0.26, seed, body: r() < 0.4 ? 'normal' : ['long', 'bun'].includes(hair.style) ? pick(['woman', 'r15woman', 'girl']) : pick(['man', 'r15', 'boy']), ...overrides }
  const c = Classic(look), worn = []
  if (hatOnly || r() < 0.18) { const h = pick(['cap', 'beanie', 'hardhat', 'fedora', 'cowboy', 'tophat', 'cap', 'beanie']); if (look.hair.style === 'none' || h === 'cap' || h === 'beanie') { c.wear(h, pick(CLOTH)); worn.push(h) } }
  if (r() < 0.22) { const g = pick(WEAR.face.concat('headphones', 'bow', 'clips', 'flower')); c.wear(g); worn.push(g) }
  if (r() < 0.1 && !worn.length) { const g = pick(['ears', 'bunny', 'headband']); c.wear(g); worn.push(g) }
  if (r() < 0.3) { const g = pick(['necklace', 'scarf', 'bag', 'backpack', 'badge', 'bowtie', 'bracelet']); c.wear(g, pick(CLOTH)); worn.push(g) }
  c.look = { ...look, worn }
  return c
}
