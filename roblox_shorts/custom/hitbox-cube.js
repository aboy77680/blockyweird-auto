// Translucent glowing blue/cyan wireframe + glass hitbox cube around/beside a character (Ashyyy "Hitbox" style).
// Story use: "has": [{ "thing": "hitbox cube", "hold": false }] (or size: 2.2 for giant hitbox)
export default {
  kind: 'thing',
  build({ T, size = 1.6, color = '#22c8ff' }) {
    const g = new T.Group()
    const w = 3.2 * size, h = 4.6 * size, d = 3.2 * size
    const boxGeo = new T.BoxGeometry(w, h, d)
    const glass = new T.MeshStandardMaterial({
      color,
      transparent: true,
      opacity: 0.24,
      roughness: 0.2,
      emissive: color,
      emissiveIntensity: 0.45,
      depthWrite: false,
    })
    const mesh = new T.Mesh(boxGeo, glass)
    mesh.position.y = h * 0.5
    g.add(mesh)

    const edges = new T.EdgesGeometry(boxGeo)
    const wire = new T.LineSegments(edges, new T.LineBasicMaterial({ color: '#8ef0ff' }))
    wire.position.y = h * 0.5
    g.add(wire)
    return g
  },
  update(g, { te = 0 }) {
    const pulse = 1 + 0.025 * Math.sin(te * 5)
    g.scale.set(pulse, 1, pulse)
  },
}
