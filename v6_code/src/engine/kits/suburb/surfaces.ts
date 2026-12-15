// ENGINE kit suburb / surfaces (2026-11-29, material quality pass): the street's surface textures. Each returns Layers
// (colour + height + roughness canvases, see matlib) painted at <= 1024 px. 1 texture tile = 1 m unless noted.
import {Layers, layers, blotch, specks, wrap, R, shade, hsl, gray, seedOf} from './matlib';

const rr = (r: () => number, a: number, b: number) => a + (b - a) * r();

/** chunky Roblox bricks: 8 rows x 2 bricks per m. Colour variation, burnt bricks, chipped corners, recessed shadowed mortar. */
export function brickLayers(base: string, mortar: string): Layers {
  const L = layers(512, 512, 0.2, 1.0), {g, hg, rg} = L, r = R(seedOf(base));
  g.fillStyle = mortar; g.fillRect(0, 0, 512, 512);
  specks(L, 5000, r, 2, (q) => `rgba(${q() > 0.5 ? '90,80,66' : '255,250,240'},${0.05 + q() * 0.1})`, 0.15);
  for (let row = 0; row < 8; row++) for (let k = -1; k < 3; k++) {
    const x = k * 256 + (row % 2) * 128, y = row * 64, burnt = r() < 0.12, pale = r() < 0.08;
    const col = hsl(base, (r() - 0.5) * 0.02, (r() - 0.5) * 0.1, (r() - 0.5) * 0.1 + (burnt ? -0.09 : pale ? 0.07 : 0));
    // mortar shadow under / right of the brick (depth)
    g.fillStyle = 'rgba(40,30,20,0.35)'; g.fillRect(x + 6, y + 7, 252, 60);
    const gr = g.createLinearGradient(0, y + 4, 0, y + 60); gr.addColorStop(0, shade(col, 0.045)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.05));
    g.fillStyle = gr; g.fillRect(x + 4, y + 4, 248, 56);
    g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(x + 4, y + 4, 248, 3); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 4, y + 57, 248, 3);
    // height: bevelled brick
    hg.fillStyle = gray(0.55); g.fillStyle = gr; hg.fillRect(x + 4, y + 4, 248, 56); hg.fillStyle = gray(0.85); hg.fillRect(x + 8, y + 8, 240, 48);
    rg.fillStyle = gray(0.78 + r() * 0.12); rg.fillRect(x + 4, y + 4, 248, 56);
    // pitted face + stipple
    for (let i = 0; i < 60; i++) { const px = x + 6 + r() * 244, py = y + 6 + r() * 52, s = 1 + r() * 2.2; g.fillStyle = r() > 0.5 ? 'rgba(60,30,20,0.22)' : 'rgba(255,230,210,0.14)'; g.fillRect(px, py, s, s);
      hg.fillStyle = `rgba(${r() > 0.5 ? '0,0,0' : '255,255,255'},0.35)`; hg.fillRect(px, py, s, s); }
    // chipped corners
    for (const [cx, cy, sx, sy] of [[x + 4, y + 4, 1, 1], [x + 252, y + 4, -1, 1], [x + 4, y + 60, 1, -1], [x + 252, y + 60, -1, -1]] as number[][]) if (r() < 0.22) { const s = 5 + r() * 9;
      g.fillStyle = mortar; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + sx * s, cy); g.lineTo(cx, cy + sy * s * (0.6 + r() * 0.6)); g.fill();
      hg.fillStyle = gray(0.25); hg.beginPath(); hg.moveTo(cx, cy); hg.lineTo(cx + sx * s, cy); hg.lineTo(cx, cy + sy * s * 0.8); hg.fill(); }
  }
  for (let i = 0; i < 7; i++) blotch(L, r() * 512, r() * 512, rr(r, 40, 90), `rgba(${r() > 0.5 ? '40,34,26' : '255,244,226'},${0.05 + r() * 0.06})`);
  return L;
}

