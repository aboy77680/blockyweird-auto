// Real Roblox hair (v3.8): accessory meshes shipped in hair/ (converted by tools/rbxmesh-to-glb.py, used with the
// creators' permission), worn the way Roblox wears them: the head's attachment point + the accessory's own attachment.
//   story.json cast: "look": { "hair": { "model": "12401269941" } }      (ids: hair/index.json; names: HAIR_NAMES)
// Our head is Roblox's classic head (1.2 studs), so the meshes keep their own size in studs.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { T } from './core.js'

let INDEX = null; const CACHE = {}
/** The head's own attachment points (Roblox R6 head, centre-relative, studs). LegacyHat: an old Hat's AttachmentPoint, which
 * meets the top of the head. */
const HEAD_ATT = { LegacyHat: [0, 0.5, 0], HairAttachment: [0, 0.6, 0], HatAttachment: [0, 0.6, 0], FaceCenterAttachment: [0, 0, 0], FaceFrontAttachment: [0, 0, -0.6] }

/** Load the hair index and the given hair models (call in create(), before attachHair). */
export async function loadHairs(ids = []) {
  INDEX ??= await fetch('/hair/index.json').then((r) => r.json()).catch(() => ({}))
  const L = new GLTFLoader()
  await Promise.all(ids.filter((id) => INDEX[id] && !CACHE[id]).map(async (id) => {
    const g = (await L.loadAsync('/hair/' + INDEX[id].file)).scene
    g.traverse((o) => { if (!o.isMesh) return; const m = o.material; o.material = new T.MeshStandardMaterial({ map: m.map ?? null, color: m.map ? '#ffffff' : '#5b3a26', roughness: 0.55, metalness: 0, alphaTest: 0.08, side: T.DoubleSide }); if (o.material.map) o.material.map.colorSpace = T.SRGBColorSpace; o.castShadow = true; o.userData.tex = 'none' })
    // the inner layer: hair is strand cards with soft edges (Roblox blends them, the layers fill each other in); cut hard,
    // the gaps showed bald scalp. A solid copy just inside, in the texture's own average colour, fills them.
    const fill = []; g.traverse((o) => { if (!o.isMesh) return; const map = o.material.map, img = map?.image; let col = '#4a3020'
      if (img) { const cv = document.createElement('canvas'), w = (cv.width = 64), h = (cv.height = 64), x = cv.getContext('2d'); x.drawImage(img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; let r = 0, gg = 0, b = 0, n = 0
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 160) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++ } if (n) col = `rgb(${Math.round(r / n * 0.85)},${Math.round(gg / n * 0.85)},${Math.round(b / n * 0.85)})` }
      const inner = new T.Mesh(o.geometry, new T.MeshStandardMaterial({ color: col, roughness: 0.8, metalness: 0, side: T.FrontSide })); inner.userData.tex = 'none'; inner.userData.hairFill = true; inner.castShadow = false; fill.push([o, inner]) })
    for (const [o, inner] of fill) { o.geometry.computeBoundingBox(); const c = o.geometry.boundingBox.getCenter(new T.Vector3()); inner.position.copy(o.position).add(c.clone().multiplyScalar(0.035)); inner.scale.copy(o.scale).multiplyScalar(0.965); inner.rotation.copy(o.rotation); o.parent.add(inner) }
    CACHE[id] = g
  }))
  return INDEX
}
export const hairInfo = (id) => INDEX?.[id] ?? null

/** Put hair model id on character c (Classic). Returns the hair group, or null when it is not loaded. */
export function attachHair(c, id) {
  const info = INDEX?.[id], src = CACHE[id], head = c.parts?.head; if (!info || !src || !head) return null
  const g = src.clone(true), pivot = new T.Group()
  // scale: a MeshPart is sized by its Size over the mesh's own box; a SpecialMesh by its Scale
  const [mn, mx] = info.bbox, box = mx.map((v, k) => v - mn[k] || 1)
  const sc = info.meshClass === 'MeshPart' && info.size ? info.size.map((v, k) => v / box[k]) : info.scale ?? [1, 1, 1]
  g.scale.set(sc[0], sc[1], sc[2])
  // where: head attachment - the accessory's attachment (+ the mesh offset). No attachment: sit on the top of the head.
  const ha = HEAD_ATT[info.attachName], off = info.offset ?? [0, 0, 0]
  let p
  if (ha) p = [ha[0] - info.attach[0] + off[0], ha[1] - info.attach[1] + off[1], ha[2] - info.attach[2] + off[2]]
  else p = [-(mn[0] + mx[0]) / 2 * sc[0], 0.35 - (mn[1] + mx[1]) / 2 * sc[1], -(mn[2] + mx[2]) / 2 * sc[2]]   // no attachment: centred over the head, a little above its middle
  if (info.nudge) p = p.map((v, k) => v + info.nudge[k])   // a hand fix for one hair whose old attachment the reader can't place ("nudge": [x, y, z] in hair/index.json)
  if (info.meshClass === 'MeshPart') { const cen = mn.map((v, k) => -((v + mx[k]) / 2) * sc[k]); p = p.map((v, k) => v + cen[k]) }   // Roblox centres a MeshPart's geometry on its own box
  if (info.flip) { g.rotation.x = Math.PI; p[1] += ((mn[1] + mx[1]) / 2) * sc[1] * 2 }   // an old hat whose AttachmentPoint turns it upside down ("flip": true in hair/index.json)
  p[1] += 0.12   // the face pack draws its eyes higher on the head than Roblox's own face: every fringe sits a little higher so it ends above the eyes (the expressions must read)
  g.position.set(p[0], p[1], p[2])
  pivot.add(g); pivot.rotation.y = Math.PI + ((info.turn ?? 0) * Math.PI) / 180   // Roblox faces -Z, our characters face +Z (a hair modelled the other way round: "turn": 180 in hair/index.json)
  pivot.position.copy(head.position); pivot.userData.rbxHair = id
  head.parent.add(pivot)   // on the neck (the head mesh itself is turned): moves and nods with the head
  c.parts.rbxHair = pivot
  return pivot
}
