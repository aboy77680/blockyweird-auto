// Crisp glowing vector sticker ("cross", "check", "skull", "dollar", "star", "fire", "heart", "bolt").
// Story use: "has": [{ "thing": "sticker badge", "icon": "cross", "owner": "me" }]
export default {
  kind: 'screen',
  draw(ctx, { W, H, te = 0, shotTe, at, r = 60, icon = 'cross', text = '' }) {
    const s = W / 1080, t = Math.max(0, shotTe ?? te)
    const p = Math.min(1, t / 0.14)
    const scale = p < 1 ? 0.4 + 0.6 * p + 0.18 * Math.sin(p * Math.PI) : 1
    const kind = String(icon || text || 'cross').toLowerCase()
    const cx = at ? Math.min(W - 95 * s, Math.max(95 * s, at[0] + r * 0.85)) : W * 0.5
    const cy = at ? Math.max(H * 0.22, at[1] - r * 1.15) : H * 0.30

    ctx.save()
    ctx.translate(cx, cy + Math.sin(t * 4.5) * 4 * s)
    ctx.scale(scale * s * 1.15, scale * s * 1.15)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    const outline = (fill, lw = 10) => {
      ctx.lineWidth = lw
      ctx.strokeStyle = '#11131a'
      ctx.stroke()
      ctx.fillStyle = fill
      ctx.fill()
    }

    if (kind === 'check') {
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); outline('#34c759')
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 13
      ctx.beginPath(); ctx.moveTo(-19, 2); ctx.lineTo(-4, 17); ctx.lineTo(22, -14); ctx.stroke()
    } else if (kind === 'skull') {
      ctx.beginPath(); ctx.arc(0, -8, 38, Math.PI * 0.85, Math.PI * 2.15); ctx.lineTo(18, 36); ctx.lineTo(-18, 36); ctx.closePath()
      outline('#f4f4f4')
      ctx.fillStyle = '#11131a'
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 14, -5, 9, 0, Math.PI * 2); ctx.fill() }
    } else if (kind === 'dollar') {
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); outline('#38c958')
      ctx.font = 'bold 64px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.lineWidth = 9; ctx.strokeStyle = '#11131a'; ctx.strokeText('$', 0, 3)
      ctx.fillStyle = '#ffffff'; ctx.fillText('$', 0, 3)
    } else if (kind === 'star') {
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 ? 20 : 46, a = -Math.PI / 2 + i * Math.PI / 5
        i ? ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad) : ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad)
      }
      ctx.closePath(); outline('#ffdc1f')
    } else if (kind === 'heart') {
      ctx.beginPath(); ctx.moveTo(0, 38); ctx.bezierCurveTo(-68, -6, -38, -56, 0, -20); ctx.bezierCurveTo(38, -56, 68, -6, 0, 38)
      outline('#ff3b6b')
    } else if (kind === 'fire') {
      ctx.beginPath(); ctx.moveTo(0, 44); ctx.bezierCurveTo(-46, 40, -40, -10, -10, -46); ctx.bezierCurveTo(-8, -18, 10, -20, 14, -36); ctx.bezierCurveTo(44, -6, 44, 40, 0, 44)
      outline('#ff7a1a')
      ctx.beginPath(); ctx.moveTo(0, 38); ctx.bezierCurveTo(-18, 34, -16, 10, 0, -6); ctx.bezierCurveTo(16, 12, 18, 34, 0, 38)
      ctx.fillStyle = '#ffdc1f'; ctx.fill()
    } else if (kind === 'bolt') {
      ctx.beginPath(); ctx.moveTo(10, -46); ctx.lineTo(-24, 6); ctx.lineTo(-2, 6); ctx.lineTo(-14, 46); ctx.lineTo(26, -6); ctx.lineTo(4, -6); ctx.closePath()
      outline('#ffdc1f')
    } else {
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); outline('#ff3b30')
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 13
      ctx.beginPath(); ctx.moveTo(-17, -17); ctx.lineTo(17, 17); ctx.moveTo(17, -17); ctx.lineTo(-17, 17); ctx.stroke()
    }
    ctx.restore()
  },
}
