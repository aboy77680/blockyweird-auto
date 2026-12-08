// Rubber ducks raining down around the spot: a 3D thing that animates itself. Story use: "has": ["raining ducks"].
const N = 26
export default {
  kind: 'thing',
  build({ T }) {
    const g = new T.Group(), yel = new T.MeshStandardMaterial({ color: '#f7cd2a', roughness: 0.4 }), org = new T.MeshStandardMaterial({ color: '#f08a24', roughness: 0.5 }), ink = new T.MeshStandardMaterial({ color: '#16161c' })
    for (let i = 0; i < N; i++) {
      const d = new T.Group(), body = new T.Mesh(new T.SphereGeometry(0.7, 16, 12), yel); body.scale.set(1, 0.75, 1.25); d.add(body)
      const head = new T.Mesh(new T.SphereGeometry(0.45, 14, 10), yel); head.position.set(0, 0.7, 0.45); d.add(head)
      const beak = new T.Mesh(new T.ConeGeometry(0.18, 0.4, 10), org); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.65, 0.95); d.add(beak)
      for (const sx of [-1, 1]) { const e = new T.Mesh(new T.SphereGeometry(0.07, 8, 6), ink); e.position.set(sx * 0.18, 0.82, 0.8); d.add(e) }
      const a = (i * 2.399) % (Math.PI * 2), r = 3 + ((i * 37) % 11)   // spread around, a seeded spiral
      d.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r - 4, delay: (i * 0.137) % 1.6, spin: 2 + (i % 5) }
      g.add(d)
    }
    return g
  },
  update(g, { te }) {
    for (const d of g.children) { const u = d.userData, k = Math.max(0, te - u.delay), y = Math.max(0.5, 22 - 4.9 * k * k)
      d.position.set(u.x, y, u.z); d.rotation.set(y > 0.5 ? k * u.spin : 0, k * 1.3, y > 0.5 ? k * u.spin * 0.6 : 0)   // falls, tumbling, then sits on the ground
      d.visible = te > u.delay }
  },
}
