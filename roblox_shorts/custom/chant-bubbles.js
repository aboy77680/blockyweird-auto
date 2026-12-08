// A crowd saying one word: small speech bubbles popping up around the picture, one after another (the engagement loop:
// "the whole school chanted my name"). Story use: "has": [{ "thing": "chant bubbles", "text": "BRO!", "n": 5 }]
const P = [[0.2, 0.36], [0.76, 0.3], [0.3, 0.5], [0.82, 0.48], [0.14, 0.6], [0.66, 0.62], [0.48, 0.26]]
export default {
  kind: 'screen',
  draw(ctx, { W, H, te, shotTe, text = '!', n = 4, color = '#ffffff', ink = '#d8322c' }) {
    const s = W / 1080, t = shotTe ?? te; ctx.font = `${Math.round(54 * s)}px "Lilita One", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    for (let i = 0; i < Math.min(n, P.length); i++) { const born = i * 0.22, a = t - born; if (a < 0) continue
      const life = 0.9, k = a < 0.12 ? 0.5 + (a / 0.12) * 0.62 : a < 0.2 ? 1.12 - ((a - 0.12) / 0.08) * 0.12 : 1, fade = a > life ? Math.max(0, 1 - (a - life) / 0.25) : 1
      const loop = Math.floor(t / 2.2), x = P[(i + loop) % P.length][0] * W, y = P[(i + loop) % P.length][1] * H - Math.min(a, life) * 26 * s, w = ctx.measureText(text).width + 52 * s, h = 84 * s
      ctx.save(); ctx.globalAlpha = fade; ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(((i % 2 ? 1 : -1) * 5 * Math.PI) / 180)
      ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 30 * s); ctx.moveTo(-14 * s, h / 2 - 2); ctx.lineTo(-2 * s, h / 2 + 24 * s); ctx.lineTo(18 * s, h / 2 - 2)
      ctx.fillStyle = color; ctx.strokeStyle = '#16161c'; ctx.lineWidth = 7 * s; ctx.lineJoin = 'round'; ctx.stroke(); ctx.fill(); ctx.fillStyle = ink; ctx.fillText(text, 0, 2 * s); ctx.restore() }
  },
}
