// Radial anime/comic impact speed lines + starburst frame for shock beats, roasts, or slaps.
// Story use: "has": ["shock lines"] or { "thing": "shock lines", "color": "#fff23a" }
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 0, shotTe, at, color = '#ffffff', accent = '#fff23a' }) {
    const s = W / 1080, t = shotTe ?? te
    const fx = at ? at[0] : W * 0.5
    const fy = at ? at[1] : H * 0.45
    const pop = Math.min(1, Math.max(0, t) / 0.1)
    const jitter = Math.floor(t * 16)
    const count = 22

    ctx.save()
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + ((i * 19 + jitter * 7) % 13) * 0.015
      const inner = (260 + ((i * 43 + jitter * 17) % 110)) * s
      const outer = Math.max(W, H) * 0.95
      const w = (7 + (i % 4) * 4) * s * (0.7 + 0.3 * pop)
      ctx.beginPath()
      ctx.moveTo(fx + Math.cos(ang - 0.022) * outer, fy + Math.sin(ang - 0.022) * outer)
      ctx.lineTo(fx + Math.cos(ang) * inner, fy + Math.sin(ang) * inner)
      ctx.lineTo(fx + Math.cos(ang + 0.022) * outer, fy + Math.sin(ang + 0.022) * outer)
      ctx.closePath()
      ctx.globalAlpha = 0.85
      ctx.fillStyle = i % 3 === 0 ? accent : color
      ctx.strokeStyle = '#16161c'
      ctx.lineWidth = Math.max(2, w * 0.25)
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  },
}
