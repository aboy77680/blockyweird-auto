// ENGINE kit suburb / interiors (2026-11-29, material quality pass): bedroom + kitchen surface textures (colour + normal + roughness).
// Each returns a THREE.Texture (albedo) whose userData.pbr = {n, r} holds the matching normal / roughness textures; bedroom's std() picks them up.
import * as THREE from 'three';
import {layers, blotch, specks, wrap, R, shade, hsl, gray, pbr, type Layers} from './matlib';

const out = (L: Layers, nStr: number, rx: number, ry: number) => { const p = pbr(L, nStr, rx, ry); p.map.userData.pbr = {n: p.normalMap, r: p.roughnessMap}; return p.map; };
const rr = (r: () => number, a: number, b: number) => a + (b - a) * r();

/** floor planks: 2 m tile, 8 planks, staggered butt joints, varnish roughness, grain + knots, bevelled gaps */
export function woodTex() {
  const L = layers(1024, 1024, 0.6, 0.5), {g, hg, rg} = L, r = R(5), pw = 128;
  g.fillStyle = '#3a2210'; g.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 8; row++) {
    const y = row * pw, ends = [r() * 1024, (r() * 1024 + 512) % 1024].sort((a, b) => a - b); let x0 = 0;
    const segs = [...ends, 1024]; let prev = 0;
    for (const e of segs) { const w = e - prev; if (w < 4) { prev = e; continue; }
      const k = (r() - 0.5), col = `rgb(${Math.round(168 + k * 46)},${Math.round(111 + k * 32)},${Math.round(67 + k * 20)})`;
      for (const ox of [0]) { const gr = g.createLinearGradient(0, y, 0, y + pw); gr.addColorStop(0, shade('#a86f43', k * 0.06 + 0.02)); gr.addColorStop(1, shade('#a86f43', k * 0.06 - 0.025)); g.fillStyle = col; g.fillRect(prev, y + 3, w - 2, pw - 6); g.fillStyle = gr; g.globalAlpha = 0.55; g.fillRect(prev, y + 3, w - 2, pw - 6); g.globalAlpha = 1; }
      hg.fillStyle = gray(0.8); hg.fillRect(prev, y + 3, w - 2, pw - 6); rg.fillStyle = gray(0.38 + r() * 0.2); rg.fillRect(prev, y + 3, w - 2, pw - 6);
      // grain
      for (let i = 0; i < 26; i++) { const yy = y + 6 + r() * (pw - 12), amp = (r() - 0.5) * 7; g.strokeStyle = `rgba(${r() > 0.3 ? '80,42,18' : '210,160,110'},${0.1 + r() * 0.16})`; g.lineWidth = 0.8 + r() * 1.8;
        g.beginPath(); g.moveTo(prev, yy); g.bezierCurveTo(prev + w * 0.3, yy + amp, prev + w * 0.65, yy - amp, prev + w, yy + (r() - 0.5) * 3); g.stroke(); }
      if (r() < 0.45) { const kx = prev + 20 + r() * Math.max(1, w - 40), ky = y + 30 + r() * (pw - 60); for (let q = 4; q > 0; q--) { g.strokeStyle = `rgba(70,35,15,${0.25 + (4 - q) * 0.08})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(kx, ky, q * 8, q * 3.2, 0, 0, 7); g.stroke(); } g.fillStyle = 'rgba(50,25,10,0.55)'; g.beginPath(); g.ellipse(kx, ky, 4, 2, 0, 0, 7); g.fill(); }
      // butt joint
      g.fillStyle = 'rgba(25,12,5,0.8)'; g.fillRect(prev, y + 3, 2.5, pw - 6); hg.fillStyle = 'rgb(10,10,10)'; hg.fillRect(prev, y + 3, 3, pw - 6);
      prev = e; }
    // plank edge highlight + gap shadow
    g.fillStyle = 'rgba(255,225,180,0.14)'; g.fillRect(0, y + 3, 1024, 2); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, y + pw - 5, 1024, 2);
    hg.fillStyle = 'rgb(20,20,20)'; hg.fillRect(0, y, 1024, 4); hg.fillRect(0, y + pw - 3, 1024, 3);
    rg.fillStyle = gray(0.9); rg.fillRect(0, y, 1024, 4);
  }
  for (let i = 0; i < 12; i++) blotch(L, r() * 1024, r() * 1024, rr(r, 80, 200), `rgba(${r() > 0.5 ? '255,235,200' : '40,20,8'},${0.05 + r() * 0.06})`, null, r() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.12)');   // worn / polished areas
  specks(L, 1400, r, 2, () => 'rgba(30,14,5,0.22)');
  return out(L, 2.2, 2.6, 2.2);
}

/** wall covering. kids = blue with tone-on-tone stripes + embossed stars; parents = sage damask stripe; kitchen = glossy ceramic tiles with grout */
export function wallTex(kind: 'kids' | 'parents' | 'kitchen') {
  const L = layers(512, 512, 0.6, 0.85), {g, hg, rg} = L, r = R(kind === 'kids' ? 11 : 12);
  if (kind === 'kitchen') {
    const n = 8, t = 64; g.fillStyle = '#a9a08a'; g.fillRect(0, 0, 512, 512); hg.fillStyle = gray(0.1); hg.fillRect(0, 0, 512, 512); rg.fillStyle = gray(0.95); rg.fillRect(0, 0, 512, 512);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const col = hsl('#f3e7c4', (r() - 0.5) * 0.01, 0, (r() - 0.5) * 0.04), px = x * t + 3, py = y * t + 3, s = t - 6;
      const gr = g.createLinearGradient(px, py, px + s, py + s); gr.addColorStop(0, shade(col, 0.04)); gr.addColorStop(1, shade(col, -0.04)); g.fillStyle = gr; g.fillRect(px, py, s, s);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(px, py, s, 2); g.fillRect(px, py, 2, s); g.fillStyle = 'rgba(80,60,30,0.22)'; g.fillRect(px, py + s - 2, s, 2); g.fillRect(px + s - 2, py, 2, s);
      const hgr = hg.createRadialGradient(px + s / 2, py + s / 2, 4, px + s / 2, py + s / 2, s * 0.8); hgr.addColorStop(0, 'rgb(215,215,215)'); hgr.addColorStop(1, 'rgb(170,170,170)'); hg.fillStyle = hgr; hg.fillRect(px, py, s, s);
      rg.fillStyle = gray(0.22 + r() * 0.1); rg.fillRect(px, py, s, s);
      if (r() < 0.12) { g.fillStyle = 'rgba(140,110,70,0.35)'; g.beginPath(); g.ellipse(px + r() * s, py + r() * s, 4 + r() * 6, 3, 0, 0, 7); g.fill(); } }
    // painted accent row of little flower tiles
    for (let x = 0; x < n; x++) { const px = x * t + 3 + (t - 6) / 2, py = 3 * t + 3 + (t - 6) / 2; g.fillStyle = 'rgba(80,130,190,0.8)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(px + Math.cos(k * 1.57) * 9, py + Math.sin(k * 1.57) * 9, 7, 5, k * 1.57, 0, 7); g.fill(); } g.fillStyle = '#f2c230'; g.beginPath(); g.arc(px, py, 4, 0, 7); g.fill(); }
    return out(L, 2.6, 2.2, 1.2);
  }
  if (kind === 'kids') {
    g.fillStyle = '#8fb3d9'; g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x, 0, 32, 512); hg.fillStyle = 'rgba(255,255,255,0.12)'; hg.fillRect(x, 0, 32, 512); }
    for (let k = 0; k < 26; k++) { const x = r() * 512, y = r() * 512, s = 7 + r() * 9; const star = (ctx: any, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? s * 0.45 : s; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.fill(); };
      star(g, r() > 0.4 ? 'rgba(255,240,170,0.85)' : 'rgba(255,255,255,0.7)'); star(hg, 'rgba(255,255,255,0.7)'); }
  } else {
    g.fillStyle = '#c9cfae'; g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x, 0, 26, 512); g.fillStyle = 'rgba(70,90,50,0.08)'; g.fillRect(x + 26, 0, 38, 512); hg.fillStyle = 'rgba(255,255,255,0.18)'; hg.fillRect(x, 0, 26, 512);
      for (let y = 20; y < 512; y += 64) { g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(x + 32, y - 14); g.lineTo(x + 40, y); g.lineTo(x + 32, y + 14); g.lineTo(x + 24, y); g.fill(); hg.fillStyle = 'rgba(255,255,255,0.4)'; hg.beginPath(); hg.moveTo(x + 32, y - 14); hg.lineTo(x + 40, y); hg.lineTo(x + 32, y + 14); hg.lineTo(x + 24, y); hg.fill(); } }
  }
  specks(L, 9000, r, 1.6, (q) => `rgba(${q() > 0.5 ? '255,255,255' : '0,0,0'},${0.025 + q() * 0.035})`, 0.15);   // paper / paint stipple
  for (let i = 0; i < 10; i++) blotch(L, r() * 512, r() * 512, rr(r, 50, 140), `rgba(${r() > 0.5 ? '0,0,20' : '255,255,255'},0.05)`);
  return out(L, 1.8, 2.2, 1.2);
}

/** patchwork quilt: puffy squares, stitched seams, woven noise */
export function quiltTex(a: string, b: string) {
  const L = layers(512, 512, 0.6, 0.95), {g, hg} = L, r = R(3);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const col = (x + y) % 2 ? a : b, px = x * 128, py = y * 128;
    g.fillStyle = col; g.fillRect(px, py, 128, 128);
    const gr = g.createRadialGradient(px + 64, py + 64, 10, px + 64, py + 64, 90); gr.addColorStop(0, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(0,0,0,0.18)'); g.fillStyle = gr; g.fillRect(px, py, 128, 128);
    const hgr = hg.createRadialGradient(px + 64, py + 64, 6, px + 64, py + 64, 92); hgr.addColorStop(0, 'rgb(255,255,255)'); hgr.addColorStop(1, 'rgb(20,20,20)'); hg.fillStyle = hgr; hg.fillRect(px, py, 128, 128); }
  for (let y = 0; y < 512; y += 3) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.03})`; g.fillRect(0, y, 512, 1); }
  for (let x = 0; x < 512; x += 3) { g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.03})`; g.fillRect(x, 0, 1, 512); }
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.setLineDash([9, 7]); g.lineWidth = 3; for (let k = 0; k <= 512; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(512, k); g.stroke(); }
  g.setLineDash([]); return out(L, 3.0, 1.5, 1.5);
}

/** woven rug: concentric ellipses, pile noise, fringe-free (the mesh is a disc) */
export function rugTex() {
  const L = layers(512, 512, 0.6, 1.0), {g, hg} = L, r = R(8);
  g.fillStyle = '#e9a23b'; g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 6; k++) { g.strokeStyle = k % 2 ? '#c2552d' : '#f4e4c1'; g.lineWidth = 18; g.beginPath(); g.ellipse(256, 256, 230 - k * 38, 150 - k * 25, 0, 0, 7); g.stroke(); hg.strokeStyle = k % 2 ? 'rgb(190,190,190)' : 'rgb(150,150,150)'; hg.lineWidth = 18; hg.beginPath(); hg.ellipse(256, 256, 230 - k * 38, 150 - k * 25, 0, 0, 7); hg.stroke(); }
  specks(L, 26000, r, 1.6, (q) => `rgba(${q() > 0.5 ? '255,240,210' : '60,30,10'},${0.06 + q() * 0.12})`, 0.5);
  return out(L, 3.0, 1, 1);
}
