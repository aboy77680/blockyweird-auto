// 3D handheld stage microphone for roasts, talent shows, and dramatic announcements.
// Story use: "has": ["microphone"] (auto-held in hand via HOLD regex in plan-scene.mjs)
export default {
  kind: 'thing',
  build({ T, size = 1 }) {
    const g = new T.Group()
    const bodyMat = new T.MeshStandardMaterial({ color: '#1b1e26', roughness: 0.35, metalness: 0.3 })
    const chrome = new T.MeshStandardMaterial({ color: '#d9dde6', roughness: 0.25, metalness: 0.75 })
    const ring = new T.MeshStandardMaterial({ color: '#ff3838', roughness: 0.4 })
    const handle = new T.Mesh(new T.CylinderGeometry(0.18 * size, 0.13 * size, 1.35 * size, 16), bodyMat)
    handle.position.y = 0.25 * size
    handle.castShadow = true
    g.add(handle)
    const collar = new T.Mesh(new T.TorusGeometry(0.2 * size, 0.04 * size, 8, 16), ring)
    collar.rotation.x = Math.PI / 2
    collar.position.y = 0.88 * size
    g.add(collar)
    const head = new T.Mesh(new T.SphereGeometry(0.32 * size, 16, 12), chrome)
    head.position.y = 1.12 * size
    head.castShadow = true
    g.add(head)
    return g
  },
}
