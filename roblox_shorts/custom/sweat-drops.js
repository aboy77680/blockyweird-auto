// Giant nervous anime sweat drop + temple panic drops when someone is caught lying or stalling.
// Story use: "has": ["sweat drops"]
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 0, shotTe, at, r = 60, color = '#5fd4ff' }) {
    if (!at) return
    const s = W / 1080, t = shotTe ?? te
    const side = at[0] > W * 0.65 ? -1 : 1
    const baseX = Math.min(W - 60 * s, Math.max(60 * s, at[0] + side * (r * 0.92)))
    const slide = ((t * 1.1) % 1) * 18 * s
    const baseY = Math.max(H * 0.22, at[1] - r * 0.38 + slide)
    const pop = Math.min(1, Math.max(0, t) / 0.12)

    const drop = (x, y, sc) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(sc * pop, sc * pop)
      ctx.beginPath()
      ctx.moveTo(0, -28 * s)
      ctx.bezierCurveTo(18 * s, -4 * s, 22 * s, 16 * s, 0, 28 * s)
      ctx.bezierCurveTo(-22 * s, 16 * s, -18 * s, -4 * s, 0, -28 * s)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.strokeStyle = '#16161c'
      ctx.lineWidth = 6 * s
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(-5 * s, 6 * s, 4.5 * s, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.restore()
    }

    drop(baseX, baseY, 1.0)
    drop(baseX + side * 26 * s, baseY - 30 * s - slide * 0.5, 0.58)
  },
}
