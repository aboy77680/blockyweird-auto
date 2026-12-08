// A comic speech bubble by the speaker: pops in whole (readable from its first frame), its tail points at their head.
// It never covers the head it belongs to: above it when there is room under the caption, else beside it, else under the chin.
// Story use: "has": [{ "thing": "speech bubble", "text": "I'm on fire today!" }] (owner = the shot's first person).
export default {
  kind: 'screen',
  draw(ctx, { W, H, te, at, r = 60, text = '...', color = '#ffffff', ink = '#16161c' }) {
    if (!at) return   // the speaker is off screen
    const s = W / 1080, pop = Math.min(1, Math.max(0, te) / 0.16), k = pop < 1 ? 0.6 + 0.4 * pop + 0.12 * Math.sin(pop * Math.PI) : 1
    ctx.font = `${Math.round(58 * s)}px "Lilita One", sans-serif`
    const words = String(text).split(/\s+/), lines = [], maxW = 620 * s; let cur = ''
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w } else cur = t } lines.push(cur)
    const lh = 66 * s, bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 80 * s, bh = lines.length * lh + 56 * s, m = 28 * s, top = H * 0.2   // under the caption line
    const clampX = (x) => Math.min(W - bw / 2 - m, Math.max(bw / 2 + m, x))
    let cx, cy
    if (at[1] - r - 40 * s - bh >= top) { cx = clampX(at[0] + (at[0] > W / 2 ? -1 : 1) * bw * 0.3); cy = at[1] - r - 40 * s - bh / 2 }   // above the head
    else { const side = at[0] > W / 2 ? -1 : 1, bx = at[0] + side * (r + 30 * s + bw / 2)   // beside it, on the side with more room
      if (bx - bw / 2 >= m && bx + bw / 2 <= W - m) { cx = bx; cy = Math.max(top + bh / 2, at[1] - r * 0.3) }
      else { cx = clampX(at[0]); cy = Math.min(H * 0.86 - bh / 2, at[1] + r + 60 * s + bh / 2) } }   // no room: under the chin, over the chest
    ctx.translate(cx, cy); ctx.scale(k, k)
    const rad = 44 * s, x0 = -bw / 2, y0 = -bh / 2, dx = at[0] - cx, dy = at[1] - cy, dl = Math.hypot(dx, dy) || 1, tipK = Math.max(0, dl - r * 0.9) / dl
    ctx.beginPath(); ctx.roundRect(x0, y0, bw, bh, rad)
    const below = dy > bh / 2, above = dy < -bh / 2, bx0 = Math.max(x0 + rad, Math.min(-x0 - rad, dx * 0.4)), by0 = Math.max(y0 + rad, Math.min(-y0 - rad, dy * 0.4))
    if (below) { ctx.moveTo(bx0 - 30 * s, y0 + bh - 2); ctx.lineTo(dx * tipK, dy * tipK); ctx.lineTo(bx0 + 30 * s, y0 + bh - 2) }
    else if (above) { ctx.moveTo(bx0 - 30 * s, y0 + 2); ctx.lineTo(dx * tipK, dy * tipK); ctx.lineTo(bx0 + 30 * s, y0 + 2) }
    else { const ex = dx > 0 ? -x0 - 2 : x0 + 2; ctx.moveTo(ex, by0 - 26 * s); ctx.lineTo(dx * tipK, dy * tipK); ctx.lineTo(ex, by0 + 26 * s) }
    ctx.fillStyle = color; ctx.strokeStyle = ink; ctx.lineWidth = 9 * s; ctx.lineJoin = 'round'; ctx.stroke(); ctx.fill()
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    lines.forEach((l, i) => ctx.fillText(l, 0, y0 + 28 * s + lh * (i + 0.5)))
  },
}
