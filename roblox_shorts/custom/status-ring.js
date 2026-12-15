// Digital-mechanic HUD badge above head ("MUTED", "RECONNECTING...", "FACE ID", "BLOCKED") for Ashyyy-style rule shorts.
// Story use: "has": [{ "thing": "status ring", "text": "MUTED", "color": "#ff3b30", "owner": "me" }]
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 0, shotTe, at, r = 60, text = 'MUTED', color = '#ff3b30' }) {
    const s = W / 1080, t = Math.max(0, shotTe ?? te)
    const p = Math.min(1, t / 0.14)
    const k = p < 1 ? 0.55 + 0.45 * p + 0.14 * Math.sin(p * Math.PI) : 1
    const label = String(text || 'MUTED').toUpperCase()
    const cx = at ? Math.min(W - 180 * s, Math.max(180 * s, at[0])) : W * 0.5
    const cy = at ? Math.max(H * 0.2, at[1] - r * 1.45) : H * 0.28

    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(k, k)
    ctx.font = `${Math.round(42 * s)}px "Lilita One", sans-serif`
    const tw = ctx.measureText(label).width
    const bw = tw + 84 * s, bh = 74 * s

    ctx.beginPath()
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2)
    ctx.fillStyle = 'rgba(18, 20, 28, 0.9)'
    ctx.fill()
    ctx.strokeStyle = color
    ctx.lineWidth = 6 * s
    ctx.stroke()

    // Pulsing status dot / spinner arc on left
    ctx.beginPath()
    ctx.arc(-bw / 2 + 34 * s, 0, 14 * s, t * 6, t * 6 + Math.PI * 1.4)
    ctx.strokeStyle = color
    ctx.lineWidth = 6 * s
    ctx.lineCap = 'round'
    ctx.stroke()

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 14 * s, 2 * s)
    ctx.restore()
  },
}
