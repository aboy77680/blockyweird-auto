// Fewer draw calls: the background of a scene (the road network round the town, the horizon's fir rows, hills and
// mountains) is thousands of separate little meshes, and every one costs a draw call every frame (a town measured
// 30,000 meshes, ~19,000 calls, ~170 ms a frame). Just before the first frame is drawn, batchScene() merges those
// into one mesh per material: the same picture, a few hundred calls. Only background is merged (userData.townNet or
// userData.backdrop subtrees): never people, vehicles, doors, the story's buildings or anything the camera rules hide
// one by one. FK_BATCH = false turns it off.
import { T } from './core.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const KEEP = ['castRoot', 'person', 'vehicle', 'door', 'building', 'carried', 'prop', 'parked', 'noBatch', 'sky', 'fence']
const keyOf = (m) => [m.polygonOffset ? m.polygonOffsetUnits : 0, m.type, m.color?.getHexString(), m.map?.source?.uuid ?? '', m.normalMap?.source?.uuid ?? '', m.roughness, m.metalness, m.emissive?.getHexString() ?? '', m.emissiveIntensity ?? '', m.side, m.alphaTest, m.transparent, m.opacity, m.flatShading, m.fog].join('|')

/** Merge the static meshes under these roots (all children of `parent`) into one mesh per material, added to `parent`. */
function mergeInto(parent, roots) {
  parent.updateMatrixWorld(true)
  const inv = new T.Matrix4().copy(parent.matrixWorld).invert(), buckets = new Map(), victims = []
  for (const r of roots) r.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.visible || o.morphTargetInfluences || o.onBeforeRender !== T.Mesh.prototype.onBeforeRender) return
    for (let q = o; q && q !== parent; q = q.parent) { if (!q.visible) return; if (KEEP.some((k) => q.userData[k])) return }
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    if (mats.some((m) => !m || m.vertexColors || (m.transparent && m.depthWrite === false) || m.isShaderMaterial || m.isPointsMaterial)) return
    const nb = (globalThis.__fkNear ?? []); if (nb.length) { const bb = new T.Box3().setFromObject(o); if (nb.some((r) => r.intersectsBox(bb))) return }   // near the action: stays its own piece (the camera's rules lift it out one by one)
    let g = o.geometry; if (!g?.attributes?.position) return
    g = g.index ? g.toNonIndexed() : g.clone()
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
    g.morphAttributes = {}
    if (!g.attributes.normal) g.computeVertexNormals()
    if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld))
    const parts = Array.isArray(o.material) && g.groups.length ? g.groups.map((gr) => [gr.start, gr.count, mats[gr.materialIndex]]) : [[0, g.attributes.position.count, mats[0]]]
    for (const [start, count, m] of parts) { if (!m || !count) continue
      let sub = g; if (parts.length > 1 || start !== 0 || count !== g.attributes.position.count) { sub = new T.BufferGeometry(); for (const name of ['position', 'normal', 'uv']) { const a = g.attributes[name]; sub.setAttribute(name, new T.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize)) } }
      else sub = g.clone()
      sub.clearGroups()
      if (m.map) { const uv = sub.attributes.uv, rp = m.map.repeat, of = m.map.offset; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rp.x + of.x, uv.getY(i) * rp.y + of.y) }   // the texture's repeat baked into the coordinates, so one shared material fits every piece
      const k = keyOf(m); let b = buckets.get(k); if (!b) buckets.set(k, (b = { m, geos: [], cast: false, recv: false, depth: o.customDepthMaterial }))
      b.geos.push(sub); b.cast ||= o.castShadow; b.recv ||= o.receiveShadow }
    victims.push(o)
  })
  if (victims.length < 40) return 0   // not worth it
  for (const b of buckets.values()) {
    const geo = mergeGeometries(b.geos, false); if (!geo) continue
    const m = b.m.clone(); for (const slot of ['map', 'normalMap', 'roughnessMap', 'bumpMap']) if (m[slot]) { const t = m[slot].clone(); t.repeat.set(1, 1); t.offset.set(0, 0); t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; m[slot] = t }
    const mesh = new T.Mesh(geo, m); mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.userData.batched = true; mesh.userData.tex = 'none'; mesh.userData.backdrop = true
    if (b.depth) mesh.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: m.map, alphaTest: m.alphaTest || 0.45 })
    parent.add(mesh) }
  for (const o of victims) o.parent?.remove(o)
  return victims.length
}

/** Merge every background subtree of the scene (grouped by parent). Runs once per scene; returns how many meshes went. */
export function batchScene(scene) {
  if (scene.userData.batched || globalThis.FK_BATCH === false) return 0
  scene.userData.batched = true
  // nothing of the background ever stands inside a room of a story building (a background house overlapping a big school
  // showed its walls inside the classroom once merged, when it could no longer be lifted out piece by piece): removed first
  { scene.updateMatrixWorld(true); const rooms = []; scene.traverse((o) => { const B = o.userData.building; if (B?.rooms) for (const rm of B.rooms) { const bx = new T.Box3(); for (const [x, z] of [[rm.x0, rm.x1], [rm.x1, rm.x0]].flatMap(([a]) => [[a, rm.z0], [a, rm.z1]])) for (const y of [rm.y + 0.3, rm.y + 11]) bx.expandByPoint(B.root.localToWorld(new T.Vector3(x, y, z))); rooms.push(bx) } })
    if (rooms.length) { const gone = []; scene.traverse((o) => { if (!o.isMesh) return; let bg = false; for (let q = o; q; q = q.parent) { if (q.userData.building) return; if (q.userData.townNet || q.userData.backdrop) bg = true } if (!bg) return; const b = new T.Box3().setFromObject(o), sz = b.getSize(new T.Vector3()); if (sz.x > 120 || sz.z > 120) return; if (rooms.some((r) => r.intersectsBox(b))) gone.push(o) }); for (const o of gone) o.parent?.remove(o) } scene.userData.batchNear = rooms.map((r) => r.clone().expandByScalar(40)) }
  const byParent = new Map()
  scene.traverse((o) => { const u = o.userData; if (!(u.townNet || u.backdrop) || !o.parent) return
    for (let q = o.parent; q; q = q.parent) if (q.userData.townNet || q.userData.backdrop) return   // only the top of each background subtree
    if (!byParent.has(o.parent)) byParent.set(o.parent, []); byParent.get(o.parent).push(o) })
  globalThis.__fkNear = scene.userData.batchNear ?? []
  let n = 0; for (const [parent, roots] of byParent) n += mergeInto(parent, roots)
  return n
}
