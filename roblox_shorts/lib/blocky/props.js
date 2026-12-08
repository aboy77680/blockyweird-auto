// Visual props: show the thing, never a card with words about it. A gold star is a shiny star slapped on a chest, a
// trophy is a trophy in someone's hands, a clock shows the time with its hands. Built from shapes (no downloads), sized
// for the blocky bodies, each with an `at` (where it goes on a person) and a pop-in when it appears.
//   PROPS                    the names you can use
//   prop(name)               a new group for that prop (cached per name + options key by direct)
import { T } from './core.js'

const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.45, ...o })
const gold = () => M('#ffcf33', { metalness: 0.15, roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.45 })
const mesh = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m }
const starShape = (R, r, n = 5) => { const s = new T.Shape(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r : R; i ? s.lineTo(Math.cos(a) * k, Math.sin(a) * k) : s.moveTo(Math.cos(a) * k, Math.sin(a) * k) } s.closePath(); return s }
const extrude = (shape, depth = 0.3) => new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 })
const text3 = (str, color = '#22242c', w = 2, h = 1) => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.font = '900 96px Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(str, 128, 68); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, transparent: true })) }

/** name -> [build(group, opts), where it goes on a person, size] */
export const PROPS = {
  'gold star': [(g) => { const m = mesh(g, extrude(starShape(1.1, 0.48), 0.25), gold()); m.position.z = -0.12 }, 'chest'],
  star: [(g) => mesh(g, extrude(starShape(1.1, 0.48), 0.25), gold()), 'hand'],
  trophy: [(g) => { const G = gold(); mesh(g, new T.CylinderGeometry(0.9, 0.5, 1.4, 20, 1, true), G, 0, 1.9, 0).material.side = T.DoubleSide; for (const s of [-1, 1]) { const h = mesh(g, new T.TorusGeometry(0.42, 0.1, 8, 16, Math.PI), G, s * 0.95, 1.95, 0); h.rotation.z = s * Math.PI / 2 } mesh(g, new T.CylinderGeometry(0.15, 0.15, 0.7, 10), G, 0, 0.9, 0); mesh(g, new T.BoxGeometry(1.2, 0.5, 1.2), M('#5d381a'), 0, 0.3, 0) }, 'hand'],
  medal: [(g) => { mesh(g, new T.CylinderGeometry(0.55, 0.55, 0.12, 24), gold(), 0, 0, 0).rotation.x = Math.PI / 2; mesh(g, new T.BoxGeometry(0.35, 1.2, 0.05), M('#c8392f'), 0, 0.9, -0.05) }, 'chest'],
  heart: [(g) => { const s = new T.Shape(); s.moveTo(0, -0.9); s.bezierCurveTo(-1.4, 0, -0.9, 1.1, 0, 0.45); s.bezierCurveTo(0.9, 1.1, 1.4, 0, 0, -0.9); mesh(g, extrude(s, 0.3), M('#ff3b6b', { emissive: '#5a0010', emissiveIntensity: 0.3 })) }, 'head'],
  money: [(g) => { for (let i = 0; i < 5; i++) mesh(g, new T.BoxGeometry(1.6, 0.14, 0.8), M(i % 2 ? '#3fae5f' : '#57c374'), (i % 2) * 0.08, 0.07 + i * 0.15, 0); mesh(g, new T.BoxGeometry(0.3, 0.75, 0.82), M('#f2c230'), 0, 0.38, 0) }, 'hand'],
  clock: [(g, o) => { mesh(g, new T.CylinderGeometry(1.1, 1.1, 0.3, 28), M('#d8433b'), 0, 0, 0).rotation.x = Math.PI / 2; const f = mesh(g, new T.CircleGeometry(0.92, 28), M('#fbf8ee'), 0, 0, 0.16); f.castShadow = false
      const [hh, mm] = String(o.time ?? '7:00').split(':').map(Number), hand = (len, w, ang, z) => { const h = mesh(g, new T.BoxGeometry(w, len, 0.04), M('#22242c'), 0, 0, z); h.geometry.translate(0, len / 2, 0); h.rotation.z = -ang }
      hand(0.5, 0.12, ((hh % 12) + mm / 60) / 12 * Math.PI * 2, 0.19); hand(0.78, 0.07, (mm / 60) * Math.PI * 2, 0.2); for (const s of [-1, 1]) mesh(g, new T.SphereGeometry(0.28, 12, 8), M('#d8433b'), s * 0.75, 1.0, 0) }, 'hand'],
  phone: [(g, o) => { mesh(g, new T.BoxGeometry(0.9, 1.7, 0.14), M('#22242c'), 0, 0, 0); const sc = mesh(g, new T.PlaneGeometry(0.78, 1.5), M(o.screen ?? '#3a7ad6', { emissive: o.screen ?? '#3a7ad6', emissiveIntensity: 0.5 }), 0, 0, 0.08); sc.castShadow = false }, 'hand'],
  'trash bag': [(g) => {   // v3.8: reads as a trash bag at a glance: a lumpy, bottom-heavy glossy black bin bag, cinched neck, the knotted
    // plastic ears flopping out and the yellow drawstring tie (a black sphere with a cone read as a bomb)
    const bag = M('#1d2026', { roughness: 0.22, metalness: 0.05 }), prof = [[0, 0], [0.78, 0.05], [1.05, 0.35], [1.12, 0.8], [1.02, 1.3], [0.78, 1.72], [0.42, 2.02], [0.16, 2.16], [0.13, 2.24]].map(([x, y]) => new T.Vector2(x, y))
    const geo = new T.LatheGeometry(prof, 22), pa = geo.attributes.position
    for (let k = 0; k < pa.count; k++) { const x = pa.getX(k), y = pa.getY(k), z = pa.getZ(k), a = Math.atan2(z, x), bump = 1 + 0.07 * Math.sin(a * 3 + y * 2.3) + 0.05 * Math.sin(a * 5 - y * 3.1) + (y < 1.3 ? 0.04 * Math.sin(a * 2 + 1) : 0); pa.setXYZ(k, x * bump, y, z * bump) }
    geo.computeVertexNormals(); mesh(g, geo, bag, 0, 0, 0)
    for (const [sx, rz] of [[-1, 0.9], [1, -0.9], [0.2, 0.15]]) { const ear = mesh(g, new T.ConeGeometry(0.2, 0.62, 6), bag, sx * 0.17, 2.5, sx === 0.2 ? 0.08 : 0); ear.rotation.z = rz; ear.scale.z = 0.35 }   // the knotted ears of plastic
    const tie = M('#f2c230', { roughness: 0.5 }); mesh(g, new T.TorusGeometry(0.17, 0.045, 6, 14), tie, 0, 2.2, 0).rotation.x = Math.PI / 2
    for (const sx of [-1, 1]) { const loop = mesh(g, new T.TorusGeometry(0.13, 0.035, 6, 12), tie, sx * 0.22, 2.36, 0.05); loop.rotation.y = sx * 0.6 }   // the drawstring's two loops
    mesh(g, new T.BoxGeometry(0.04, 0.9, 0.02), M('#3a3f48', { roughness: 0.3 }), 0.55, 1.1, 0.83).rotation.z = 0.25   // a crease catching the light
  }, 'hand'],
  slipper: [(g, o) => { mesh(g, new T.BoxGeometry(1.1, 0.35, 2.4), M(o.color ?? '#ff8fc8', { roughness: 0.8 }), 0, 0, 0); mesh(g, new T.BoxGeometry(1.15, 0.5, 0.9), M(o.color ?? '#ff8fc8', { roughness: 0.8 }), 0, 0.35, 0.6) }, 'hand'],
  cake: [(g) => { mesh(g, new T.CylinderGeometry(1.2, 1.2, 0.9, 24), M('#ff8fc8'), 0, 0.45, 0); mesh(g, new T.CylinderGeometry(0.8, 0.8, 0.6, 24), M('#ffffff'), 0, 1.2, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; mesh(g, new T.CylinderGeometry(0.06, 0.06, 0.5, 6), M('#2f7de8'), Math.cos(a) * 0.4, 1.75, Math.sin(a) * 0.4); mesh(g, new T.SphereGeometry(0.09, 8, 6), M('#ffd060', { emissive: '#ff9a00', emissiveIntensity: 1 }), Math.cos(a) * 0.4, 2.05, Math.sin(a) * 0.4) } }, 'table'],
  pizza: [(g) => { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(-0.8, 1.8); s.quadraticCurveTo(0, 2.1, 0.8, 1.8); s.closePath(); const m = mesh(g, extrude(s, 0.12), M('#f2b233')); m.rotation.x = -Math.PI / 2; for (const [x, z] of [[-0.25, -0.9], [0.25, -1.3], [0, -0.5]]) mesh(g, new T.CylinderGeometry(0.17, 0.17, 0.05, 12), M('#c8392f'), x, 0.22, z) }, 'hand'],
  crown: [(g) => { const G = gold(); mesh(g, new T.CylinderGeometry(0.9, 0.9, 0.5, 16, 1, true), G, 0, 0.25, 0).material.side = T.DoubleSide; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; mesh(g, new T.ConeGeometry(0.22, 0.6, 4), G, Math.cos(a) * 0.85, 0.75, Math.sin(a) * 0.85); mesh(g, new T.SphereGeometry(0.1, 8, 6), M('#c8392f'), Math.cos(a) * 0.9, 0.3, Math.sin(a) * 0.9) } }, 'head'],
  gift: [(g, o) => { mesh(g, new T.BoxGeometry(1.4, 1.2, 1.4), M(o.color ?? '#2f7de8'), 0, 0.6, 0); mesh(g, new T.BoxGeometry(1.45, 1.25, 0.3), M('#f2c230'), 0, 0.6, 0); mesh(g, new T.BoxGeometry(0.3, 1.25, 1.45), M('#f2c230'), 0, 0.6, 0); for (const s of [-1, 1]) mesh(g, new T.TorusGeometry(0.3, 0.09, 8, 14), M('#f2c230'), s * 0.3, 1.4, 0) }, 'hand'],
  bulb: [(g) => { mesh(g, new T.SphereGeometry(0.75, 18, 14), M('#fff2a0', { emissive: '#ffd84a', emissiveIntensity: 1.6 }), 0, 0.9, 0); mesh(g, new T.CylinderGeometry(0.35, 0.35, 0.5, 12), M('#9aa3ad'), 0, 0.1, 0) }, 'head'],
  bomb: [(g) => { mesh(g, new T.SphereGeometry(0.9, 18, 14), M('#22242c', { roughness: 0.3 }), 0, 0.9, 0); mesh(g, new T.CylinderGeometry(0.06, 0.06, 0.6, 6), M('#a07c56'), 0.3, 1.95, 0); mesh(g, new T.SphereGeometry(0.15, 8, 6), M('#ffb000', { emissive: '#ff6a00', emissiveIntensity: 2 }), 0.42, 2.3, 0) }, 'hand'],
  book: [(g, o) => { mesh(g, new T.BoxGeometry(1.3, 1.7, 0.35), M(o.color ?? '#2e9c6a'), 0, 0, 0); mesh(g, new T.BoxGeometry(1.2, 1.6, 0.3), M('#fbf8ee'), 0.06, 0, 0) }, 'hand'],
  ball: [(g, o) => mesh(g, new T.SphereGeometry(0.8, 18, 14), M(o.color ?? '#f07a1a'), 0, 0.8, 0), 'hand'],
  zzz: [(g) => { for (let i = 0; i < 3; i++) { const t = text3('Z', '#2f7de8', 1 + i * 0.3, 1 + i * 0.3); t.position.set(i * 0.6, i * 0.9, 0); g.add(t) } }, 'head'],
  question: [(g) => g.add(text3('?', '#f2c230', 2.2, 2.2)), 'head'],
  exclaim: [(g) => g.add(text3('!', '#d8433b', 2.2, 2.2)), 'head'],
}
export const PROP_NAMES = Object.keys(PROPS)
export function prop(name, o = {}) { const P = PROPS[name] ?? PROPS[String(name).toLowerCase()]; if (!P) throw new Error(`prop: unknown "${name}". Use ${PROP_NAMES.join(', ')}.`); const g = new T.Group(); P[0](g, o); g.userData.prop = name; g.userData.at = o.at ?? P[1]; g.userData.carried = true; return g }
