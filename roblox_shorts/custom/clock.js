// A 3D wall clock whose hands sweep from one time to another: the "later that day" cut between meals, the night passing,
// a countdown. Story use (a shot about the clock):
//   { "on": "lunch", "who": [], "subject": "clock", "camera": "front", "frame": "close",
//     "has": [{ "thing": "clock", "at": "wall", "from": "8:00", "to": "12:30" }] }
// Options: "from" / "to" ("H:MM", 12-hour face; "to" earlier than "from" goes round past 12), "spin": seconds the sweep
// takes (default 0.9; the hands then hold at "to"), "color": the rim, "size": 1 = 3.2 studs across.
// The hands move only with the shot's own time, so any frame can be drawn alone.
const mins = (s) => { const [h, m] = String(s ?? '12:00').split(':').map(Number); return ((h % 12) * 60 + (m || 0)) }
export default {
  kind: 'thing',
  build({ T, color = '#2b2f38', size = 1 }) {
    const g = new T.Group(), R = 1.6 * size, parts = {}
    const body = new T.Mesh(new T.CylinderGeometry(R, R, 0.4 * size, 64), new T.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.6 }))
    body.rotation.x = Math.PI / 2; g.add(body)
    const rim = new T.Mesh(new T.TorusGeometry(R, 0.16 * size, 16, 64), new T.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2 })); rim.position.z = 0.12 * size; g.add(rim)
    // the dial: numbers and minute ticks drawn on a canvas, on the front face (+z)
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const x = cv.getContext('2d')
    x.fillStyle = '#fbf8ee'; x.beginPath(); x.arc(256, 256, 256, 0, Math.PI * 2); x.fill()
    x.strokeStyle = '#2b2f38'; for (let k = 0; k < 60; k++) { const a = (k / 60) * Math.PI * 2, big = k % 5 === 0; x.lineWidth = big ? 9 : 4; x.beginPath(); x.moveTo(256 + Math.sin(a) * (big ? 200 : 214), 256 - Math.cos(a) * (big ? 200 : 214)); x.lineTo(256 + Math.sin(a) * 232, 256 - Math.cos(a) * 232); x.stroke() }
    x.fillStyle = '#2b2f38'; x.font = 'bold 62px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'
    for (let n = 1; n <= 12; n++) { const a = (n / 12) * Math.PI * 2; x.fillText(String(n), 256 + Math.sin(a) * 160, 258 - Math.cos(a) * 160) }
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8
    const dial = new T.Mesh(new T.CircleGeometry(R * 0.96, 64), new T.MeshStandardMaterial({ map: tex, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); dial.position.z = 0.21 * size; g.add(dial)
    // the hands turn round their pivot at the centre; each is a box offset so its base sits on the pivot
    const hand = (len, w, c, z) => { const p = new T.Group(), m = new T.Mesh(new T.BoxGeometry(w, len, 0.06 * size), new T.MeshStandardMaterial({ color: c, roughness: 0.4 })); m.position.y = len / 2 - 0.12 * size; p.add(m); p.position.z = z; g.add(p); return p }
    parts.hour = hand(R * 0.52, 0.16 * size, '#2b2f38', 0.27 * size); parts.minute = hand(R * 0.8, 0.1 * size, '#2b2f38', 0.31 * size)
    const cap = new T.Mesh(new T.CylinderGeometry(0.13 * size, 0.13 * size, 0.08 * size, 20), new T.MeshStandardMaterial({ color: '#d8322c', roughness: 0.4 })); cap.rotation.x = Math.PI / 2; cap.position.z = 0.36 * size; g.add(cap)
    g.userData.parts = parts
    return g
  },
  update(root, { shotTe = 0, from = '8:00', to = '12:00', spin = 0.9, named = true }) {   // named: this shot lists the clock (its sweep); later shots of the place show it at "to"
    const g = root.userData.g ?? root, P = g.userData.parts ?? root.userData.parts; if (!P) return
    const a = mins(from), b0 = mins(to), b = b0 <= a ? b0 + 720 : b0, k = named ? Math.min(1, Math.max(0, shotTe) / Math.max(0.05, spin)) : 1, e = k < 1 ? 1 - Math.pow(1 - k, 3) : 1   // fast at first, settling on the new time
    const now = a + (b - a) * e
    P.minute.rotation.z = -((now % 60) / 60) * Math.PI * 2   // clockwise seen from the front
    P.hour.rotation.z = -((now / 720) % 1) * Math.PI * 2
  },
}