/** horizontal lap siding, 5 boards / m: board shadow, lip highlight, faint grain, staggered butt joints, nail dots. canvas 512 x 510 */
export function sidingLayers(base: string): Layers {
  const L = layers(512, 510, 0.5, 0.62), {g, hg, rg} = L, r = R(seedOf(base) + 5), bh = 102;
  for (let i = 0; i < 5; i++) {
    const y = i * bh, gr = g.createLinearGradient(0, y, 0, y + bh);
    gr.addColorStop(0, shade(base, -0.085)); gr.addColorStop(0.14, shade(base, 0.012)); gr.addColorStop(0.8, shade(base, 0.03)); gr.addColorStop(0.93, base); gr.addColorStop(0.975, shade(base, 0.09)); gr.addColorStop(1, shade(base, -0.16));
    g.fillStyle = gr; g.fillRect(0, y, 512, bh);
    const hgr = hg.createLinearGradient(0, y, 0, y + bh); hgr.addColorStop(0, 'rgb(40,40,40)'); hgr.addColorStop(0.15, 'rgb(90,90,90)'); hgr.addColorStop(0.93, 'rgb(215,215,215)'); hgr.addColorStop(0.985, 'rgb(240,240,240)'); hgr.addColorStop(1, 'rgb(20,20,20)');
    hg.fillStyle = hgr; hg.fillRect(0, y, 512, bh);
    // grain streaks
    for (let k = 0; k < 40; k++) { const yy = y + 8 + r() * (bh - 16), x0 = r() * 512, len = 40 + r() * 200; g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.02 + r() * 0.035})`; g.fillRect(x0, yy, len, 1 + r() * 1.5); }
    // butt joint (staggered) + nails
    const jx = (i * 173 + r() * 90) % 512; g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(jx, y + 6, 2, bh - 8); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(jx + 2, y + 6, 1, bh - 8);
    hg.fillStyle = 'rgb(20,20,20)'; hg.fillRect(jx, y + 6, 3, bh - 8);
    for (let n = 0; n < 8; n++) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.arc(n * 64 + 20, y + 22, 1.6, 0, 7); g.fill(); }
    rg.fillStyle = gray(0.56 + r() * 0.1); rg.fillRect(0, y + 10, 512, bh - 22); rg.fillStyle = gray(0.45); rg.fillRect(0, y + bh - 8, 512, 5);
  }
  for (let i = 0; i < 10; i++) blotch(L, r() * 512, r() * 510, rr(r, 30, 80), `rgba(${r() > 0.5 ? '30,30,30' : '255,255,255'},${0.04 + r() * 0.05})`);
  // vertical weathering streaks (rain runs)
  for (let i = 0; i < 14; i++) { const x = r() * 512, w = 3 + r() * 9; wrap(L, x, 255, w, 300, (ox) => { const gg = g.createLinearGradient(0, 0, 0, 510); gg.addColorStop(0, 'rgba(30,30,25,0)'); gg.addColorStop(0.4, `rgba(30,30,25,${0.04 + r() * 0.05})`); gg.addColorStop(1, 'rgba(30,30,25,0)'); g.fillStyle = gg; g.fillRect(x + ox, 0, w, 510); }); }
  return L;
}

/** asphalt-style roof shingles: 6 rows x 5 tabs per m (canvas 500 x 510): tab colour jitter, granules, side slots, shadow lip, moss + dirt */
export function shingleLayers(base: string): Layers {
  const L = layers(500, 510, 0.15, 0.92), {g, hg, rg} = L, r = R(seedOf(base) + 9), rh = 85;
  g.fillStyle = shade(base, -0.17); g.fillRect(0, 0, 500, 510);
  for (let row = 0; row < 6; row++) for (let k = -1; k < 6; k++) {
    const x = k * 100 + (row % 2) * 50, y = row * rh, col = hsl(base, (r() - 0.5) * 0.015, (r() - 0.5) * 0.08, (r() - 0.5) * 0.09);
    const gr = g.createLinearGradient(0, y, 0, y + rh); gr.addColorStop(0, shade(col, -0.06)); gr.addColorStop(0.45, col); gr.addColorStop(0.9, shade(col, 0.025)); gr.addColorStop(1, shade(col, -0.1));
    g.fillStyle = gr; g.fillRect(x + 3, y + 2, 94, rh - 5);
    hg.fillStyle = gray(0.45); hg.fillRect(x + 3, y + 2, 94, rh - 5); const hgr = hg.createLinearGradient(0, y, 0, y + rh); hgr.addColorStop(0, 'rgba(255,255,255,0.0)'); hgr.addColorStop(0.9, 'rgba(255,255,255,0.45)'); hgr.addColorStop(1, 'rgba(0,0,0,0.6)');
    hg.fillStyle = hgr; hg.fillRect(x + 3, y + 2, 94, rh - 5);
    g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(x + 3, y + rh - 8, 94, 6); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 94, y + 2, 4, rh - 5);   // lip + slot shadows
    rg.fillStyle = gray(0.85 + r() * 0.1); rg.fillRect(x + 3, y + 2, 94, rh - 5);
    for (let n = 0; n < 70; n++) { const px = x + 4 + r() * 92, py = y + 4 + r() * (rh - 10), s = 1 + r() * 1.6; g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.18)'; g.fillRect(px, py, s, s);
      hg.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)'; hg.fillRect(px, py, s, s); }
  }
  for (let i = 0; i < 9; i++) blotch(L, r() * 500, r() * 510, rr(r, 25, 70), `rgba(${r() > 0.35 ? '28,26,24' : '92,122,60'},${0.08 + r() * 0.09})`);   // dirt + moss
  for (let i = 0; i < 10; i++) { const x = r() * 500, w = 4 + r() * 12; wrap(L, x, 255, w, 300, (ox) => { g.fillStyle = `rgba(15,15,15,${0.04 + r() * 0.05})`; g.fillRect(x + ox, 0, w, 510); }); }
  return L;
}

/** lawn: 2 m tile at 512 px. Blades, patches of dry / lush grass, clover dots, dirt specks */
export function grassLayers(): Layers {
  const L = layers(512, 512, 0.45, 0.95), {g, hg} = L, r = R(5), base = '#5f8f45';
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26; i++) blotch(L, r() * 512, r() * 512, rr(r, 40, 110), `rgba(${r() > 0.5 ? '120,150,60' : '40,92,48'},${0.14 + r() * 0.15})`);
  for (let i = 0; i < 9; i++) blotch(L, r() * 512, r() * 512, rr(r, 20, 50), 'rgba(160,150,70,0.16)');
  for (let i = 0; i < 14000; i++) { const x = r() * 512, y = r() * 512, a = (r() - 0.5) * 0.9, len = 5 + r() * 9; const c = shade(base, (r() - 0.45) * 0.2);
    wrap(L, x, y, len, len, (ox, oy) => { g.strokeStyle = c; g.lineWidth = 1 + r() * 0.7; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.sin(a) * len, y + oy - Math.cos(a) * len); g.stroke();
      hg.strokeStyle = `rgba(255,255,255,${0.15 + r() * 0.3})`; hg.lineWidth = 1.2; hg.beginPath(); hg.moveTo(x + ox, y + oy); hg.lineTo(x + ox + Math.sin(a) * len, y + oy - Math.cos(a) * len); hg.stroke(); }); }
  for (let i = 0; i < 160; i++) { const x = r() * 512, y = r() * 512; g.fillStyle = r() > 0.8 ? 'rgba(250,245,225,0.55)' : 'rgba(70,115,50,0.5)'; g.beginPath(); g.arc(x, y, 1.5 + r() * 1.5, 0, 7); g.fill(); }
  return L;
}

/** sidewalk slab 1.35 m (512 px): speckled concrete, stains, hairline cracks, bevelled expansion joints (joint=false for plain curb stone) */
export function concreteLayers(joint = true, seed = 9): Layers {
  const L = layers(512, 512, 0.7, 0.9), {g, hg, rg} = L, r = R(seed), base = '#b4b5b1';
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) blotch(L, r() * 512, r() * 512, rr(r, 40, 120), `rgba(${r() > 0.5 ? '90,90,84' : '230,230,224'},${0.07 + r() * 0.07})`);
  specks(L, 9000, r, 2, (q) => { const t = q(); return t > 0.6 ? `rgba(255,255,250,${0.1 + q() * 0.12})` : t > 0.2 ? `rgba(60,60,56,${0.08 + q() * 0.12})` : `rgba(150,135,110,${0.1 + q() * 0.1})`; }, 0.2);
  for (let i = 0; i < 4; i++) blotch(L, r() * 512, r() * 512, rr(r, 8, 16), 'rgba(30,28,24,0.28)', null, 'rgba(0,0,0,0.0)');   // gum / oil spots
  // hairline cracks
  for (let c = 0; c < 2; c++) { let x = r() * 512, y = r() * 512, a = r() * 6.28; g.strokeStyle = 'rgba(50,50,46,0.55)'; hg.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 1.2; hg.lineWidth = 2;
    g.beginPath(); hg.beginPath(); g.moveTo(x, y); hg.moveTo(x, y); for (let i = 0; i < 14; i++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineTo(x, y); hg.lineTo(x, y); } g.stroke(); hg.stroke(); }
  if (joint) {
    for (const [x, y, w, h] of [[-3, 0, 6, 512], [0, -3, 512, 6]] as number[][]) { wrap(L, 0, 0, 512, 512, () => {}); }
    g.fillStyle = '#7e7f7b'; g.fillRect(0, 0, 512, 4); g.fillRect(508, 0, 4, 512); g.fillRect(0, 0, 4, 512); g.fillRect(0, 508, 512, 4);
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(4, 4, 512, 2); g.fillRect(4, 4, 2, 512); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, 504, 512, 4); g.fillRect(504, 0, 4, 512);
    hg.fillStyle = 'rgb(10,10,10)'; hg.fillRect(0, 0, 512, 5); hg.fillRect(507, 0, 5, 512); hg.fillRect(0, 0, 5, 512); hg.fillRect(0, 507, 512, 5);
    hg.fillStyle = 'rgb(210,210,210)'; hg.fillRect(6, 6, 512, 3); hg.fillRect(6, 6, 3, 512);
    rg.fillStyle = gray(1); rg.fillRect(0, 0, 512, 6); rg.fillRect(0, 0, 6, 512);
  }
  return L;
}

/** road: 3 m tile at 1024 px. Aggregate, patches, cracks, tar seam, oil drips. (wheel tracks / manholes come from the world-space shader patch) */
export function asphaltLayers(): Layers {
  const L = layers(1024, 1024, 0.5, 0.9), {g, hg, rg} = L, r = R(13), base = '#45484d';
  g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 30; i++) blotch(L, r() * 1024, r() * 1024, rr(r, 60, 180), `rgba(${r() > 0.5 ? '20,22,26' : '110,112,118'},${0.07 + r() * 0.07})`);
  specks(L, 60000, r, 1.6, (q) => { const t = q(); return t > 0.72 ? `rgba(190,190,195,${0.12 + q() * 0.2})` : t > 0.35 ? `rgba(15,16,20,${0.15 + q() * 0.2})` : t > 0.12 ? `rgba(95,92,98,${0.2 + q() * 0.2})` : `rgba(120,96,86,${0.14 + q() * 0.14})`; }, 0.3);
  specks(L, 1800, r, 3.4, (q) => `rgba(${150 + q() * 60},${150 + q() * 55},${150 + q() * 50},${0.14 + q() * 0.18})`, 0.25);
  // tar seam
  g.fillStyle = 'rgba(8,8,10,0.55)'; g.fillRect(0, 300, 1024, 6); hg.fillStyle = 'rgba(0,0,0,0.45)'; hg.fillRect(0, 300, 1024, 6); 
  // cracks
  for (let c = 0; c < 4; c++) { let x = r() * 1024, y = r() * 1024, a = r() * 6.28; for (const [gg, st, lw] of [[g, 'rgba(10,10,12,0.75)', 2.2], [hg, 'rgba(0,0,0,1)', 4]] as [any, string, number][]) { r(); }
    const pts: number[][] = [[x, y]]; for (let i = 0; i < 26; i++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 18; y += Math.sin(a) * 18; pts.push([x, y]); }
    for (const [gg, st, lw] of [[g, 'rgba(8,8,10,0.8)', 2.4], [hg, 'rgb(0,0,0)', 5], [rg, 'rgba(255,255,255,0.9)', 5]] as [any, string, number][]) { gg.strokeStyle = st; gg.lineWidth = lw; gg.beginPath(); pts.forEach(([px, py], i) => i ? gg.lineTo(px, py) : gg.moveTo(px, py)); gg.stroke(); } }
  // oil stains (dark, glossy)
  for (let i = 0; i < 5; i++) blotch(L, r() * 1024, r() * 1024, rr(r, 20, 46), 'rgba(6,6,10,0.4)', null, 'rgba(60,60,60,0.8)');
  return L;
}

/** rough fieldstone foundation / porch: irregular rounded blocks in courses, 1 m tile at 512 px */
export function stoneLayers(): Layers {
  const L = layers(512, 512, 0.15, 0.95), {g, hg, rg} = L, r = R(41);
  g.fillStyle = '#4e4a44'; g.fillRect(0, 0, 512, 512);
  const rows = 4, hs = Array.from({length: rows}, () => 0.8 + r() * 0.5), ht = hs.reduce((a, b) => a + b, 0); let y = 0;
  for (let i = 0; i < rows; i++) { const h = hs[i] / ht * 512, n = 3 + Math.floor(r() * 2), ws = Array.from({length: n}, () => 0.7 + r() * 0.7), wt = ws.reduce((a, b) => a + b, 0); let x = r() * 80;
    for (let k = 0; k < n; k++) { const w = ws[k] / wt * 512, col = hsl('#9a958c', (r() - 0.5) * 0.04, (r() - 0.5) * 0.1, (r() - 0.5) * 0.14);
      wrap(L, x + w / 2, y + h / 2, w, h, (ox, oy) => { const px = x + ox + 5, py = y + oy + 5, pw = w - 10, ph = h - 10, rad = 14;
        const rect = (c: any, fill: string | CanvasGradient) => { c.fillStyle = fill; c.beginPath(); (c as any).roundRect(px, py, pw, ph, rad); c.fill(); };
        const gr = g.createLinearGradient(0, py, 0, py + ph); gr.addColorStop(0, shade(col, 0.07)); gr.addColorStop(1, shade(col, -0.06)); rect(g, gr);
        const hgr = hg.createRadialGradient(px + pw / 2, py + ph / 2, 4, px + pw / 2, py + ph / 2, Math.max(pw, ph) * 0.6); hgr.addColorStop(0, 'rgb(230,230,230)'); hgr.addColorStop(1, 'rgb(90,90,90)'); rect(hg, hgr); rect(rg, gray(0.8 + r() * 0.15)); });
      x += w; } y += h; }
  specks(L, 5000, r, 2, (q) => `rgba(${q() > 0.5 ? '0,0,0' : '255,255,255'},${0.06 + q() * 0.1})`, 0.25);
  for (let i = 0; i < 8; i++) blotch(L, r() * 512, r() * 512, rr(r, 30, 70), `rgba(${r() > 0.5 ? '40,60,30' : '30,28,24'},0.14)`);
  return L;
}

/** 6-panel style front door tile: 1 m x 2 m (512 x 1024 px): stiles/rails + 2 small top panels + 2 tall bottom panels, bevelled */
export function doorLayers(base: string): Layers {
  const L = layers(512, 1024, 0.6, 0.42), {g, hg, rg} = L, r = R(seedOf(base) + 2);
  g.fillStyle = base; g.fillRect(0, 0, 512, 1024);
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.015 + r() * 0.03})`; g.fillRect(r() * 512, 0, 1 + r() * 2, 1024); }   // wood grain under paint
  const panels = [[80, 70, 160, 380], [272, 70, 160, 380], [80, 520, 160, 420], [272, 520, 160, 420]];   // bottom 2 tall (v up from bottom => canvas y large = bottom of door)
  for (const [x, y, w, h] of panels) { const sh = 14;
    g.fillStyle = shade(base, -0.05); g.fillRect(x, y, w, h);
    g.fillStyle = shade(base, -0.11); g.fillRect(x, y, w, sh); g.fillRect(x, y, sh, h);   // top/left inner shadow
    g.fillStyle = shade(base, 0.08); g.fillRect(x, y + h - sh * 0.6, w, sh * 0.6); g.fillRect(x + w - sh * 0.6, y, sh * 0.6, h);
    g.fillStyle = shade(base, 0.015); g.fillRect(x + sh, y + sh, w - sh * 2, h - sh * 2);
    hg.fillStyle = 'rgb(60,60,60)'; hg.fillRect(x, y, w, h); hg.fillStyle = 'rgb(150,150,150)'; hg.fillRect(x + sh, y + sh, w - sh * 2, h - sh * 2); }
  // frame bevel edge + a brass-ish knob/plate area handled by geometry; add edge shadows
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 512, 5); g.fillRect(0, 1019, 512, 5);
  return L;
}

