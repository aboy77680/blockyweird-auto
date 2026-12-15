// Comic rubber stamp slam ("BANNED!", "ILLEGAL!", "DENIED!", "ZERO!") inspired by in-this-town-3d.
// Story use: "has": [{ "thing": "stamp card", "text": "BANNED!", "color": "#e0242b" }]
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 0, shotTe, text = 'BANNED!', color = '#e0242b' }) {
    const s = W / 1080, t = Math.max(0, shotTe ?? te)
    const k = Math.min(1, t / 0.11)
    const scale = 2.5 - 1.5 * (k * k)
    const alpha = Math.min(0.96, k * 2.2)
    const label = String(text || 'BANNED!').toUpperCase()

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(W * 0.5, H * 0.34)
    ctx.rotate(-0.16)
    ctx.scale(scale, scale)
    ctx.font = `${Math.round(76 * s)}px "Lilita One", sans-serif`
    let tw = ctx.measureText(label).width
    const maxW = 660 * s
    if (tw > maxW) {
      const f = maxW / tw
      ctx.scale(f, f)
      tw = maxW
    }
    const bw = Math.max(tw + 70 * s, 320 * s), bh = 122 * s
    ctx.fillStyle = 'rgba(255, 250, 240, 0.9)'
    ctx.beginPath()
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 18 * s)
    ctx.fill()
    ctx.strokeStyle = color
    ctx.lineWidth = 11 * s
    ctx.stroke()
    ctx.lineWidth = 4 * s
    ctx.beginPath()
    ctx.roundRect(-bw / 2 + 12 * s, -bh / 2 + 12 * s, bw - 24 * s, bh - 24 * s, 10 * s)
    ctx.stroke()
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 0, 3 * s)
    ctx.restore()
  },
}
