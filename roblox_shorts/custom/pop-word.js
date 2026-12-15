// Big glowing comic pop-word banner ("RULE #1", "THAT NIGHT", "ZERO!") for hooks, time skips, and twists.
// Story use: "has": [{ "thing": "pop word", "text": "THAT NIGHT", "color": "#ffd21f" }]
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 0, shotTe, text = 'RULE #1', color = '#ffd21f' }) {
    const s = W / 1080, t = Math.max(0, shotTe ?? te)
    const p = Math.min(1, t / 0.16)
    const bounce = p < 1 ? 0.55 + 0.45 * p + 0.16 * Math.sin(p * Math.PI) : 1
    const label = String(text || 'RULE #1').toUpperCase()

    ctx.save()
    ctx.translate(W * 0.5, H * 0.25 + Math.sin(t * 3.5) * 4 * s)
    ctx.scale(bounce, bounce)
    ctx.font = `${Math.round(74 * s)}px "Lilita One", sans-serif`
    const maxW = W * 0.84
    const tw = ctx.measureText(label).width
    if (tw > maxW) ctx.scale(maxW / tw, maxW / tw)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.shadowColor = color
    ctx.shadowBlur = 22 * s
    ctx.lineWidth = 14 * s
    ctx.strokeStyle = '#11131a'
    ctx.strokeText(label, 0, 0)
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = color
    ctx.fillText(label, 0, 0)
    ctx.restore()
  },
}
