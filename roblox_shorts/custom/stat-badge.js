// A game stat card in the top-left corner: a label and a value that pops when it changes ("STRENGTH x8" -> "x100").
// Story use: "has": [{ "thing": "stat badge", "label": "STRENGTH", "value": "x8" }]; list it again with a new value to make it jump.
export default {
  kind: 'screen',
  draw(ctx, { W, H, shotTe = 9, label = 'POWER', value = 'x2', color = '#ffd21f' }) {
    const s = W / 1080, k = shotTe < 0.14 ? 0.7 + (shotTe / 0.14) * 0.45 : shotTe < 0.24 ? 1.15 - ((shotTe - 0.14) / 0.1) * 0.15 : 1, x = 60 * s, y = H * 0.115
    ctx.save(); ctx.translate(x, y); ctx.rotate((-4 * Math.PI) / 180); ctx.scale(k, k); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    ctx.font = `${Math.round(34 * s)}px "Lilita One", sans-serif`; const lw = ctx.measureText(label).width; ctx.font = `${Math.round(62 * s)}px "Lilita One", sans-serif`; const vw = ctx.measureText(String(value)).width, w = Math.max(lw, vw) + 56 * s
    ctx.beginPath(); ctx.roundRect(0, 0, w, 138 * s, 22 * s); ctx.fillStyle = '#16161c'; ctx.fill(); ctx.lineWidth = 6 * s; ctx.strokeStyle = color; ctx.stroke()
    ctx.fillStyle = '#ffffff'; ctx.font = `${Math.round(34 * s)}px "Lilita One", sans-serif`; ctx.fillText(label, 28 * s, 38 * s)
    ctx.fillStyle = color; ctx.font = `${Math.round(62 * s)}px "Lilita One", sans-serif`; ctx.fillText(String(value), 28 * s, 94 * s); ctx.restore()
  },
}
