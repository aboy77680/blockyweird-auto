// A glowing portal hanging in the air (time travel, magic, a summoning): a spinning ring with a swirling middle.
// Story use: "has": [{ "thing": "portal", "at": "front", "hold": false }] (it floats about 3 studs above where it is put:
// over a doormat, a bed, a desk). Optional: "color": "#8a5cff", "size": 1 (the ring is 3.2 studs across at size 1).
export default {
  kind: 'thing',
  build({ T, color = '#8a5cff', size = 1 }) {
    const g = new T.Group(), c = new T.Color(color)
    const ring = new T.Mesh(new T.TorusGeometry(1.6, 0.2, 14, 48), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.3 }))
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d')
    const gr = x.createRadialGradient(128, 128, 8, 128, 128, 128); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#' + c.clone().lerp(new T.Color('#ffffff'), 0.5).getHexString()); gr.addColorStop(1, 'rgba(40,10,80,0.2)')
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256); x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 7
    for (let k = 0; k < 4; k++) { x.beginPath(); for (let a = 0; a < 6; a += 0.08) { const r = 8 + a * 19; x.lineTo(128 + Math.cos(a + k * Math.PI / 2) * r, 128 + Math.sin(a + k * Math.PI / 2) * r) } x.stroke() }
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace
    const disc = new T.Mesh(new T.CircleGeometry(1.45, 48), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false }))
    const glow = new T.PointLight(c, 6, 14, 1.6)
    const spin = new T.Group(); spin.add(disc); g.add(ring, spin, glow); g.position.y = 3.2; g.scale.setScalar(size)
    g.userData.parts = { ring, spin, glow }
    const root = new T.Group(); root.add(g); root.userData.g = g; return root
  },
  update(root, { te }) {
    const g = root.userData.g, { spin, ring, glow } = g.userData.parts, open = Math.min(1, 0.35 + te / 0.35)   // visible from its first frame, opens fully in 0.35 s
    g.scale.setScalar(open * (1 + 0.04 * Math.sin(te * 7)))
    spin.rotation.z = -te * 3.2; ring.rotation.z = te * 0.8; glow.intensity = 5 + 2 * Math.sin(te * 9)
  },
}
