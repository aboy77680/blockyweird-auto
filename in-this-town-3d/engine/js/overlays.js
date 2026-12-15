// 2D overlay layer drawn on top of the 3D frame: captions, pop-in signs, stamps, icons, speech bubbles,
// title cards, sparkles, comic bursts, transitions, vignette.
import { clamp, lerp, E, rng } from './util.js';

export const FONT = "'BS Bold', 'Inter Display', 'Inter', 'Poppins', sans-serif";
export const FONT_BLACK = "'BS Black', 'BS Bold', 'Inter Display', sans-serif";

// ---------- captions: drawn from the voice-over chunks (1–3 words). Word marks in the script:
//   *word*  = highlight color (yellow)     **word** = alert color (red)     style.caption.colors = { "sky": "#3fe0ff" } per word
export const CAPTION_PRESETS = {
  bold: { font: "'Caption'", weight: 900, size: 60, uppercase: true, color: '#ffffff', highlight: '#ffd21f', alert: '#ff3b30', stroke: 12, strokeColor: '#000000', shadow: 10, y: .64, anim: 'pop', maxW: .86 },
  clean: { font: "'Caption'", weight: 800, size: 54, uppercase: false, color: '#ffffff', highlight: '#ffffff', alert: '#ffffff', stroke: 0, strokeColor: '#000000', shadow: 14, y: .7, anim: 'pop', maxW: .86 },
};
export function captionStyle(st = {}) { const base = CAPTION_PRESETS[st.preset || 'bold'] || CAPTION_PRESETS.bold; return { ...base, ...st, colors: Object.fromEntries(Object.entries(st.colors || {}).map(([k, v]) => [k.toLowerCase(), v])) }; }
export const plain = (text) => String(text).replace(/\*/g, '');
export function drawCaption(ctx, W, H, chunk, t, WORDS, st) {
  const age = t - chunk.capStart; const size = st.size, y = H * st.y;
  let s = 1, dy = 0, alpha = 1;
  if (st.anim === 'pop' && age < .1) s = lerp(.78, 1, E.back(age / .1));
  if (st.anim === 'bounce' && age < .16) s = lerp(.6, 1, E.elastic(age / .16));
  if (st.anim === 'rise' && age < .12) { dy = 18 * (1 - E.out(age / .12)); alpha = E.out(age / .12); }
  const ws = WORDS.slice(chunk.w0, chunk.w1 + 1);
  const parts = ws.map((w, k) => { const txt = st.uppercase ? w.text.toUpperCase() : w.text; const key = w.text.toLowerCase().replace(/[^a-z0-9']/g, ''); const col = st.colors[key] || (w.hl === 2 ? st.alert : w.hl === 1 ? st.highlight : st.color); const active = st.karaoke && t >= w.start && t < (ws[k + 1]?.start ?? chunk.capEnd); return { t: txt + (k < ws.length - 1 ? ' ' : ''), col: active ? st.highlight : col }; });
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(W / 2, y + dy); ctx.scale(s, s);
  ctx.font = `${st.weight} ${size}px ${st.font}`; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  const total = parts.reduce((a, p) => a + ctx.measureText(p.t).width, 0); const maxW = W * st.maxW; if (total > maxW) { const k = maxW / total; ctx.scale(k, k); }
  let x = -total / 2;
  for (const p of parts) {
    const w = ctx.measureText(p.t).width; ctx.textAlign = 'left';
    if (st.shadow) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = st.shadow; ctx.shadowOffsetY = 4; }
    if (st.stroke) { ctx.lineWidth = st.stroke; ctx.strokeStyle = st.strokeColor; ctx.strokeText(p.t.trimEnd(), x, 0); ctx.shadowColor = 'transparent'; }
    ctx.fillStyle = p.col; ctx.fillText(p.t.trimEnd(), x, 0); ctx.shadowColor = 'transparent';
    x += w;
  }
  ctx.restore();
}

// ---------- vector icons (no emoji font needed). name or any emoji character.
export const ICONS = ['exclaim', 'question', 'interrobang', 'zzz', 'anger', 'heart', 'sweat', 'dots', 'note', 'dollar', 'star', 'skull', 'check', 'cross', 'fire', 'bulb', 'clap', 'sleep', 'yawn', 'sneeze', 'laugh', 'face', 'phone', 'clock', 'stop'];
export function drawIcon(ctx, name, x, y, size, t = 0) {
  ctx.save(); ctx.translate(x, y); const s = size / 100; ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const outline = (fill, w = 10) => { ctx.lineWidth = w; ctx.strokeStyle = '#111'; ctx.stroke(); ctx.fillStyle = fill; ctx.fill(); };
  const txt = (str, color, sz = 100, font = FONT_BLACK) => { ctx.font = `900 ${sz}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 12; ctx.strokeStyle = '#111'; ctx.strokeText(str, 0, 0); ctx.fillStyle = color; ctx.fillText(str, 0, 0); };
  switch (name) {
    case 'exclaim': txt('!', '#ff3b30', 120); break;
    case 'question': txt('?', '#ffdc1f', 120); break;
    case 'interrobang': txt('!?', '#ff3b30', 100); break;
    case 'zzz': ctx.rotate(-.15); [['Z', 0, 20, 70], ['z', 40, -30, 55], ['z', 72, -70, 42]].forEach(([c, dx, dy, sz], i) => { ctx.save(); ctx.translate(dx - 30, dy + 10 + Math.sin(t * 3 + i) * 6); txt(c, '#ffffff', sz); ctx.restore(); }); break;
    case 'anger': ctx.strokeStyle = '#e8202a'; ctx.lineWidth = 14; for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(10, -40); ctx.quadraticCurveTo(12, -12, 40, -10); ctx.stroke(); ctx.restore(); } break;
    case 'heart': ctx.beginPath(); ctx.moveTo(0, 40); ctx.bezierCurveTo(-70, -5, -40, -60, 0, -22); ctx.bezierCurveTo(40, -60, 70, -5, 0, 40); outline('#ff3b6b'); break;
    case 'sweat': ctx.beginPath(); ctx.moveTo(0, -45); ctx.quadraticCurveTo(38, 20, 0, 40); ctx.quadraticCurveTo(-38, 20, 0, -45); outline('#6cc4ff', 8); break;
    case 'dots': for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-34 + i * 34, 0, 11 + 3 * Math.max(0, Math.sin(t * 6 - i)), 0, 7); outline('#ffffff', 7); } break;
    case 'note': ctx.beginPath(); ctx.ellipse(-12, 26, 20, 15, -.4, 0, 7); outline('#ffffff', 8); ctx.beginPath(); ctx.rect(2, -44, 10, 70); outline('#ffffff', 6); break;
    case 'dollar': ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); outline('#4cd964'); txt('$', '#ffffff', 70); break;
    case 'star': ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 20 : 46, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); outline('#ffdc1f'); break;
    case 'skull': ctx.beginPath(); ctx.arc(0, -8, 38, Math.PI * .85, Math.PI * 2.15); ctx.lineTo(18, 38); ctx.lineTo(-18, 38); ctx.closePath(); outline('#f4f4f4'); ctx.fillStyle = '#111'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 15, -5, 10, 0, 7); ctx.fill(); } break;
    case 'check': ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); outline('#34c759'); ctx.strokeStyle = '#fff'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-5, 16); ctx.lineTo(22, -14); ctx.stroke(); break;
    case 'cross': case 'stop': ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); outline('#ff3b30'); ctx.strokeStyle = '#fff'; ctx.lineWidth = 14; ctx.beginPath(); if (name === 'cross') { ctx.moveTo(-18, -18); ctx.lineTo(18, 18); ctx.moveTo(18, -18); ctx.lineTo(-18, 18); } else { ctx.moveTo(-24, 0); ctx.lineTo(24, 0); } ctx.stroke(); break;
    case 'fire': ctx.beginPath(); ctx.moveTo(0, 44); ctx.bezierCurveTo(-46, 40, -40, -10, -10, -46); ctx.bezierCurveTo(-8, -18, 10, -20, 14, -36); ctx.bezierCurveTo(44, -6, 44, 40, 0, 44); outline('#ff7a1a'); ctx.beginPath(); ctx.moveTo(0, 40); ctx.bezierCurveTo(-20, 36, -18, 10, 0, -6); ctx.bezierCurveTo(18, 12, 20, 36, 0, 40); ctx.fillStyle = '#ffdc1f'; ctx.fill(); break;
    case 'bulb': ctx.beginPath(); ctx.arc(0, -10, 34, Math.PI * .8, Math.PI * 2.2); ctx.lineTo(14, 26); ctx.lineTo(-14, 26); ctx.closePath(); outline('#ffe14d'); ctx.beginPath(); ctx.rect(-14, 28, 28, 14); outline('#999', 6); break;
    case 'clap': for (const sx of [-1, 1]) { ctx.save(); ctx.translate(sx * 16, 6); ctx.rotate(sx * .35); ctx.beginPath(); ctx.roundRect(-17, -42, 34, 84, 16); outline('#ffe2b8', 7); ctx.restore(); } break;
    case 'clock': ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); outline('#ffffff'); ctx.strokeStyle = '#111'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -28); ctx.moveTo(0, 0); ctx.lineTo(20, 8); ctx.stroke(); break;
    case 'phone': ctx.beginPath(); ctx.roundRect(-24, -44, 48, 88, 10); outline('#333'); ctx.fillStyle = '#4a8cff'; ctx.fillRect(-17, -34, 34, 62); break;
    case 'sleep': drawIcon(ctx, 'zzz', 0, 0, 100, t); break;
    case 'yawn': case 'face': case 'sneeze': case 'laugh': { ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); outline('#f5cd30', 8); ctx.strokeStyle = '#111'; ctx.lineWidth = 7; for (const s of [-1, 1]) { ctx.beginPath(); if (name === 'laugh') ctx.arc(s * 16, -8, 8, Math.PI * 1.1, Math.PI * 1.9); else ctx.arc(s * 16, -12, 9, Math.PI * .15, Math.PI * .85); ctx.stroke(); } ctx.fillStyle = '#111'; ctx.beginPath(); if (name === 'yawn') ctx.ellipse(0, 18, 12, 17, 0, 0, 7); else if (name === 'laugh') { ctx.moveTo(-20, 8); ctx.quadraticCurveTo(0, 40, 20, 8); ctx.closePath(); } else if (name === 'sneeze') ctx.ellipse(0, 16, 9, 7, 0, 0, 7); else { ctx.lineWidth = 6; ctx.arc(0, 4, 18, .2 * Math.PI, .8 * Math.PI); ctx.stroke(); break; } ctx.fill(); if (name === 'sneeze') { ctx.fillStyle = '#7cc6ff'; for (const [x, y] of [[30, 14], [38, 24], [26, 30]]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); } } break; }
    default: ctx.font = `100px 'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name, 0, 6);
  }
  ctx.restore();
}

// ---------- pop-in sign card (top of frame)
export function drawSign(ctx, W, H, t, t0, o = {}) {
  const age = t - t0; if (age < 0) return;
  const s = age < .35 ? E.back(clamp(age / .28)) : 1, rot = -.07 + .16 * Math.exp(-age * 7) * Math.cos(age * 26);
  const lines = Array.isArray(o.text) ? o.text : String(o.text || 'NO\nYAWNING').split('\n');
  const red = o.color || '#e1262c';
  ctx.save(); ctx.translate(W / 2 + (o.dx ?? 40), (o.y ?? 250) + 6 * Math.sin(t * 2.2)); ctx.rotate(o.tilt ?? rot); ctx.scale(s, s);
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 10;
  ctx.beginPath(); ctx.roundRect(-250, -100, 500, 200, 26); ctx.fillStyle = o.bg || '#fbf6ea'; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.lineWidth = 14; ctx.strokeStyle = red; ctx.stroke();
  const hasIcon = o.icon !== false && o.icon !== 'none';
  if (hasIcon) {
    ctx.beginPath(); ctx.roundRect(-225, -75, 150, 150, 22); ctx.fillStyle = o.iconBg || '#f3c48a'; ctx.fill();
    drawIcon(ctx, o.icon || 'yawn', -150, 0, 92, t);
    if (o.slash !== false) { ctx.strokeStyle = red; ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-215, 65); ctx.lineTo(-85, -65); ctx.stroke(); }
  }
  ctx.fillStyle = red; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const cx = hasIcon ? 85 : 0, maxW = hasIcon ? 300 : 440;
  const n = lines.length; let sz = n === 1 ? 74 : n === 2 ? 60 : 44;
  ctx.font = `900 ${sz}px ${FONT_BLACK}`; const wmax = Math.max(...lines.map(l => ctx.measureText(l).width)); if (wmax > maxW) { sz *= maxW / wmax; ctx.font = `900 ${sz}px ${FONT_BLACK}`; }
  lines.forEach((l, i) => ctx.fillText(l, cx, (i - (n - 1) / 2) * sz * 1.08 + 4));
  ctx.restore();
}
// ---------- rubber stamp
export function drawStamp(ctx, W, H, t, t0, o = {}) {
  const age = t - t0; if (age < 0) return; const k = clamp(age / .1);
  const s = lerp(2.6, 1, E.in(k)), al = lerp(0, .95, clamp(k * 2)); const text = o.text || 'DENIED!'; const col = o.color || '#e0242b';
  ctx.save(); ctx.globalAlpha = al; ctx.translate(W / 2, H * (o.y ?? .43)); ctx.rotate(o.rot ?? -.18); ctx.scale(s, s);
  ctx.font = `900 74px ${FONT_BLACK}`; let tw = ctx.measureText(text).width; let sc = 1; if (tw > 520) { sc = 520 / tw; } ctx.scale(sc, sc); tw = Math.max(tw, 300);
  ctx.strokeStyle = col; ctx.lineWidth = 10; ctx.beginPath(); ctx.roundRect(-tw / 2 - 30, -62, tw + 60, 124, 14); ctx.stroke(); ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(-tw / 2 - 16, -48, tw + 32, 96, 8); ctx.stroke();
  ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 4);
  ctx.globalCompositeOperation = 'destination-out'; const r = rng(3); for (let i = 0; i < 70; i++) { ctx.beginPath(); ctx.arc(-tw / 2 - 30 + r() * (tw + 60), -62 + r() * 124, 1 + r() * 3, 0, 7); ctx.fill(); }
  ctx.restore();
}
// ---------- sparkles & comic burst (anchored to a screen point)
function star4(ctx, x, y, r, rot, fill) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.quadraticCurveTo(0, 0, Math.cos(a + Math.PI / 2) * r, Math.sin(a + Math.PI / 2) * r); } ctx.closePath(); ctx.fillStyle = fill; ctx.shadowColor = '#fff6b0'; ctx.shadowBlur = 18; ctx.fill(); ctx.restore(); }
export function drawSparkles(ctx, t, t0, p, scale = 1) { const age = t - t0; if (age < 0 || age > .6) return; const pts = [[-70, -40, 26], [80, -70, 20], [60, 50, 16], [-55, 70, 14], [0, -110, 18]]; pts.forEach(([dx, dy, r], i) => { const a = clamp((age - i * .04) / .45); if (a <= 0 || a >= 1) return; const s = Math.sin(a * Math.PI); star4(ctx, p.x + dx * scale * (1 + a * .3), p.y + dy * scale * (1 + a * .3), r * s * 1.4 * scale, a * 1.5, i % 2 ? '#fff' : '#fff2a0'); }); }
export function drawGlint(ctx, t, t0, p) { const age = t - t0; if (age < 0 || age > .35) return; const s = Math.sin(age / .35 * Math.PI); star4(ctx, p.x, p.y, 34 * s, age * 4, '#ffffff'); }
export function drawBurst(ctx, t, t0, p, scale = 1) { const age = t - t0; if (age < 0 || age > .2) return; const a = age / .2; ctx.save(); ctx.translate(p.x, p.y); ctx.scale(scale, scale); ctx.lineCap = 'round'; for (let i = 0; i < 9; i++) { const ang = i / 9 * Math.PI * 2 + .3; const r0 = 40 + a * 50, r1 = r0 + 34 * (1 - a); ctx.strokeStyle = '#000'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0); ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1); ctx.stroke(); ctx.strokeStyle = i % 2 ? '#fff' : '#ffe14d'; ctx.lineWidth = 5; ctx.stroke(); } ctx.restore(); }
// floating icon above a head: pops in, bobs, fades out
export function drawFloatIcon(ctx, t, t0, dur, p, name, size = 90) { const age = t - t0; if (age < 0 || age > dur) return; const s = E.back(clamp(age / .2)) * (1 - clamp((age - dur + .15) / .15)); ctx.save(); ctx.globalAlpha = clamp(1 - (age - dur + .15) / .15); drawIcon(ctx, name, p.x + 40, p.y - 40 - age * 14 + 4 * Math.sin(age * 6), size * s, t); ctx.restore(); }
// speech bubble
export function drawBubble(ctx, W, H, t, t0, dur, p, text, o = {}) {
  const age = t - t0; if (age < 0 || age > dur) return; const s = age < .18 ? E.back(age / .18) : 1 - clamp((age - dur + .12) / .12);
  ctx.save(); ctx.font = `800 ${o.size || 40}px ${FONT}`; const lines = String(text).split('\n'); const tw = Math.max(...lines.map(l => ctx.measureText(l).width)); const bw = Math.min(W * .8, tw + 60), bh = lines.length * (o.size || 40) * 1.15 + 40;
  let bx = clamp(p.x - bw / 2, 20, W - bw - 20), by = clamp(p.y - bh - 70, 40, H - bh - 40);
  ctx.translate(bx + bw / 2, by + bh); ctx.scale(s, s); ctx.translate(-bw / 2, -bh);
  ctx.fillStyle = o.bg || '#ffffff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 7; ctx.beginPath(); ctx.roundRect(0, 0, bw, bh, 28); ctx.fill(); ctx.stroke();
  const tx = clamp(p.x - bx, 30, bw - 30); ctx.beginPath(); ctx.moveTo(tx - 18, bh - 4); ctx.lineTo(tx + (p.x - (bx + tx)) * .4, bh + 40); ctx.lineTo(tx + 18, bh - 4); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillRect(tx - 15, bh - 10, 30, 10);
  ctx.fillStyle = o.color || '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; lines.forEach((l, i) => ctx.fillText(l, bw / 2, 20 + (o.size || 40) * 1.15 * (i + .5)));
  ctx.restore();
}
// title card / banner
export function drawTitle(ctx, W, H, t, t0, dur, o = {}) {
  const age = t - t0; if (age < 0 || age > dur) return; const lines = String(o.text || '').split('\n');
  const fin = clamp(age / .12), fout = 1 - clamp((age - dur + .12) / .12);
  if ((o.style || 'card') === 'card') {
    ctx.save(); ctx.globalAlpha = Math.min(fin, fout); ctx.fillStyle = o.bg || '#000'; ctx.fillRect(0, 0, W, H);
    const sc = lerp(1.15, 1, E.out(fin)); ctx.translate(W / 2, H / 2); ctx.scale(sc, sc); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let sz = o.size || 78; ctx.font = `900 ${sz}px ${FONT_BLACK}`; const mw = Math.max(...lines.map(l => ctx.measureText(l).width)); if (mw > W * .86) { sz *= W * .86 / mw; ctx.font = `900 ${sz}px ${FONT_BLACK}`; }
    ctx.fillStyle = o.color || '#ffffff'; lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * sz * 1.1)); ctx.restore();
  } else { // banner at top
    ctx.save(); const k = E.back(clamp(age / .2)) * fout; ctx.translate(W / 2, o.y ?? 170); ctx.scale(k, k); ctx.rotate(-.03);
    ctx.font = `900 ${o.size || 58}px ${FONT_BLACK}`; const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 60; const bh = lines.length * (o.size || 58) * 1.1 + 34;
    ctx.fillStyle = o.bg || '#ffdc1f'; ctx.strokeStyle = '#111'; ctx.lineWidth = 8; ctx.beginPath(); ctx.roundRect(-tw / 2, -bh / 2, tw, bh, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = o.color || '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * (o.size || 58) * 1.1 + 3)); ctx.restore();
  }
}
export function vignette(ctx, W, H, amt = .42) { if (!amt) return; const g = ctx.createRadialGradient(W / 2, H * .48, H * .28, W / 2, H * .5, H * .78); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${amt})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
export function flash(ctx, W, H, a, color = '#ffffff') { if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); ctx.restore(); }
export function progressBar(ctx, W, H, u, color = '#ffdc1f') { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(0, H - 8, W, 8); ctx.fillStyle = color; ctx.fillRect(0, H - 8, W * u, 8); }

