// Face system: a face = eyes + brows + mouth + extras, drawn on a canvas decal that wraps the head.
// Two drawing styles share the same expression names:
//   "classic" — Roblox-like solid oval eyes with a shine, bold strokes
//   "googly"  — big white eyes with outlines and small moving pupils (storytime-short look)
// Expressions are named presets. Blinking, talking and eye glances swap single parts at render time.
import * as THREE from 'three';
import { canvasTex } from './util.js';

export const FW = 512, FH = 320; // decal canvas

export const EXPRESSIONS = {
  smile: { eyes: 'dot', brows: 'none', mouth: 'smile' },
  calm: { eyes: 'dot', brows: 'soft', mouth: 'small' },
  grin: { eyes: 'dot', brows: 'up', mouth: 'grin' },
  happy: { eyes: 'closed', brows: 'up', mouth: 'grin' },
  laugh: { eyes: 'closed', brows: 'up', mouth: 'laugh' },
  smirk: { eyes: 'half', brows: 'one', mouth: 'smirk' },
  surprised: { eyes: 'wide', brows: 'up', mouth: 'o' },
  shock: { eyes: 'wide', brows: 'high', mouth: 'bigO' },
  scared: { eyes: 'wide', brows: 'sad', mouth: 'wavy', extras: ['sweat'] },
  terrified: { eyes: 'tiny', brows: 'sad', mouth: 'scream', extras: ['sweat', 'pale'] },
  sad: { eyes: 'dot', brows: 'sad', mouth: 'frown', look: 'down' },
  cry: { eyes: 'cry', brows: 'sad', mouth: 'sadOpen', extras: ['tears'] },
  sob: { eyes: 'shut', brows: 'sad', mouth: 'sadOpen', extras: ['tears'] },
  angry: { eyes: 'dot', brows: 'angry', mouth: 'frown' },
  furious: { eyes: 'squeeze', brows: 'angry', mouth: 'teeth', extras: ['vein'], tint: '#e8432f' },
  determined: { eyes: 'half', brows: 'angry', mouth: 'flat' },
  worried: { eyes: 'dot', brows: 'sad', mouth: 'wavySmall' },
  thinking: { eyes: 'dot', brows: 'one', mouth: 'side', look: 'up' },
  confused: { eyes: 'dot', brows: 'one', mouth: 'wavySmall', look: 'side' },
  sleepy: { eyes: 'half', brows: 'none', mouth: 'flat' },
  asleep: { eyes: 'shut', brows: 'none', mouth: 'o' },
  yawn: { eyes: 'shut', brows: 'up', mouth: 'yawn' },
  strain: { eyes: 'squeeze', brows: 'angry', mouth: 'teeth', extras: ['sweat'], tint: '#e8432f' },
  sus: { eyes: 'half', brows: 'flat', mouth: 'flat', look: 'side' },
  love: { eyes: 'heart', brows: 'up', mouth: 'smile', extras: ['blush'] },
  dead: { eyes: 'x', brows: 'none', mouth: 'wavy' },
  wink: { eyes: 'wink', brows: 'one', mouth: 'grin' },
  nervous: { eyes: 'dot', brows: 'sad', mouth: 'teethSmile', extras: ['sweat'] },
  blank: { eyes: 'tiny', brows: 'none', mouth: 'flat' },
  empty: { eyes: 'void', brows: 'none', mouth: 'flat' },
  evil: { eyes: 'half', brows: 'angry', mouth: 'evilGrin' },
  cool: { eyes: 'dot', brows: 'none', mouth: 'smirk', extras: ['shades'] },
  disgust: { eyes: 'half', brows: 'angry', mouth: 'tongue' },
  proud: { eyes: 'closed', brows: 'up', mouth: 'smile', extras: ['blush'] },
  embarrassed: { eyes: 'closed', brows: 'sad', mouth: 'teethSmile', extras: ['blush', 'sweat'] },
  dizzy: { eyes: 'spiral', brows: 'none', mouth: 'wavy' },
  cringe: { eyes: 'squeeze', brows: 'sad', mouth: 'teeth' },
  talk: { eyes: 'dot', brows: 'none', mouth: 'open' },
  glow: { eyes: 'glow', brows: 'none', mouth: 'flat' },
  robot: { eyes: 'visor', brows: 'none', mouth: 'grill' },
};
export const EXPRESSION_NAMES = Object.keys(EXPRESSIONS);

