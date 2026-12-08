// Comic anger vein + floating red/orange rage puffs above the furious character's head.
// Story use: "has": ["anger cloud"] or { "thing": "anger cloud", "text": "WHAT?!" }
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 0, shotTe, at, r = 60, text = '', color = '#ff3838' }) {
    if (!at) return
    const s = W / 1080, t = shotTe ?? te
    const pop = Math.min(1, Math.max(0, t) / 0.14)
    const pulse = 1 + 0.14 * Math.sin(t * 18)
    const k = (0.55 + 0.45 * pop) * pulse
    const cx = Math.min(W - 85 * s, Math.max(85 * s, at[0] + r * 0.78))
    const cy = Math.max(H * 0.19, at[1] - r * 0.95)

    // Floating red/orange steam puffs rising gently
    for (let i = 0; i < 3; i++) {
      const a = (t * 1.4 + i * 0.35) % 1
      const px = cx + (i - 1) * 32 * s + Math.sin(t * 6 + i) * 8 * s
      const py = cy - 26 * s - a * 58 * s
      const pr = (16 + (i % 2) * 7) * s * (1 - a * 0.35)
      ctx.save()
      ctx.globalAlpha = Math.max(0, 1 - a) * 0.85
      ctx.beginPath()
      ctx.arc(px, py, pr, 0, Math.PI * 2)
      ctx.fillStyle = i === 1 ? '#ff8a1f' : color
      ctx.strokeStyle = '#16161c'
      ctx.lineWidth = 4 * s
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }

    // Classic 4-corner comic anger cross vein
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(k, k)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const R = 24 * s, G = 8 * s
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath()
      ctx.moveTo(sx * G, sy * (G + 14 * s))
      ctx.quadraticCurveTo(sx * (G + 2 * s), sy * (G + 2 * s), sx * (G + 14 * s), sy * G)
      ctx.strokeStyle = '#16161c'
      ctx.lineWidth = 11 * s
      ctx.stroke()
      ctx.strokeStyle = color
      ctx.lineWidth = 6 * s
      ctx.stroke()
    }
    if (text) {
      ctx.font = `${Math.round(44 * s)}px "Lilita One", sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 8 * s
      ctx.strokeStyle = '#16161c'
      ctx.strokeText(String(text), 0, -R - 22 * s)
      ctx.fillStyle = '#fff23a'
      ctx.fillText(String(text), 0, -R - 22 * s)
    }
    ctx.restore()
  },
}
