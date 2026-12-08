// A thought bubble: someone imagines something (a spider, a monster, money, a pizza). A cloud with small trailing puffs
// toward their head, popping in whole from its first frame; what they imagine is drawn inside it.
// Story use: "has": [{ "thing": "thought bubble", "of": "spider" }] (owner = the shot's first person).
// "of": spider | monster | money | heart | pizza | ghost, or "text": "..." for words.
const DRAW = {
  spider(c, r) { c.fillStyle = '#16161c'; c.strokeStyle = '#16161c'; c.lineCap = 'round'; c.lineWidth = r * 0.07
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6; c.beginPath(); c.moveTo(s * r * 0.15, 0); c.quadraticCurveTo(s * r * 0.55, -r * 0.35 + i * r * 0.2, s * r * (0.75 + 0.05 * i), r * (-0.05 + 0.22 * i) + Math.sin(a) * r * 0.05); c.stroke() }
    c.beginPath(); c.ellipse(0, r * 0.05, r * 0.32, r * 0.27, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(0, -r * 0.28, r * 0.2, 0, Math.PI * 2); c.fill()
    c.fillStyle = '#ffffff'; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * r * 0.08, -r * 0.31, r * 0.07, 0, Math.PI * 2); c.fill() } c.fillStyle = '#d8322c'; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * r * 0.08, -r * 0.3, r * 0.035, 0, Math.PI * 2); c.fill() } },
  monster(c, r) { c.fillStyle = '#6bbf3a'; c.beginPath(); c.arc(0, 0, r * 0.55, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -r * 0.12, r * 0.22, 0, Math.PI * 2); c.fill(); c.fillStyle = '#16161c'; c.beginPath(); c.arc(0, -r * 0.1, r * 0.1, 0, Math.PI * 2); c.fill(); c.fillRect(-r * 0.28, r * 0.22, r * 0.56, r * 0.1) },
  money(c, r) { c.fillStyle = '#2e9c6a'; c.fillRect(-r * 0.6, -r * 0.3, r * 1.2, r * 0.6); c.fillStyle = '#bfe9cf'; c.font = `bold ${r * 0.5}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 0, 0) },
  heart(c, r) { c.fillStyle = '#ff3b6b'; c.beginPath(); c.moveTo(0, r * 0.45); c.bezierCurveTo(-r * 0.9, -r * 0.1, -r * 0.4, -r * 0.7, 0, -r * 0.25); c.bezierCurveTo(r * 0.4, -r * 0.7, r * 0.9, -r * 0.1, 0, r * 0.45); c.fill() },
  pizza(c, r) { c.fillStyle = '#f2c230'; c.beginPath(); c.moveTo(0, r * 0.55); c.lineTo(-r * 0.5, -r * 0.4); c.lineTo(r * 0.5, -r * 0.4); c.fill(); c.fillStyle = '#c8392f'; for (const [x, y] of [[-0.15, -0.15], [0.15, -0.2], [0, 0.15]]) { c.beginPath(); c.arc(x * r, y * r, r * 0.09, 0, Math.PI * 2); c.fill() } },
  ghost(c, r) { c.fillStyle = '#f4f4f4'; c.beginPath(); c.arc(0, -r * 0.1, r * 0.45, Math.PI, 0); c.lineTo(r * 0.45, r * 0.5); for (let i = 0; i < 4; i++) c.lineTo(r * (0.45 - (i + 0.5) * 0.225), r * (i % 2 ? 0.5 : 0.35)); c.lineTo(-r * 0.45, r * 0.5); c.fill(); c.fillStyle = '#16161c'; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * r * 0.15, -r * 0.12, r * 0.07, 0, Math.PI * 2); c.fill() } },
}
export default {
  kind: 'screen',
  draw(ctx, { W, H, te, at, r = 60, of = 'spider', text = '', ink = '#16161c' }) {
    if (!at) return
    const s = W / 1080, pop = Math.min(1, Math.max(0, te) / 0.18), k = pop < 1 ? 0.55 + 0.45 * pop + 0.12 * Math.sin(pop * Math.PI) : 1
    const R = 150 * s, side = at[0] > W / 2 ? -1 : 1, cx = Math.min(W - R * 1.4, Math.max(R * 1.4, at[0] + side * (r + R * 1.1))), cy = Math.max(H * 0.2 + R, at[1] - r - R * 0.9)
    ctx.save(); ctx.lineWidth = 8 * s; ctx.strokeStyle = ink; ctx.fillStyle = '#ffffff'
    // the trail of puffs from the head to the cloud
    for (const [f, pr] of [[0.25, 14], [0.5, 22]]) { const x = at[0] + (cx - at[0]) * f, y = at[1] - r * 0.6 + (cy - at[1] + r * 0.6) * f; ctx.beginPath(); ctx.arc(x, y, pr * s * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
    ctx.translate(cx, cy); ctx.scale(k, k)
    const lumps = 9; ctx.beginPath(); for (let i = 0; i < lumps; i++) { const a = (i / lumps) * Math.PI * 2, x = Math.cos(a) * R * 1.05, y = Math.sin(a) * R * 0.8; ctx.moveTo(x + R * 0.38, y); ctx.arc(x, y, R * 0.38, 0, Math.PI * 2) } ctx.stroke()
    ctx.beginPath(); for (let i = 0; i < lumps; i++) { const a = (i / lumps) * Math.PI * 2; ctx.arc(Math.cos(a) * R * 1.05, Math.sin(a) * R * 0.8, R * 0.38, 0, Math.PI * 2) } ctx.ellipse(0, 0, R * 1.05, R * 0.8, 0, 0, Math.PI * 2); ctx.fill()
    if (text) { ctx.fillStyle = ink; ctx.font = `${Math.round(54 * s)}px "Lilita One", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 0) }
    else (DRAW[of] ?? DRAW.spider)(ctx, R * 0.9)
    ctx.restore()
  },
}