const BLK = '#151515';
const LOOK = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1], side: [1, .1], center: [0, 0] };
function eyes(g, type, side, st, look) {
  const googly = st === 'googly'; const x = FW / 2 + side * (googly ? 70 : 74), y = googly ? 124 : 128;
  const [lx, ly] = LOOK[look] || [0, 0];
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = BLK; g.fillStyle = BLK;
  const white = (rx, ry, lw = 7) => { g.fillStyle = '#ffffff'; g.lineWidth = lw; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.stroke(); };
  const pupil = (r, ox = 0, oy = 0) => { g.fillStyle = BLK; g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill(); };
  const dot = (rx = 15, ry = 24) => {
    if (googly) { white(33, 37); pupil(11.5, lx * 13, ly * 13 + 3); return; }
    g.fillStyle = BLK; g.beginPath(); g.ellipse(x + lx * 5, y + ly * 4, rx, ry, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + lx * 5 - 5, y + ly * 4 - 9, 5, 6.5, 0, 0, 7); g.fill();
  };
  const arc = (lw = 11) => { g.lineWidth = lw; g.beginPath(); g.arc(x, y + 10, 21, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); };
  switch (type) {
    case 'dot': dot(); break;
    case 'tiny': if (googly) { white(34, 38); pupil(5); } else { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); } break;
    case 'closed': arc(); break;
    case 'shut': g.lineWidth = 10; g.beginPath(); g.moveTo(x - 22, y + 4); g.quadraticCurveTo(x, y + 14, x + 22, y + 4); g.stroke(); break;
    case 'half': if (googly) { white(33, 30); pupil(11, lx * 10, 6); g.fillStyle = '#00000000'; g.lineWidth = 8; g.beginPath(); g.moveTo(x - 34, y - 6); g.lineTo(x + 34, y - 6); g.stroke(); } else { dot(15, 18); g.lineWidth = 9; g.beginPath(); g.moveTo(x - 22, y - 8); g.lineTo(x + 22, y - 8); g.stroke(); } break;
    case 'wide': white(googly ? 38 : 30, googly ? 42 : 34, 8); pupil(googly ? 7 : 9, lx * 8, 4 + ly * 8); break;
    case 'side': white(28, 22); pupil(10, 14, 2); break;
    case 'squeeze': g.lineWidth = 11; g.beginPath(); g.moveTo(x - side * 22, y - 16); g.lineTo(x + side * 18, y); g.lineTo(x - side * 22, y + 16); g.stroke(); break;
    case 'x': g.lineWidth = 10; g.beginPath(); g.moveTo(x - 17, y - 17); g.lineTo(x + 17, y + 17); g.moveTo(x + 17, y - 17); g.lineTo(x - 17, y + 17); g.stroke(); break;
    case 'heart': g.fillStyle = '#ff3b6b'; g.beginPath(); g.moveTo(x, y + 24); g.bezierCurveTo(x - 42, y - 4, x - 18, y - 36, x, y - 12); g.bezierCurveTo(x + 18, y - 36, x + 42, y - 4, x, y + 24); g.fill(); break;
    case 'cry': if (googly) { white(33, 37); pupil(11, 0, 8); } else dot(14, 20); g.fillStyle = 'rgba(124,198,255,.9)'; g.beginPath(); g.ellipse(x, y + 26, 22, 9, 0, 0, Math.PI); g.fill(); break;
    case 'wink': if (side < 0) dot(); else arc(); break;
    case 'spiral': g.lineWidth = 6; g.beginPath(); for (let a = 0; a < Math.PI * 6; a += .2) { const r = 2 + a * 2.2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); break;
    case 'void': g.fillStyle = '#0b0b0b'; g.beginPath(); g.ellipse(x, y, 22, 26, 0, 0, 7); g.fill(); break;
    case 'glow': { const gr = g.createRadialGradient(x, y, 2, x, y, 34); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.35, '#7ff6ff'); gr.addColorStop(1, 'rgba(60,200,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); break; }
    case 'visor': if (side < 0) { g.fillStyle = '#16e0ff'; g.beginPath(); g.roundRect(FW / 2 - 120, y - 16, 240, 32, 16); g.fill(); } break;
    default: dot();
  }
}
function brows(g, type, st) {
  if (type === 'none') return;
  const googly = st === 'googly';
  g.strokeStyle = BLK; g.lineWidth = googly ? 9 : 10; g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const x = FW / 2 + s * (googly ? 70 : 74), y = googly ? 66 : 72; g.beginPath();
    if (type === 'up') { g.moveTo(x - 22, y + 2); g.quadraticCurveTo(x, y - 14, x + 22, y + 2); }
    else if (type === 'high') { g.moveTo(x - 22, y - 6); g.quadraticCurveTo(x, y - 24, x + 22, y - 6); }
    else if (type === 'soft') { g.moveTo(x - 20, y + 4); g.quadraticCurveTo(x, y - 4, x + 20, y + 4); }
    else if (type === 'angry') { g.moveTo(x - s * 28, y - 10); g.lineTo(x + s * 20, y + 12); }
    else if (type === 'sad') { g.moveTo(x - s * 28, y + 10); g.lineTo(x + s * 20, y - 8); }
    else if (type === 'flat') { g.moveTo(x - 22, y + 4); g.lineTo(x + 22, y + 4); }
    else if (type === 'one') { if (s < 0) { g.moveTo(x - 22, y + 6); g.lineTo(x + 22, y + 6); } else { g.moveTo(x - 22, y + 2); g.quadraticCurveTo(x, y - 16, x + 22, y - 4); } }
    g.stroke();
  }
}
function mouth(g, type, st) {
  const googly = st === 'googly'; const x = FW / 2, y = googly ? 222 : 228; g.strokeStyle = BLK; g.fillStyle = BLK; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = googly ? 8 : 11;
  const openShape = (w, top, bot, tongue = true) => { g.fillStyle = BLK; g.beginPath(); g.moveTo(x - w, y + top); g.quadraticCurveTo(x, y + top + 4, x + w, y + top); g.quadraticCurveTo(x + w * .9, y + bot, x, y + bot); g.quadraticCurveTo(x - w * .9, y + bot, x - w, y + top); g.fill(); g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(x - w, y + top - 2, w * 2, 9); if (tongue) { g.fillStyle = '#e8566a'; g.beginPath(); g.ellipse(x, y + bot - 4, w * .55, 15, 0, 0, 7); g.fill(); } g.restore(); };
  const s = googly ? .8 : 1;
  switch (type) {
    case 'smile': g.beginPath(); g.arc(x, y - 52 * s, 60 * s, .25 * Math.PI, .75 * Math.PI); g.stroke(); break;
    case 'small': g.beginPath(); g.arc(x, y - 30, 34, .3 * Math.PI, .7 * Math.PI); g.stroke(); break;
    case 'grin': openShape(54 * s, -22, 32); break;
    case 'laugh': openShape(60 * s, -26, 46); break;
    case 'teethSmile': { g.fillStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 50, y - 12); g.quadraticCurveTo(x, y + 4, x + 50, y - 12); g.quadraticCurveTo(x + 40, y + 24, x, y + 26); g.quadraticCurveTo(x - 40, y + 24, x - 50, y - 12); g.fill(); g.stroke(); g.beginPath(); g.moveTo(x - 46, y + 4); g.quadraticCurveTo(x, y + 14, x + 46, y + 4); g.stroke(); break; }
    case 'open': g.beginPath(); g.ellipse(x, y, 24 * s, 20 * s, 0, 0, 7); g.fill(); break;
    case 'o': g.beginPath(); g.ellipse(x, y + 2, 14, 18, 0, 0, 7); g.fill(); break;
    case 'bigO': g.beginPath(); g.ellipse(x, y + 6, 26, 36, 0, 0, 7); g.fill(); g.fillStyle = '#e8566a'; g.beginPath(); g.ellipse(x, y + 30, 14, 8, 0, 0, 7); g.fill(); break;
    case 'scream': g.beginPath(); g.ellipse(x, y + 8, 34, 44, 0, 0, 7); g.fill(); g.fillStyle = '#e8566a'; g.beginPath(); g.ellipse(x, y + 38, 20, 10, 0, 0, 7); g.fill(); break;
    case 'yawn': g.beginPath(); g.ellipse(x, y + 2, 30, 46, 0, 0, 7); g.fill(); g.fillStyle = '#e8566a'; g.beginPath(); g.ellipse(x, y + 30, 18, 12, 0, 0, 7); g.fill(); break;
    case 'flat': g.beginPath(); g.moveTo(x - 28, y); g.lineTo(x + 28, y); g.stroke(); break;
    case 'side': g.beginPath(); g.moveTo(x - 10, y + 4); g.quadraticCurveTo(x + 20, y + 6, x + 38, y - 6); g.stroke(); break;
    case 'frown': g.beginPath(); g.arc(x, y + 50 * s, 48 * s, 1.27 * Math.PI, 1.73 * Math.PI); g.stroke(); break;
    case 'sadOpen': g.beginPath(); g.moveTo(x - 40, y + 26); g.quadraticCurveTo(x, y - 26, x + 40, y + 26); g.closePath(); g.fill(); break;
    case 'wavy': g.beginPath(); g.moveTo(x - 46, y + 4); for (let i = 1; i <= 8; i++) g.lineTo(x - 46 + i * 11.5, y + (i % 2 ? -8 : 6)); g.stroke(); break;
    case 'wavySmall': g.beginPath(); g.moveTo(x - 28, y + 2); for (let i = 1; i <= 4; i++) g.lineTo(x - 28 + i * 14, y + (i % 2 ? -6 : 4)); g.stroke(); break;
    case 'teeth': g.fillStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.roundRect(x - 54, y - 18, 108, 38, 10); g.fill(); g.stroke(); g.beginPath(); for (let xx = x - 32; xx < x + 50; xx += 22) { g.moveTo(xx, y - 18); g.lineTo(xx, y + 20); } g.moveTo(x - 54, y + 1); g.lineTo(x + 54, y + 1); g.stroke(); break;
    case 'evilGrin': { g.fillStyle = BLK; g.beginPath(); g.moveTo(x - 64, y - 18); g.quadraticCurveTo(x, y + 52, x + 64, y - 18); g.quadraticCurveTo(x, y + 12, x - 64, y - 18); g.fill(); g.fillStyle = '#fff'; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + i * 20 - 8, y + 2); g.lineTo(x + i * 20 + 8, y + 2); g.lineTo(x + i * 20, y + 14); g.fill(); } break; }
    case 'smirk': g.beginPath(); g.moveTo(x - 44, y + 2); g.quadraticCurveTo(x + 10, y + 22, x + 46, y - 18); g.stroke(); break;
    case 'tongue': g.beginPath(); g.moveTo(x - 40, y); g.lineTo(x + 40, y); g.stroke(); g.fillStyle = '#e8566a'; g.beginPath(); g.ellipse(x + 8, y + 16, 16, 18, 0, 0, Math.PI); g.fill(); break;
    case 'grill': g.fillStyle = '#16e0ff'; for (let i = -2; i <= 2; i++) g.fillRect(x + i * 18 - 6, y - 8, 12, 18); break;
    default: g.beginPath(); g.arc(x, y - 52, 60, .25 * Math.PI, .75 * Math.PI); g.stroke();
  }
}
function extras(g, list, st) {
  const googly = st === 'googly';
  for (const e of list) {
    if (e === 'blush') { g.fillStyle = 'rgba(255,90,110,.42)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(FW / 2 + s * 122, 190, 30, 14, 0, 0, 7); g.fill(); } }
    if (e === 'pale') { g.fillStyle = 'rgba(80,120,255,.18)'; g.fillRect(0, 0, FW, 110); }
    if (e === 'freckles') { g.fillStyle = 'rgba(120,60,20,.6)'; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(FW / 2 + s * (100 + (i % 2) * 18), 184 + (i >> 1) * 14, 4, 0, 7); g.fill(); } }
    if (e === 'sweat') { g.fillStyle = 'rgba(90,180,255,.95)'; const x = FW / 2 + 150, y = 30; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 26, y + 44, x, y + 52); g.quadraticCurveTo(x - 26, y + 44, x, y); g.fill(); g.strokeStyle = 'rgba(20,60,120,.6)'; g.lineWidth = 3; g.stroke(); }
    if (e === 'tears') { g.fillStyle = 'rgba(110,190,255,.9)'; for (const s of [-1, 1]) { g.beginPath(); g.roundRect(FW / 2 + s * (googly ? 70 : 74) - 9, 150, 18, 130, 9); g.fill(); } }
    if (e === 'vein') { g.strokeStyle = '#c0182a'; g.lineWidth = 8; const x = FW / 2 + 140, y = 40; g.beginPath(); for (const [a, b, c, d] of [[-14, -4, -4, -4], [-4, -14, -4, -4], [14, 4, 4, 4], [4, 14, 4, 4]]) { g.moveTo(x + a, y + b); g.quadraticCurveTo(x + c * 2, y + d * 2, x + a / 3 + c, y + b / 3 + d); } g.stroke(); }
    if (e === 'glasses') { g.strokeStyle = '#111'; g.lineWidth = 9; g.beginPath(); for (const s of [-1, 1]) g.roundRect(FW / 2 + s * 74 - 44, 90, 88, 72, 18); g.moveTo(FW / 2 - 30, 120); g.lineTo(FW / 2 + 30, 120); g.stroke(); }
    if (e === 'shades') { g.fillStyle = '#0d0d0f'; g.beginPath(); for (const s of [-1, 1]) g.roundRect(FW / 2 + s * 76 - 48, 98, 96, 60, [8, 8, 26, 26]); g.fill(); g.fillRect(FW / 2 - 40, 106, 80, 12); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(FW / 2 - 108, 110, 30, 8); g.fillRect(FW / 2 + 44, 110, 30, 8); }
    if (e === 'stache') { g.fillStyle = '#2a1a0e'; const x = FW / 2, y = 186; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 30, y - 16, x - 76, y - 6, x - 86, y + 26); g.bezierCurveTo(x - 56, y + 6, x - 26, y + 18, x, y + 12); g.bezierCurveTo(x + 26, y + 18, x + 56, y + 6, x + 86, y + 26); g.bezierCurveTo(x + 76, y - 6, x + 30, y - 16, x, y); g.fill(); }
    if (e === 'scar') { g.strokeStyle = 'rgba(150,40,40,.8)'; g.lineWidth = 6; g.beginPath(); g.moveTo(FW / 2 + 100, 70); g.lineTo(FW / 2 + 60, 170); for (let k = 0; k < 4; k++) { g.moveTo(FW / 2 + 96 - k * 11 - 10, 85 + k * 25); g.lineTo(FW / 2 + 96 - k * 11 + 10, 92 + k * 25); } g.stroke(); }
  }
}