/** louvred shutter tile: 14 slats / m (512 px) */
export function shutterLayers(base: string): Layers {
  const L = layers(512, 504, 0.5, 0.5), {g, hg, rg} = L, r = R(seedOf(base) + 4), sh = 36;
  for (let i = 0; i < 14; i++) { const y = i * sh, gr = g.createLinearGradient(0, y, 0, y + sh); gr.addColorStop(0, shade(base, -0.13)); gr.addColorStop(0.2, shade(base, 0.0)); gr.addColorStop(0.85, shade(base, 0.05)); gr.addColorStop(1, shade(base, -0.16));
    g.fillStyle = gr; g.fillRect(0, y, 512, sh); const hgr = hg.createLinearGradient(0, y, 0, y + sh); hgr.addColorStop(0, 'rgb(30,30,30)'); hgr.addColorStop(0.85, 'rgb(230,230,230)'); hgr.addColorStop(1, 'rgb(40,40,40)'); hg.fillStyle = hgr; hg.fillRect(0, y, 512, sh); }
  for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.04)`; g.fillRect(r() * 512, r() * 504, 1 + r() * 3, 20); }
  return L;
}

/** foliage tile (cluster dots): colour is the leaf colour itself */
export function leafLayers(base: string): Layers {
  const L = layers(256, 256, 0.5, 0.85), {g, hg} = L, r = R(seedOf(base) + 8);
  g.fillStyle = shade(base, -0.03); g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) blotch(L, r() * 256, r() * 256, rr(r, 14, 34), `rgba(${r() > 0.5 ? '0,0,0' : '255,255,230'},${0.07 + r() * 0.09})`, `rgba(${r() > 0.5 ? '0,0,0' : '255,255,255'},0.5)`);
  for (let i = 0; i < 380; i++) { const x = r() * 256, y = r() * 256, s = 3 + r() * 6, c = shade(base, (r() - 0.35) * 0.16);
    wrap(L, x, y, s, s, (ox, oy) => { g.fillStyle = c; g.beginPath(); g.ellipse(x + ox, y + oy, s, s * 0.6, r() * 3, 0, 7); g.fill(); hg.fillStyle = 'rgba(255,255,255,0.35)'; hg.beginPath(); hg.ellipse(x + ox, y + oy, s, s * 0.6, 0, 0, 7); hg.fill();
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + ox - s, y + oy + s * 0.5, s * 1.8, 1.2); }); }
  return L;
}

/** tree bark: vertical furrows (256 x 512) */
export function barkLayers(): Layers {
  const L = layers(256, 512, 0.55, 0.92), {g, hg} = L, r = R(77), base = '#6e4a30';
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 40; i++) { const x = (i / 40) * 256 + r() * 4; wrap(L, x, 256, 12, 300, (ox) => { g.strokeStyle = `rgba(20,10,5,${0.35 + r() * 0.3})`; g.lineWidth = 2 + r() * 3; hg.strokeStyle = 'rgba(0,0,0,0.85)'; hg.lineWidth = 3 + r() * 3;
    g.beginPath(); hg.beginPath(); let xx = x + ox; g.moveTo(xx, 0); hg.moveTo(xx, 0); for (let y = 0; y <= 512; y += 32) { xx += (r() - 0.5) * 6; g.lineTo(xx, y); hg.lineTo(xx, y); } g.stroke(); hg.stroke(); }); }
  for (let i = 0; i < 20; i++) blotch(L, r() * 256, r() * 512, rr(r, 15, 40), `rgba(${r() > 0.5 ? '255,235,200' : '20,10,5'},0.12)`);
  return L;
}

/** window pane tile 1 m x 1 m (256 px). night: warm lit room seen through a pleated sheer curtain; day: sky-blue gloss with a glare streak + soft curtain */
export function windowLayers(night: boolean): Layers {
  const L = layers(256, 256, 0.5, 0.12), {g} = L, r = R(night ? 31 : 32);
  if (night) {
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ffe3b0'); gr.addColorStop(0.55, '#ffc983'); gr.addColorStop(1, '#f2a65c'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const hot = g.createRadialGradient(128, 90, 4, 128, 90, 150); hot.addColorStop(0, 'rgba(255,248,222,0.85)'); hot.addColorStop(1, 'rgba(255,230,170,0)'); g.fillStyle = hot; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) { const x = i * 32; const pl = g.createLinearGradient(x, 0, x + 32, 0); pl.addColorStop(0, 'rgba(120,60,20,0.34)'); pl.addColorStop(0.5, 'rgba(255,255,255,0.12)'); pl.addColorStop(1, 'rgba(120,60,20,0.34)'); g.fillStyle = pl; g.fillRect(x, 0, 32, 256); }
    g.fillStyle = 'rgba(120,60,20,0.38)'; g.fillRect(0, 0, 256, 20); const vg = g.createLinearGradient(0, 0, 0, 40); vg.addColorStop(0, 'rgba(90,40,15,0.5)'); vg.addColorStop(1, 'rgba(90,40,15,0)'); g.fillStyle = vg; g.fillRect(0, 0, 256, 40);   // valance / shade
    g.fillStyle = 'rgba(90,40,20,0.22)'; g.fillRect(0, 232, 256, 24);   // sill shadow
  } else {
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#7fb3de'); gr.addColorStop(0.6, '#a8cfe8'); gr.addColorStop(1, '#6f94b4'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 8; i++) { const x = i * 32; const pl = g.createLinearGradient(x, 0, x + 32, 0); pl.addColorStop(0, 'rgba(40,60,90,0.28)'); pl.addColorStop(0.5, 'rgba(255,255,255,0.08)'); pl.addColorStop(1, 'rgba(40,60,90,0.28)'); g.fillStyle = pl; g.fillRect(x, 0, 32, 256); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(30, 0); g.lineTo(90, 0); g.lineTo(0, 150); g.lineTo(0, 90); g.fill(); g.beginPath(); g.moveTo(130, 0); g.lineTo(160, 0); g.lineTo(0, 256); g.lineTo(0, 230); g.fill();
    g.fillStyle = 'rgba(20,35,60,0.25)'; g.fillRect(0, 0, 256, 30);
  }
  specks(L, 300, r, 1.5, () => 'rgba(255,255,255,0.08)');
  return L;
}
