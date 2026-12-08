// "???" in a thought bubble over someone who doesn't get it. Story use: "has": ["question marks"] (over the shot's first person).
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 9, at, text = '???' }) {
    if (!at) return; const s = W / 1080, k = te < 0.12 ? 0.5 + (te / 0.12) * 0.6 : te < 0.2 ? 1.1 - ((te - 0.12) / 0.08) * 0.1 : 1, bob = Math.sin(te * 5) * 5 * s
    ctx.save(); ctx.translate(at[0], Math.max(H * 0.2, at[1] - 150 * s) + bob); ctx.scale(k, k); ctx.font = `${Math.round(56 * s)}px "Lilita One", sans-serif`; const w = ctx.measureText(text).width + 50 * s, h = 80 * s
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#16161c'; ctx.lineWidth = 7 * s; ctx.stroke(); ctx.fill()
    for (const [dx, dy, r] of [[-10, 56, 11], [-22, 80, 7]]) { ctx.beginPath(); ctx.arc(dx * s, dy * s, r * s, 0, 7); ctx.stroke(); ctx.fill() }
    ctx.fillStyle = '#16161c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 2 * s); ctx.restore()
  },
}