const cache = {};
export function faceMaterial(parts) {
  const key = [parts.style, parts.eyes, parts.brows, parts.mouth, parts.look || '', (parts.extras || []).join('+')].join('|');
  if (cache[key]) return cache[key];
  const t = canvasTex(FW, FH, (g) => {
    const ex = parts.extras || [];
    brows(g, parts.brows || 'none', parts.style);
    eyes(g, parts.eyes || 'dot', -1, parts.style, parts.look); eyes(g, parts.eyes || 'dot', 1, parts.style, parts.look);
    mouth(g, parts.mouth || 'smile', parts.style);
    extras(g, ex, parts.style);
  });
  const glow = parts.eyes === 'glow' || parts.eyes === 'visor';
  cache[key] = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .08, roughness: .55, polygonOffset: true, polygonOffsetFactor: -3, depthWrite: false, emissive: glow ? '#ffffff' : '#000000', emissiveMap: glow ? t : null, emissiveIntensity: glow ? 1.6 : 0 });
  return cache[key];
}
// resolve an expression name (+ actor extras) into parts; blink / talk / glance overrides
export function faceParts(expr, actorExtras = [], { blink = false, mouthOpen = false, look = null, style = 'classic' } = {}) {
  const base = EXPRESSIONS[expr] || EXPRESSIONS.smile;
  const p = { ...base, style, look: base.look || look, extras: [...(base.extras || []), ...actorExtras] };
  if (p.extras.includes('shades') && blink) blink = false;
  if (!['dot', 'half', 'wide', 'cry'].includes(p.eyes)) p.look = null;
  if (blink && !['closed', 'shut', 'x', 'heart', 'squeeze', 'spiral', 'glow', 'visor', 'void'].includes(p.eyes)) p.eyes = 'shut';
  if (mouthOpen) p.mouth = ({ smile: 'open', small: 'o', grin: 'laugh', smirk: 'open', flat: 'o', side: 'o', frown: 'sadOpen', wavy: 'open', wavySmall: 'o', teeth: 'grin', teethSmile: 'grin', o: 'bigO', open: 'o', bigO: 'o', laugh: 'grin', sadOpen: 'frown', tongue: 'open', yawn: 'bigO', scream: 'bigO', evilGrin: 'laugh', grill: 'grill' })[p.mouth] || 'open';
  return p;
}
