// 3D town billboard / countdown screen ("364 DAYS", "9 DAYS", "ZERO") inspired by Ashyyy long-form mysteries.
// Story use: "has": [{ "thing": "countdown board", "hold": false, "text": "9 DAYS" }]
export default {
  kind: 'thing',
  build({ T, text = '9 DAYS', color = '#ff3b30', size = 1 }) {
    const g = new T.Group()
    const poleMat = new T.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.5 })
    const frameMat = new T.MeshStandardMaterial({ color: '#1b1e26', roughness: 0.4 })
    for (const sx of [-1.8, 1.8]) {
      const pole = new T.Mesh(new T.CylinderGeometry(0.18 * size, 0.22 * size, 5.5 * size, 12), poleMat)
      pole.position.set(sx * size, 2.75 * size, 0)
      pole.castShadow = true
      g.add(pole)
    }
    const board = new T.Mesh(new T.BoxGeometry(5.4 * size, 2.6 * size, 0.35 * size), frameMat)
    board.position.set(0, 5.2 * size, 0)
    board.castShadow = true
    g.add(board)

    const cv = document.createElement('canvas')
    cv.width = 512; cv.height = 256
    const x = cv.getContext('2d')
    x.fillStyle = '#0d1017'
    x.fillRect(0, 0, 512, 256)
    x.strokeStyle = color
    x.lineWidth = 10
    x.strokeRect(10, 10, 492, 236)
    x.fillStyle = color
    x.font = 'bold 92px Arial'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(String(text || '9 DAYS').toUpperCase(), 256, 132)

    const tex = new T.CanvasTexture(cv)
    tex.colorSpace = T.SRGBColorSpace
    const screen = new T.Mesh(
      new T.PlaneGeometry(5.0 * size, 2.2 * size),
      new T.MeshBasicMaterial({ map: tex })
    )
    screen.position.set(0, 5.2 * size, 0.19 * size)
    g.add(screen)
    return g
  },
}
