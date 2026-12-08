// 3D cartoon dry brushwood tumbleweed that rolls and hops across the floor for awkward silence beats.
// Story use: "has": ["tumbleweed"]
export default {
  kind: 'thing',
  build({ T, size = 1 }) {
    const g = new T.Group()
    const twig = new T.MeshStandardMaterial({ color: '#b98b4e', roughness: 0.9 })
    const dark = new T.MeshStandardMaterial({ color: '#8a6234', roughness: 0.95 })
    const R = 1.05 * size
    for (let i = 0; i < 11; i++) {
      const m = new T.Mesh(new T.TorusGeometry(R * (0.68 + (i % 3) * 0.12), 0.055 * size, 6, 14), i % 2 ? twig : dark)
      m.rotation.set(i * 0.71, i * 1.13, i * 0.43)
      m.castShadow = true
      g.add(m)
    }
    g.userData.radius = R
    return g
  },
  update(g, { te = 0, shotTe }) {
    const t = shotTe ?? te
    const R = g.userData.radius ?? 1.05
    const x = -5 + Math.min(t, 2.5) * 4.2
    const hop = Math.abs(Math.sin(t * 5.2)) * 0.45
    g.position.set(x, R + hop, 0)
    g.rotation.z = -t * 3.8
    g.rotation.y = Math.sin(t * 2.1) * 0.25
  },
}
