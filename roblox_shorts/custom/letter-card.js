// A handwritten letter filling the screen (a note to yourself, a secret message, a test paper): cream paper, ruled lines,
// handwriting (Patrick Hand), one big line and an optional tiny line under it that the camera slowly zooms into until it is
// readable. Story use, on the shot that shows the letter:
//   "has": [{ "thing": "letter card", "text": "When Mom asks if you want to come, say yes.", "small": "Sit in the front. Watch the road.", "zoomAt": 1.0 }]
// zoomAt: seconds into the LINE when the zoom to the tiny line starts (list the card on every shot of the line: the zoom
// carries on across the cuts) (leave it out: no zoom). "date": a date in the corner.
if (typeof FontFace !== 'undefined') await new FontFace('Hand', 'url(/fonts/PatrickHand-Regular.ttf)').load().then((f) => document.fonts.add(f)).catch(() => {})   // in the page only (plan-scene reads this file in Node)

const wrap = (ctx, text, maxW) => { const out = []; let cur = ''; for (const w of String(text).split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w } else cur = t } if (cur) out.push(cur); return out }

export default {
  kind: 'screen',
  draw(ctx, { W, H, te, lineT = te, text = '...', small = '', date = '', zoomAt = null, ink = '#1d2a6b' }) {
    const s = W / 1080, pw = 900 * s, ph = 1180 * s, px = (W - pw) / 2, py = H * 0.2
    const smallY = py + ph * 0.72
    // the zoom: eases in over 1.4 s toward the tiny line, up to 3.2x
    const z = zoomAt == null ? 0 : Math.min(1, Math.max(0, (lineT - zoomAt) / 1.4)), e = z * z * (3 - 2 * z), fy = smallY
    ctx.font = `${Math.round(26 * s)}px Hand, cursive`; const sw = small ? ctx.measureText(small).width : 0, fx = small ? px + 150 * s + sw / 2 : W / 2, kMax = small ? Math.min(3.2, (W * 0.86) / sw) : 3.2, k = 1 + (kMax - 1) * e   // aims at the middle of the tiny line and stops where it just fits the screen
    ctx.save()
    ctx.fillStyle = 'rgba(20,16,10,0.55)'; ctx.fillRect(0, 0, W, H)   // the scene dims behind the letter
    { const ax = fx * e + (W / 2) * (1 - e), ay = fy * e + H * 0.45 * (1 - e), tx = W / 2 * e + ax * (1 - e), ty = H * 0.5 * e + ay * (1 - e); ctx.translate(tx, ty); ctx.scale(k, k); ctx.translate(-ax, -ay) }   // the tiny line ends up in the middle of the screen
    ctx.rotate(-0.025); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 40 * s; ctx.shadowOffsetY = 14 * s
    ctx.fillStyle = '#fbf4e2'; ctx.fillRect(px, py, pw, ph); ctx.shadowColor = 'transparent'
    ctx.strokeStyle = 'rgba(80,120,200,0.25)'; ctx.lineWidth = 2 * s; for (let y = py + 160 * s; y < py + ph - 40 * s; y += 72 * s) { ctx.beginPath(); ctx.moveTo(px + 40 * s, y); ctx.lineTo(px + pw - 40 * s, y); ctx.stroke() }
    ctx.strokeStyle = 'rgba(220,90,90,0.35)'; ctx.beginPath(); ctx.moveTo(px + 110 * s, py + 30 * s); ctx.lineTo(px + 110 * s, py + ph - 30 * s); ctx.stroke()
    ctx.fillStyle = ink; ctx.textBaseline = 'alphabetic'
    if (date) { ctx.font = `${Math.round(46 * s)}px Hand, cursive`; ctx.textAlign = 'right'; ctx.fillText(date, px + pw - 50 * s, py + 110 * s) }
    ctx.textAlign = 'left'; ctx.font = `${Math.round(84 * s)}px Hand, cursive`
    wrap(ctx, text, pw - 200 * s).forEach((l, i) => ctx.fillText(l, px + 140 * s, py + 230 * s + i * 100 * s))
    if (small) { ctx.font = `${Math.round(26 * s)}px Hand, cursive`; ctx.globalAlpha = 0.85; ctx.fillText(small, px + 150 * s, smallY) }   // squeezed in, barely readable until the zoom
    ctx.restore()
  },
}
