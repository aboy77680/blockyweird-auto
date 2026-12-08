// The comment counter: a small pill that counts up fast to a number (the viewer's comments are part of the story).
// Story use: "has": [{ "thing": "comment counter", "to": 50000, "label": "comments" }]
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 9, to = 1000, from = 0, label = 'comments', over = 1.2 }) {
    const s = W / 1080, u = Math.min(1, te / over), e = 1 - Math.pow(1 - u, 3), n = Math.round(from + (to - from) * e), txt = n.toLocaleString('en-US') + 'x', pop = u >= 1 && te - over < 0.18 ? 1.12 : 1
    ctx.save(); ctx.font = `${Math.round(46 * s)}px "Lilita One", sans-serif`; const tw = ctx.measureText(txt).width; ctx.font = `${Math.round(26 * s)}px "Lilita One", sans-serif`; const lw = ctx.measureText(label).width, w = tw + lw + 74 * s, h = 76 * s
    ctx.translate(W - w / 2 - 50 * s, H * 0.135); ctx.scale(pop, pop); ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = '#16161c'; ctx.fill(); ctx.lineWidth = 5 * s; ctx.strokeStyle = '#ffd21f'; ctx.stroke()
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd21f'; ctx.font = `${Math.round(46 * s)}px "Lilita One", sans-serif`; ctx.fillText(txt, -w / 2 + 26 * s, 2 * s)
    ctx.fillStyle = '#ffffff'; ctx.font = `${Math.round(26 * s)}px "Lilita One", sans-serif`; ctx.fillText(label, -w / 2 + 40 * s + tw, 4 * s); ctx.restore()
  },
}