// ---------- stickers: big glowing 2D graphics that pop over the scene (red X over a banned thing, A+ paper, emoji ball...)
// fx: { "sticker": "cross", "at": "banned", "pos": [0.5, 0.42], "size": 0.5, "glow": "#ff2020", "until": "end", "tilt": -8, "slam": false, "on": "hero" }
export const STICKERS = ['cross', 'check', 'skull', 'smiley', 'sad', 'angry', 'cool', 'shocked', 'heart', 'broken', 'money', 'coin', 'brain', 'clock', 'warning', 'lock', 'key', 'crown', 'bolt', 'fire', 'question', 'exclaim', 'eye', 'ghost', 'moon', 'sun', 'star', 'trophy', 'paper', 'phone', 'bomb', 'gift', 'house', 'drop', 'shield', 'potion', 'arrow', 'number', 'no', 'pizza', 'music', 'sparkles', 'target', 'calendar', 'chip'];
export const STICKER_SFX = { cross: 'buzzer', no: 'buzzer', check: 'ding', money: 'cash', coin: 'cash', trophy: 'sparkle', star: 'sparkle', sparkles: 'sparkle', skull: 'boom_low', bomb: 'boom_low', warning: 'alert', exclaim: 'alert', question: 'boop', heart: 'pop_small', broken: 'boom_low', bolt: 'zap', fire: 'whoosh', clock: 'tick', ghost: 'whoosh_long', music: 'pop_small' };
const GLOW = { cross: '#ff1a1a', no: '#ff1a1a', check: '#1aff5a', skull: '#ff2a2a', smiley: '#ffe14d', sad: '#4da6ff', angry: '#ff3a1a', cool: '#ffe14d', shocked: '#ffe14d', heart: '#ff3b6b', broken: '#ff3b6b', money: '#3cff7a', coin: '#ffd21f', brain: '#ff8fd0', clock: '#7fdcff', warning: '#ffd21f', lock: '#ffd21f', key: '#ffd21f', crown: '#ffd21f', bolt: '#ffe14d', fire: '#ff7a1a', question: '#ffd21f', exclaim: '#ff3b30', eye: '#7fdcff', ghost: '#cfe6ff', moon: '#cfe0ff', sun: '#ffcf3a', star: '#ffd21f', trophy: '#ffd21f', paper: '#ffffff', phone: '#4da6ff', bomb: '#ff7a1a', gift: '#ff5fa2', house: '#ffffff', drop: '#4dc3ff', shield: '#4da6ff', potion: '#b27cff', arrow: '#ffd21f', number: '#ffffff', pizza: '#ffb43a', music: '#b27cff', sparkles: '#fff3a0', target: '#ff3b30', calendar: '#ff3b30', chip: '#3fe0ff' };
function stickerShape(ctx, name, o, t) {
  const W8 = '#ffffff', K = '#1a1a1a';
  const fillStroke = (fill, lw = 16, stroke = W8) => { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); ctx.fillStyle = fill; ctx.fill(); };
  const grad = (c1, c2, r = 100) => { const g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
  const ball = (c1, c2) => { ctx.beginPath(); ctx.arc(0, 0, 96, 0, 7); fillStroke(grad(c1, c2), 14); ctx.save(); ctx.globalAlpha = .35; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-30, -50, 40, 22, -.5, 0, 7); ctx.fill(); ctx.restore(); };
  const faceEyes = (type = 'dot') => { ctx.fillStyle = K; ctx.strokeStyle = K; ctx.lineWidth = 10; ctx.lineCap = 'round'; for (const s of [-1, 1]) { ctx.beginPath(); if (type === 'dot') { ctx.ellipse(s * 32, -18, 11, 18, 0, 0, 7); ctx.fill(); } else if (type === 'wide') { ctx.fillStyle = '#fff'; ctx.ellipse(s * 32, -18, 22, 26, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = K; ctx.beginPath(); ctx.arc(s * 32, -16, 7, 0, 7); ctx.fill(); } else if (type === 'angry') { ctx.ellipse(s * 32, -14, 11, 15, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(s * 52, -52); ctx.lineTo(s * 14, -36); ctx.stroke(); } else if (type === 'sad') { ctx.ellipse(s * 32, -14, 11, 16, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(s * 52, -40); ctx.lineTo(s * 16, -52); ctx.stroke(); } } };
  const txt = (str, size, fill, y = 0, font = "'Sticker'", stroke = K, lw = 12) => { ctx.font = `400 ${size}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(str, 0, y); ctx.fillStyle = fill; ctx.fillText(str, 0, y); };
  switch (name) {
    case 'cross': case 'no': { if (name === 'no') { ctx.beginPath(); ctx.arc(0, 0, 92, 0, 7); ctx.lineWidth = 34; ctx.strokeStyle = W8; ctx.stroke(); ctx.lineWidth = 22; ctx.strokeStyle = '#e8141a'; ctx.stroke(); ctx.beginPath(); ctx.moveTo(-62, -62); ctx.lineTo(62, 62); ctx.lineWidth = 34; ctx.strokeStyle = W8; ctx.stroke(); ctx.lineWidth = 22; ctx.strokeStyle = '#e8141a'; ctx.stroke(); break; } ctx.beginPath(); const a = 34, L = 100; ctx.moveTo(-L, -L + a); ctx.lineTo(-L + a, -L); ctx.lineTo(0, -a); ctx.lineTo(L - a, -L); ctx.lineTo(L, -L + a); ctx.lineTo(a, 0); ctx.lineTo(L, L - a); ctx.lineTo(L - a, L); ctx.lineTo(0, a); ctx.lineTo(-L + a, L); ctx.lineTo(-L, L - a); ctx.lineTo(-a, 0); ctx.closePath(); fillStroke(grad('#ff4a3a', '#d0060f'), 12); break; }
    case 'check': { ctx.beginPath(); ctx.moveTo(-96, 4); ctx.lineTo(-60, -32); ctx.lineTo(-24, 6); ctx.lineTo(62, -82); ctx.lineTo(98, -46); ctx.lineTo(-24, 76); ctx.closePath(); fillStroke(grad('#4dff7a', '#12b53e'), 12); break; }
    case 'skull': { ctx.beginPath(); ctx.arc(0, -16, 86, Math.PI * .8, Math.PI * 2.2); ctx.lineTo(44, 64); ctx.lineTo(44, 92); ctx.lineTo(-44, 92); ctx.lineTo(-44, 64); ctx.closePath(); fillStroke(grad(o.color || '#ff5a4a', o.color2 || '#c41010'), 12); ctx.fillStyle = 'rgba(0,0,0,.55)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 34, -6, 24, 28, 0, 0, 7); ctx.fill(); } ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(-12, 48); ctx.lineTo(12, 48); ctx.fill(); for (let i = -1; i <= 1; i++) ctx.fillRect(i * 22 - 4, 66, 8, 22); break; }
    case 'smiley': case 'sad': case 'angry': case 'cool': case 'shocked': {
      const C = { smiley: ['#ffe95a', '#f2b90f'], sad: ['#8fd0ff', '#2f86e8'], angry: ['#ff7a5a', '#d8241a'], cool: ['#ffe95a', '#f2b90f'], shocked: ['#ffe95a', '#f2b90f'] }[name]; ball(o.color || C[0], o.color2 || C[1]);
      if (name === 'smiley') { faceEyes('dot'); ctx.beginPath(); ctx.arc(0, 8, 52, .15 * Math.PI, .85 * Math.PI); ctx.lineWidth = 12; ctx.strokeStyle = K; ctx.stroke(); }
      if (name === 'sad') { faceEyes('sad'); ctx.beginPath(); ctx.arc(0, 70, 40, 1.2 * Math.PI, 1.8 * Math.PI); ctx.lineWidth = 12; ctx.strokeStyle = K; ctx.stroke(); ctx.fillStyle = '#bfe6ff'; ctx.beginPath(); ctx.ellipse(-34, 18, 9, 22, 0, 0, 7); ctx.fill(); }
      if (name === 'angry') { faceEyes('angry'); ctx.beginPath(); ctx.arc(0, 70, 38, 1.2 * Math.PI, 1.8 * Math.PI); ctx.lineWidth = 12; ctx.strokeStyle = K; ctx.stroke(); }
      if (name === 'cool') { ctx.fillStyle = K; ctx.beginPath(); ctx.roundRect(-78, -40, 70, 40, [6, 6, 22, 22]); ctx.roundRect(8, -40, 70, 40, [6, 6, 22, 22]); ctx.fill(); ctx.fillRect(-20, -36, 40, 10); ctx.beginPath(); ctx.moveTo(-36, 34); ctx.quadraticCurveTo(10, 56, 46, 24); ctx.lineWidth = 12; ctx.strokeStyle = K; ctx.stroke(); }
      if (name === 'shocked') { faceEyes('wide'); ctx.fillStyle = K; ctx.beginPath(); ctx.ellipse(0, 44, 20, 28, 0, 0, 7); ctx.fill(); }
      break; }
    case 'heart': case 'broken': { ctx.beginPath(); ctx.moveTo(0, 90); ctx.bezierCurveTo(-150, -10, -80, -120, 0, -48); ctx.bezierCurveTo(80, -120, 150, -10, 0, 90); fillStroke(grad('#ff6b8a', '#e0103a'), 14); if (name === 'broken') { ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(-16, -10); ctx.lineTo(14, 16); ctx.lineTo(-10, 50); ctx.lineTo(0, 88); ctx.lineWidth = 12; ctx.strokeStyle = W8; ctx.stroke(); } break; }
    case 'money': { for (let i = 2; i >= 0; i--) { ctx.save(); ctx.translate(i * 10, -i * 10); ctx.rotate(-.12); ctx.beginPath(); ctx.roundRect(-100, -56, 200, 112, 12); fillStroke(grad('#7cf08a', '#2fa64a'), 10); ctx.beginPath(); ctx.arc(0, 0, 34, 0, 7); ctx.fillStyle = '#c8ffd0'; ctx.fill(); txt('$', 54, '#1f7a34', 2, "'Caption'", '#c8ffd0', 0); ctx.restore(); } break; }
    case 'coin': { ctx.beginPath(); ctx.arc(0, 0, 92, 0, 7); fillStroke(grad('#ffe36a', '#e09a0a'), 12); ctx.beginPath(); ctx.arc(0, 0, 66, 0, 7); ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(160,90,0,.5)'; ctx.stroke(); txt(o.text || '$', 90, '#fff6c0', 4, "'Sticker'", '#a86a00', 10); break; }
    case 'brain': { ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = Math.PI + i / 8 * Math.PI; ctx.arc(Math.cos(a) * 62, Math.sin(a) * 46 + 6, 36, a - 1.2, a + 1.2); } ctx.lineTo(80, 40); ctx.quadraticCurveTo(0, 90, -80, 40); ctx.closePath(); fillStroke(grad('#ffb3dc', '#e8679e'), 12); ctx.strokeStyle = 'rgba(150,30,80,.55)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, -60); ctx.bezierCurveTo(-14, -20, 14, 10, 0, 60); ctx.moveTo(-50, -30); ctx.quadraticCurveTo(-20, -10, -46, 20); ctx.moveTo(50, -30); ctx.quadraticCurveTo(20, -10, 46, 20); ctx.stroke(); break; }
    case 'clock': { ctx.beginPath(); ctx.arc(0, 0, 92, 0, 7); fillStroke(grad('#ffffff', '#d8e4f0'), 14, '#2a8fe8'); ctx.strokeStyle = K; ctx.lineWidth = 10; ctx.lineCap = 'round'; const a = t * 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(a) * 60, -Math.cos(a) * 60); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(a / 12) * 40, -Math.cos(a / 12) * 40); ctx.stroke(); for (let i = 0; i < 12; i++) { const b = i / 12 * Math.PI * 2; ctx.fillStyle = K; ctx.beginPath(); ctx.arc(Math.sin(b) * 76, -Math.cos(b) * 76, 5, 0, 7); ctx.fill(); } break; }
    case 'warning': { ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(104, 84); ctx.lineTo(-104, 84); ctx.closePath(); fillStroke(grad('#ffe14d', '#f2a10f'), 16, K); txt('!', 120, K, 18, "'Sticker'", '#ffe14d', 0); break; }
    case 'exclaim': txt('!', 230, '#ff3b30', 0, "'Sticker'", W8, 18); break;
    case 'question': txt('?', 230, '#ffd21f', 0, "'Sticker'", K, 18); break;
    case 'lock': { ctx.beginPath(); ctx.arc(0, -30, 50, Math.PI, 0); ctx.lineWidth = 34; ctx.strokeStyle = W8; ctx.stroke(); ctx.lineWidth = 20; ctx.strokeStyle = '#9aa4b0'; ctx.stroke(); ctx.beginPath(); ctx.roundRect(-80, -30, 160, 120, 18); fillStroke(grad('#ffe14d', '#e0a00a'), 12); ctx.fillStyle = K; ctx.beginPath(); ctx.arc(0, 20, 14, 0, 7); ctx.fill(); ctx.fillRect(-6, 20, 12, 36); break; }
    case 'key': { ctx.beginPath(); ctx.arc(-50, 0, 44, 0, 7); ctx.rect(-10, -14, 110, 28); ctx.rect(60, 14, 16, 26); ctx.rect(84, 14, 16, 18); fillStroke(grad('#ffe14d', '#e0a00a'), 12); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(-50, 0, 16, 0, 7); ctx.fill(); break; }
    case 'crown': { ctx.beginPath(); ctx.moveTo(-96, 60); ctx.lineTo(-104, -60); ctx.lineTo(-50, -10); ctx.lineTo(0, -80); ctx.lineTo(50, -10); ctx.lineTo(104, -60); ctx.lineTo(96, 60); ctx.closePath(); fillStroke(grad('#ffe36a', '#e09a0a'), 12); for (const [x, c] of [[-50, '#e8352e'], [0, '#2b7bf0'], [50, '#1fbf6a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, 30, 13, 0, 7); ctx.fill(); } break; }
    case 'bolt': { ctx.beginPath(); ctx.moveTo(20, -100); ctx.lineTo(-64, 14); ctx.lineTo(-6, 14); ctx.lineTo(-24, 100); ctx.lineTo(66, -20); ctx.lineTo(6, -20); ctx.closePath(); fillStroke(grad('#fff36a', '#ffb20f'), 12); break; }
    case 'fire': { const f = 1 + .05 * Math.sin(t * 20); ctx.scale(1, f); ctx.beginPath(); ctx.moveTo(0, 96); ctx.bezierCurveTo(-110, 90, -96, -20, -26, -100); ctx.bezierCurveTo(-20, -40, 20, -46, 30, -80); ctx.bezierCurveTo(110, -10, 100, 90, 0, 96); fillStroke(grad('#ffb33a', '#ff3a0a'), 12); ctx.beginPath(); ctx.moveTo(0, 88); ctx.bezierCurveTo(-46, 84, -40, 24, 0, -10); ctx.bezierCurveTo(40, 26, 46, 84, 0, 88); ctx.fillStyle = '#ffe14d'; ctx.fill(); break; }
    case 'eye': { ctx.beginPath(); ctx.moveTo(-104, 0); ctx.quadraticCurveTo(0, -96, 104, 0); ctx.quadraticCurveTo(0, 96, -104, 0); fillStroke('#ffffff', 14, K); ctx.beginPath(); ctx.arc(0, 0, 42, 0, 7); ctx.fillStyle = o.color || '#2a8fe8'; ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, 20, 0, 7); ctx.fillStyle = K; ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-12, -12, 8, 0, 7); ctx.fill(); break; }
    case 'ghost': { ctx.beginPath(); ctx.moveTo(-80, 90); ctx.lineTo(-80, -10); ctx.arc(0, -10, 80, Math.PI, 0); ctx.lineTo(80, 90); for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(60 - i * 40, 60, 40 - i * 40, 90); ctx.closePath(); fillStroke('#f4f8ff', 12, '#9ac8ff'); faceEyes('dot'); ctx.fillStyle = K; ctx.beginPath(); ctx.ellipse(0, 30, 14, 18, 0, 0, 7); ctx.fill(); break; }
    case 'moon': { ctx.beginPath(); ctx.arc(0, 0, 90, .6, Math.PI * 2 - .6, false); ctx.arc(46, -24, 70, Math.PI * 2 - .9, .9, true); ctx.closePath(); fillStroke(grad('#fff6c0', '#f2d25a'), 12); break; }
    case 'sun': { ctx.save(); ctx.rotate(t * .8); for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(-14, -70); ctx.lineTo(0, -108); ctx.lineTo(14, -70); ctx.fillStyle = '#ffb20f'; ctx.fill(); } ctx.restore(); ctx.beginPath(); ctx.arc(0, 0, 66, 0, 7); fillStroke(grad('#fff36a', '#ffb20f'), 10); break; }
    case 'star': { ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 44 : 104, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); fillStroke(grad('#fff36a', '#ffb20f'), 12); break; }
    case 'sparkles': { const st4 = (x, y, r) => { ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.quadraticCurveTo(x, y, x + Math.cos(a + Math.PI / 2) * r, y + Math.sin(a + Math.PI / 2) * r); } ctx.closePath(); fillStroke('#fff6a0', 6); }; st4(-20, 10, 80 + 8 * Math.sin(t * 8)); st4(60, -60, 40); st4(64, 60, 28); break; }
    case 'trophy': { ctx.beginPath(); ctx.moveTo(-70, -90); ctx.lineTo(70, -90); ctx.quadraticCurveTo(70, 10, 0, 30); ctx.quadraticCurveTo(-70, 10, -70, -90); fillStroke(grad('#ffe36a', '#e09a0a'), 12); ctx.beginPath(); ctx.rect(-14, 28, 28, 34); ctx.roundRect(-60, 60, 120, 32, 8); fillStroke('#a86a00', 10); for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 78, -54, 26, s > 0 ? -1.6 : 1.6 - Math.PI, s > 0 ? 1.6 : -1.6 - Math.PI, s < 0); ctx.lineWidth = 12; ctx.strokeStyle = '#e0a00a'; ctx.stroke(); } break; }
    case 'paper': { ctx.rotate(.08); ctx.beginPath(); ctx.roundRect(-78, -100, 156, 200, 8); fillStroke('#fff6f6', 10, '#ffd0d0'); ctx.strokeStyle = 'rgba(80,120,200,.4)'; ctx.lineWidth = 4; for (let y = -40; y < 90; y += 22) { ctx.beginPath(); ctx.moveTo(-60, y); ctx.lineTo(60, y); ctx.stroke(); } ctx.strokeStyle = '#ff6b6b'; ctx.beginPath(); ctx.moveTo(-50, -100); ctx.lineTo(-50, 100); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, -52, 46, 32, -.2, 0, 7); ctx.lineWidth = 7; ctx.strokeStyle = '#e8141a'; ctx.stroke(); txt(o.text || 'A+', 54, '#e8141a', -52, "'Sticker'", '#fff6f6', 0); break; }
    case 'calendar': { ctx.beginPath(); ctx.roundRect(-90, -80, 180, 170, 16); fillStroke('#ffffff', 12, K); ctx.fillStyle = '#e8352e'; ctx.fillRect(-84, -74, 168, 44); txt(o.text || '13', 84, K, 24, "'Sticker'", '#fff', 0); break; }
    case 'phone': { ctx.beginPath(); ctx.roundRect(-58, -104, 116, 208, 18); fillStroke('#222', 12); ctx.fillStyle = grad('#5ab8ff', '#2a5fe8'); ctx.fillRect(-46, -86, 92, 160); break; }
    case 'bomb': { ctx.beginPath(); ctx.arc(-8, 16, 80, 0, 7); fillStroke(grad('#4a4a52', '#16161a'), 12); ctx.fillStyle = '#6a6a72'; ctx.fillRect(28, -78, 34, 30); ctx.strokeStyle = '#c8a06a'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(46, -78); ctx.quadraticCurveTo(66, -110, 90, -96); ctx.stroke(); ctx.fillStyle = '#ffd21f'; ctx.beginPath(); ctx.arc(92, -98, 12 + 4 * Math.sin(t * 30), 0, 7); ctx.fill(); break; }
    case 'gift': { ctx.beginPath(); ctx.roundRect(-84, -40, 168, 128, 10); fillStroke(grad('#ff7eb6', '#e0306e'), 12); ctx.fillStyle = '#ffd21f'; ctx.fillRect(-16, -40, 32, 128); ctx.beginPath(); ctx.roundRect(-96, -70, 192, 40, 8); fillStroke(grad('#ff7eb6', '#e0306e'), 10); for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 30, -86, 30, 18, s * .5, 0, 7); fillStroke('#ffd21f', 8); } break; }
    case 'house': { ctx.beginPath(); ctx.moveTo(0, -100); ctx.lineTo(100, -10); ctx.lineTo(76, -10); ctx.lineTo(76, 90); ctx.lineTo(-76, 90); ctx.lineTo(-76, -10); ctx.lineTo(-100, -10); ctx.closePath(); fillStroke(grad('#ffffff', '#d8e4f0'), 12, K); ctx.fillStyle = '#b8322a'; ctx.fillRect(-20, 30, 40, 60); break; }
    case 'drop': { ctx.beginPath(); ctx.moveTo(0, -100); ctx.quadraticCurveTo(84, 20, 0, 96); ctx.quadraticCurveTo(-84, 20, 0, -100); fillStroke(grad('#8fdcff', '#1f86e8'), 12); break; }
    case 'shield': { ctx.beginPath(); ctx.moveTo(0, -100); ctx.lineTo(86, -66); ctx.quadraticCurveTo(86, 50, 0, 100); ctx.quadraticCurveTo(-86, 50, -86, -66); ctx.closePath(); fillStroke(grad('#8fc8ff', '#2a5fe8'), 12); ctx.fillStyle = '#fff'; ctx.fillRect(-10, -60, 20, 110); ctx.fillRect(-50, -20, 100, 20); break; }
    case 'potion': { ctx.beginPath(); ctx.rect(-22, -96, 44, 44); ctx.moveTo(-22, -52); ctx.quadraticCurveTo(-96, 0, -70, 60); ctx.quadraticCurveTo(0, 110, 70, 60); ctx.quadraticCurveTo(96, 0, 22, -52); fillStroke(grad('#d8a8ff', '#8a3af0'), 12); break; }
    case 'arrow': { ctx.rotate((o.dir ?? 90) * Math.PI / 180 - Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -100); ctx.lineTo(80, -10); ctx.lineTo(30, -10); ctx.lineTo(30, 96); ctx.lineTo(-30, 96); ctx.lineTo(-30, -10); ctx.lineTo(-80, -10); ctx.closePath(); fillStroke(grad('#ffe14d', '#f2a10f'), 12, K); break; }
    case 'number': txt(String(o.text ?? '1'), 200, o.color || '#ffffff', 6, "'Sticker'", K, 20); break;
    case 'pizza': { ctx.beginPath(); ctx.moveTo(0, 100); ctx.lineTo(-86, -70); ctx.quadraticCurveTo(0, -110, 86, -70); ctx.closePath(); fillStroke(grad('#ffd27a', '#f2a13a'), 12); for (const [x, y] of [[-20, -50], [30, -40], [0, 10], [-30, -10]]) { ctx.fillStyle = '#d8241a'; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill(); } break; }
    case 'music': { ctx.beginPath(); ctx.ellipse(-46, 60, 36, 26, -.4, 0, 7); ctx.ellipse(54, 40, 36, 26, -.4, 0, 7); fillStroke(grad('#d8a8ff', '#8a3af0'), 10); ctx.fillStyle = '#8a3af0'; ctx.fillRect(-16, -80, 14, 140); ctx.fillRect(84, -100, 14, 140); ctx.beginPath(); ctx.moveTo(-16, -80); ctx.lineTo(98, -100); ctx.lineTo(98, -70); ctx.lineTo(-16, -50); ctx.fill(); break; }
    case 'target': { for (const [r, c] of [[96, '#e8141a'], [70, '#ffffff'], [44, '#e8141a'], [18, '#ffffff']]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = c; ctx.fill(); } ctx.beginPath(); ctx.arc(0, 0, 96, 0, 7); ctx.lineWidth = 10; ctx.strokeStyle = W8; ctx.stroke(); break; }
    case 'chip': { ctx.beginPath(); ctx.roundRect(-70, -70, 140, 140, 14); fillStroke(grad('#3a4a5a', '#1a222a'), 12, '#3fe0ff'); ctx.strokeStyle = '#3fe0ff'; ctx.lineWidth = 8; for (let i = -2; i <= 2; i++) { for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(i * 26, s * 70); ctx.lineTo(i * 26, s * 96); ctx.moveTo(s * 70, i * 26); ctx.lineTo(s * 96, i * 26); ctx.stroke(); } } ctx.beginPath(); ctx.roundRect(-34, -34, 68, 68, 8); ctx.stroke(); break; }
    default: txt(String(name), 120, '#ffffff', 0, "'Sticker'", K, 16);
  }
}
export function drawSticker(ctx, W, H, t, t0, t1, o, anchor) {
  const age = t - t0; if (age < 0 || t > t1) return;
  const name = o.sticker; const size = (o.size ?? .42) * W; const outA = clamp((t1 - t) / .14);
  let s; if (o.slam) s = age < .12 ? lerp(2.4, 1, E.in(age / .12)) : 1 + .06 * Math.exp(-(age - .12) * 12) * Math.sin((age - .12) * 40); else s = age < .24 ? E.back(clamp(age / .24)) : 1;
  s *= outA < 1 ? E.out(outA) : 1;
  const bob = Math.sin((t - t0) * 2.4) * .012 * H * (o.bob ?? 1); const wob = (o.tilt ?? 0) * Math.PI / 180 + .06 * Math.exp(-age * 5) * Math.sin(age * 22);
  const x = anchor ? anchor.x : (o.pos?.[0] ?? .5) * W, y = (anchor ? anchor.y : (o.pos?.[1] ?? .4) * H) + bob;
  ctx.save(); ctx.translate(x, y); ctx.rotate(wob); ctx.scale(s * size / 200, s * size / 200); ctx.globalAlpha = o.opacity ?? 1;
  // glow: draw the shape twice with a colored shadow, then crisp on top
  const glow = o.glow || GLOW[name] || '#ffffff';
  if (o.glow !== false) { ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 60; stickerShape(ctx, name, o, t); ctx.restore(); ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 24; stickerShape(ctx, name, o, t); ctx.restore(); }
  stickerShape(ctx, name, o, t);
  ctx.restore();
}
// ---------- pop word: a big glowing word in the scene ("SKY", "RULE #1", "100 YEARS LATER")
export function drawPopWord(ctx, W, H, t, t0, t1, o) {
  const age = t - t0; if (age < 0 || t > t1) return; const outA = clamp((t1 - t) / .12);
  const s = (age < .2 ? E.back(clamp(age / .2)) : 1) * (outA < 1 ? E.out(outA) : 1);
  const lines = String(o.pop).split('\n'); const size = (o.size ?? .16) * W; const col = o.color || '#ffffff';
  ctx.save(); ctx.translate((o.pos?.[0] ?? .5) * W, (o.pos?.[1] ?? .33) * H + Math.sin(age * 2.2) * 4); ctx.rotate((o.tilt ?? -3) * Math.PI / 180); ctx.scale(s, s);
  ctx.font = `400 ${size}px 'Sticker'`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const mw = Math.max(...lines.map(l => ctx.measureText(l).width)); if (mw > W * .9) { const k = W * .9 / mw; ctx.scale(k, k); }
  lines.forEach((l, i) => { const y = (i - (lines.length - 1) / 2) * size * 1.02;
    ctx.shadowColor = o.glow || col; ctx.shadowBlur = 40; ctx.lineWidth = size * .16; ctx.strokeStyle = o.stroke || '#111'; ctx.strokeText(l, 0, y); ctx.shadowBlur = 0;
    const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(.35, col); g.addColorStop(1, col); ctx.fillStyle = o.flat ? col : g; ctx.fillText(l, 0, y); });
  ctx.restore();
}
