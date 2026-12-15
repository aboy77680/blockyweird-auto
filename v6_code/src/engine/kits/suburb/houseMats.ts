// ENGINE kit suburb/houseMats (2026-11-30, house v2 material pass): real-looking surfaces for the House kit.
// Every texture is PBR-ish (albedo + normal + roughness, from matlib layers) and is meant for WORLD-SCALE UVs (boxUV below):
// one texture tile = `size` metres, so a 1.6 m table and a 4 cm leg show the same grain scale.
import * as THREE from 'three';
import {layers, blotch, specks, wrap, R, shade, gray, pbr, type Layers} from './matlib';

const rr = (r: () => number, a: number, b: number) => a + (b - a) * r();
const fin = (L: Layers, n: number) => { const p = pbr(L, n, 1, 1); p.map.userData.pbr = {n: p.normalMap, r: p.roughnessMap}; return p.map; };
const cache: Record<string, THREE.Texture> = {};
const once = (k: string, f: () => THREE.Texture) => (cache[k] ??= f());

/** wood: long-grain planks (vertical tile = along the grain). tone = base colour; figure = 'oak' | 'walnut' | 'pine' | 'teak' */
export function woodGrain(tone: string, figure: 'oak' | 'walnut' | 'pine' | 'teak' = 'oak', seed = 3) { return once('wood' + tone + figure + seed, () => {
  const L = layers(512, 512, 0.55, 0.45), {g, hg, rg} = L, r = R(seed + tone.length * 7);
  g.fillStyle = tone; g.fillRect(0, 0, 512, 512);
  const nb = figure === 'pine' ? 3 : 4, bw = 512 / nb;
  for (let b = 0; b < nb; b++) {   // boards: slightly different tone per board
    const k = (r() - 0.5) * 0.09; g.fillStyle = shade(tone, k); g.fillRect(b * bw, 0, bw, 512);
    const lines = figure === 'walnut' ? 60 : figure === 'oak' ? 48 : 34, dark = shade(tone, figure === 'pine' ? -0.16 : -0.12), light = shade(tone, 0.07);
    for (let i = 0; i < lines; i++) { const x0 = b * bw + r() * bw, amp = rr(r, 2, figure === 'walnut' ? 14 : 9), fr = rr(r, 0.006, 0.02), ph = r() * 7;
      g.strokeStyle = r() > 0.35 ? dark : light; g.globalAlpha = rr(r, 0.12, figure === 'pine' ? 0.5 : 0.32); g.lineWidth = rr(r, 0.6, figure === 'pine' ? 3.5 : 2);
      g.beginPath(); for (let y = 0; y <= 512; y += 8) { const x = x0 + Math.sin(y * fr + ph) * amp + Math.sin(y * fr * 3.1 + ph) * amp * 0.25; y ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      hg.strokeStyle = 'rgb(70,70,70)'; hg.globalAlpha = 0.25; hg.lineWidth = 1; hg.beginPath(); for (let y = 0; y <= 512; y += 8) { const x = x0 + Math.sin(y * fr + ph) * amp; y ? hg.lineTo(x, y) : hg.moveTo(x, y); } hg.stroke(); }
    g.globalAlpha = 1; hg.globalAlpha = 1;
    if (figure === 'oak') for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(255,235,200,${rr(r, 0.05, 0.14)})`; g.fillRect(b * bw + r() * bw, r() * 512, rr(r, 2, 5), rr(r, 8, 22)); }   // ray flecks
    if (r() < (figure === 'pine' ? 0.9 : 0.4)) { const kx = b * bw + rr(r, 15, bw - 15), ky = r() * 512, kr = rr(r, 5, figure === 'pine' ? 12 : 7);   // knot
      for (let q = 5; q > 0; q--) { g.strokeStyle = shade(tone, -0.05 * q); g.lineWidth = 1.5; g.beginPath(); g.ellipse(kx, ky, kr + q * 3, kr * 1.8 + q * 5, 0, 0, 7); g.stroke(); }
      g.fillStyle = shade(tone, -0.28); g.beginPath(); g.ellipse(kx, ky, kr, kr * 1.5, 0, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(20,10,4,0.45)'; g.fillRect(b * bw, 0, 1.5, 512); hg.fillStyle = 'rgb(30,30,30)'; hg.fillRect(b * bw, 0, 2, 512);   // board seam
    rg.fillStyle = gray(figure === 'walnut' ? 0.32 : 0.4 + r() * 0.1); rg.fillRect(b * bw + 2, 0, bw - 2, 512); }
  for (let i = 0; i < 10; i++) blotch(L, r() * 512, r() * 512, rr(r, 60, 140), `rgba(${r() > 0.5 ? '255,240,215' : '40,20,8'},${rr(r, 0.04, 0.08)})`, null, 'rgba(255,255,255,0.06)');
  specks(L, 2500, r, 1.2, () => 'rgba(30,14,5,0.18)', -0.2);
  return fin(L, 1.6); }); }

/** painted MDF / cabinet paint: a smooth satin colour with faint roller orange-peel and edge wear */
export function paintTex(c: string, seed = 5) { return once('paint' + c + seed, () => {
  const L = layers(256, 256, 0.5, 0.42), r = R(seed);
  L.g.fillStyle = c; L.g.fillRect(0, 0, 256, 256);
  specks(L, 9000, r, 1.4, (q) => `rgba(${q() > 0.5 ? '255,255,255' : '0,0,0'},0.025)`, 0.06, 0.05);
  for (let i = 0; i < 8; i++) blotch(L, r() * 256, r() * 256, rr(r, 30, 80), `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.03)`, null, 'rgba(255,255,255,0.05)');
  return fin(L, 0.6); }); }

/** woven upholstery fabric (sofa, chairs, cushions): fine twill weave + slub noise. kind: 'linen' | 'velvet' | 'boucle' */
export function fabricTex(c: string, kind: 'linen' | 'velvet' | 'boucle' = 'linen', seed = 7) { return once('fab' + c + kind + seed, () => {
  const L = layers(256, 256, 0.5, kind === 'velvet' ? 0.7 : 0.95), {g, hg} = L, r = R(seed);
  g.fillStyle = c; g.fillRect(0, 0, 256, 256);
  if (kind === 'boucle') specks(L, 7000, r, 3.2, (q) => `rgba(${q() > 0.5 ? '255,255,255' : '0,0,0'},${0.05 + q() * 0.08})`, 0.5);
  else for (let y = 0; y < 256; y += 2) for (let x = 0; x < 256; x += 4) { const on = ((x / 4 + y / 2) % 4) < 2;   // twill
    g.fillStyle = on ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; g.fillRect(x, y, 4, 2); hg.fillStyle = on ? 'rgb(142,142,142)' : 'rgb(118,118,118)'; hg.fillRect(x, y, 4, 2); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`; g.fillRect(0, r() * 256, 256, rr(r, 1, 2)); }   // slubs
  if (kind === 'velvet') for (let i = 0; i < 6; i++) blotch(L, r() * 256, r() * 256, rr(r, 40, 90), 'rgba(255,255,255,0.07)', null, 'rgba(0,0,0,0.12)');
  return fin(L, kind === 'boucle' ? 2.2 : 1.2); }); }

/** white marble / quartz countertop: soft veins */
export function marbleTex(base = '#f1eee8', vein = '#9a948c', seed = 11) { return once('marble' + base + vein, () => {
  const L = layers(512, 512, 0.5, 0.18), {g} = L, r = R(seed);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9; i++) { let x = r() * 512, y = 0; g.strokeStyle = vein; g.globalAlpha = rr(r, 0.15, 0.45); g.lineWidth = rr(r, 0.8, 3);
    g.beginPath(); g.moveTo(x, y); while (y < 512) { x += (r() - 0.5) * 40; y += rr(r, 10, 30); g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1; for (let i = 0; i < 14; i++) blotch(L, r() * 512, r() * 512, rr(r, 40, 120), 'rgba(200,195,188,0.12)');
  specks(L, 3000, r, 1.2, () => 'rgba(120,115,108,0.12)');
  return fin(L, 0.3); }); }

/** kitchen floor: large porcelain tiles with grout */
export function floorTileTex(a = '#d9d2c6', seed = 13) { return once('ftile' + a, () => {
  const L = layers(512, 512, 0.6, 0.35), {g, hg, rg} = L, r = R(seed), n = 2, s = 512 / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = shade(a, (r() - 0.5) * 0.05); g.fillRect(x * s, y * s, s, s);
    for (let i = 0; i < 5; i++) blotch(L, x * s + r() * s, y * s + r() * s, rr(r, 20, 60), `rgba(${r() > 0.5 ? '255,255,255' : '90,80,70'},0.08)`); }
  g.fillStyle = '#9b948a'; hg.fillStyle = 'rgb(40,40,40)'; rg.fillStyle = gray(0.9);
  for (let k = 0; k <= n; k++) { for (const ctx of [g, hg, rg]) { ctx.fillRect(k * s - 3, 0, 6, 512); ctx.fillRect(0, k * s - 3, 512, 6); } }
  return fin(L, 1.5); }); }

/** brushed steel (appliances) */
export function brushedTex(c = '#c9ced6') { return once('brush' + c, () => {
  const L = layers(256, 256, 0.5, 0.3), {g, hg} = L, r = R(17); g.fillStyle = c; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) { const v = r(); g.fillStyle = `rgba(${v > 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.05})`; g.fillRect(0, y, 256, 1); hg.fillStyle = gray(0.45 + v * 0.1); hg.fillRect(0, y, 256, 1); }
  return fin(L, 0.4); }); }

/** soft leather (armchair) */
export function leatherTex(c: string) { return once('leather' + c, () => {
  const L = layers(256, 256, 0.5, 0.5), r = R(19); L.g.fillStyle = c; L.g.fillRect(0, 0, 256, 256);
  specks(L, 5000, r, 2.4, (q) => `rgba(0,0,0,${0.03 + q() * 0.05})`, -0.4, 0.1);
  for (let i = 0; i < 10; i++) blotch(L, r() * 256, r() * 256, rr(r, 30, 70), 'rgba(255,240,220,0.07)', null, 'rgba(0,0,0,0.15)');
  return fin(L, 1.4); }); }

/** world-scale box-projected UVs: 1 UV unit = `size` metres (so textures keep the same scale on every piece).
 *  grainY: on side faces the texture's vertical (grain) follows the longest edge of the piece */
export function boxUV(geo: THREE.BufferGeometry, size = 1, grainAlongLongest = true) {
  geo.computeBoundingBox(); const bb = geo.boundingBox!, dx = bb.max.x - bb.min.x, dy = bb.max.y - bb.min.y, dz = bb.max.z - bb.min.z;
  const p = geo.attributes.position as THREE.BufferAttribute, n = geo.attributes.normal as THREE.BufferAttribute, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u: number, v: number;
    if (ay >= ax && ay >= az) { if (grainAlongLongest && dx > dz) { u = z; v = x; } else { u = x; v = z; } }   // top / bottom: grain along the long side
    else if (ax >= az) { if (grainAlongLongest && dz > dy) { u = y; v = z; } else { u = z; v = y; } }
    else { if (grainAlongLongest && dx > dy) { u = y; v = x; } else { u = x; v = y; } }
    uv[i * 2] = u / size; uv[i * 2 + 1] = v / size; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}

// ------------------------------------------------------------------ v3 (2026-11-30, "not cheap" pass): floors, tiles, wallpapers, rugs, small detail maps
/** engineered oak floor: narrow boards (10 per tile), staggered butt joints, soft grain, per-board tone, satin varnish. tile = 2 m */
export function oakFloorTex(tone = '#b48a5e', seed = 21) { return once('oakf' + tone + seed, () => {
  const S = 1024, L = layers(S, S, 0.62, 0.42), {g, hg, rg} = L, r = R(seed), nb = 10, bw = S / nb;
  for (let b = 0; b < nb; b++) { let y = -r() * 500; const x0 = b * bw;
    while (y < S) { const len = rr(r, 320, 760), k = (r() - 0.5) * 0.11, hue = (r() - 0.5) * 0.015;
      const c = new THREE.Color(tone); c.offsetHSL(hue, (r() - 0.5) * 0.06, k); const cs = '#' + c.getHexString();
      const seg = (yy: number, hh: number) => { g.fillStyle = cs; g.fillRect(x0, yy, bw, hh); rg.fillStyle = gray(rr(r, 0.34, 0.5)); rg.fillRect(x0, yy, bw, hh); };
      seg(y, len); if (y + len > S) seg(y - S, len); if (y < 0) seg(y + S, len);
      // grain: long gently wavy lines (cathedral figure on some boards)
      const cat = r() < 0.4;
      for (let i = 0; i < 22; i++) { const gx = x0 + 3 + r() * (bw - 6), amp = rr(r, 0.5, 2.5), fr2 = rr(r, 0.004, 0.012), ph = r() * 7;
        g.strokeStyle = r() > 0.3 ? 'rgba(70,40,18,1)' : 'rgba(255,236,205,1)'; g.globalAlpha = rr(r, 0.06, 0.16); g.lineWidth = rr(r, 0.6, 1.8);
        for (const off of [0, -S, S]) { g.beginPath(); for (let yy = y; yy <= y + len; yy += 10) { const xx = gx + Math.sin(yy * fr2 + ph) * amp; yy === y ? g.moveTo(xx, yy + off) : g.lineTo(xx, yy + off); } g.stroke(); } }
      if (cat) { const cx = x0 + bw / 2 + rr(r, -8, 8), cy = y + len * rr(r, 0.3, 0.7); g.globalAlpha = 0.13; g.strokeStyle = 'rgba(80,45,20,1)'; g.lineWidth = 1.2;
        for (let q = 1; q < 6; q++) { g.beginPath(); g.ellipse(cx, cy, q * 7, q * 34, 0, 0, 7); g.stroke(); } }
      g.globalAlpha = 1;
      // butt joint
      for (const yy of [y, y + S, y - S]) { g.fillStyle = 'rgba(40,22,10,0.55)'; g.fillRect(x0, yy, bw, 2); hg.fillStyle = 'rgb(25,25,25)'; hg.fillRect(x0, yy, bw, 3); }
      y += len; }
    // long seam: thin dark line + micro bevel highlight
    g.fillStyle = 'rgba(35,18,8,0.5)'; g.fillRect(x0, 0, 2, S); g.fillStyle = 'rgba(255,240,215,0.12)'; g.fillRect(x0 + 2, 0, 1.5, S);
    hg.fillStyle = 'rgb(30,30,30)'; hg.fillRect(x0, 0, 3, S); rg.fillStyle = gray(0.75); rg.fillRect(x0, 0, 3, S); }
  for (let i = 0; i < 10; i++) blotch(L, r() * S, r() * S, rr(r, 90, 220), `rgba(${r() > 0.5 ? '255,240,215' : '50,28,10'},0.05)`, null, r() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)');
  specks(L, 1600, r, 1.3, () => 'rgba(40,20,8,0.16)');
  return fin(L, 1.4); }); }

/** subway / metro tiles (running bond), glossy, with grout. tile = 0.6 m: 4 x 8 bricks (15 x 7.5 cm) */
export function subwayTex(c = '#eef0ea', grout = '#c9c6bc', seed = 23) { return once('subway' + c + grout, () => {
  const S = 512, L = layers(S, S, 0.2, 0.9), {g, hg, rg} = L, r = R(seed), tw = S / 4, th = S / 8;
  g.fillStyle = grout; g.fillRect(0, 0, S, S); hg.fillStyle = gray(0.15); hg.fillRect(0, 0, S, S);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const px = x * tw + (y % 2 ? tw / 2 : 0) + 3, py = y * th + 3, w = tw - 6, h = th - 6;
    const col = new THREE.Color(c); col.offsetHSL((r() - 0.5) * 0.01, 0, (r() - 0.5) * 0.05);
    const gr = g.createLinearGradient(px, py, px, py + h); gr.addColorStop(0, '#' + col.clone().offsetHSL(0, 0, 0.03).getHexString()); gr.addColorStop(1, '#' + col.clone().offsetHSL(0, 0, -0.03).getHexString());
    g.fillStyle = gr; g.fillRect(px, py, w, h); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(px + 2, py + 2, w - 4, 2);
    const hgr = hg.createLinearGradient(px, py, px, py + h); hgr.addColorStop(0, 'rgb(150,150,150)'); hgr.addColorStop(0.2, 'rgb(225,225,225)'); hgr.addColorStop(0.8, 'rgb(225,225,225)'); hgr.addColorStop(1, 'rgb(150,150,150)');
    hg.fillStyle = hgr; hg.fillRect(px, py, w, h); rg.fillStyle = gray(rr(r, 0.12, 0.22)); rg.fillRect(px, py, w, h); }
  return fin(L, 2.2); }); }

/** wallpaper. 'botanical' = soft sage with little leaf sprigs; 'kids' = powder blue with tiny stars + clouds; 'stripe' = warm cream pinstripe. tile = 0.7 m */
export function wallpaperTex(kind: 'botanical' | 'kids' | 'stripe', seed = 27) { return once('wp' + kind + seed, () => {
  const S = 512, L = layers(S, S, 0.5, 0.88), {g, hg} = L, r = R(seed);
  const base = kind === 'botanical' ? '#c9d3bd' : kind === 'kids' ? '#a9c6e0' : '#efe4d0'; g.fillStyle = base; g.fillRect(0, 0, S, S);
  if (kind === 'stripe') for (let x = 0; x < S; x += 32) { g.fillStyle = 'rgba(160,120,80,0.12)'; g.fillRect(x, 0, 3, S); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 12, 0, 8, S); }
  const motif = (x: number, y: number, k: number) => {
    if (kind === 'botanical') { const a = rr(r, -0.6, 0.6); g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = 'rgba(90,110,80,0.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 26); g.quadraticCurveTo(4, 0, 0, -26); g.stroke();
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { g.fillStyle = i % 2 ? 'rgba(110,135,95,0.55)' : 'rgba(245,240,225,0.55)'; g.beginPath(); g.ellipse(s * 8, 18 - i * 10, 8, 3.5, s * 0.7, 0, 7); g.fill(); }
      g.restore(); hg.fillStyle = 'rgba(255,255,255,0.25)'; hg.beginPath(); hg.arc(x, y, 18, 0, 7); hg.fill(); }
    else if (kind === 'kids') { if (k % 3 === 0) { g.fillStyle = 'rgba(255,255,255,0.75)'; for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(x - 14 + q * 9, y + (q % 2 ? -5 : 0), 9 - Math.abs(q - 1.5) * 1.5, 0, 7); g.fill(); } }
      else { const s = rr(r, 5, 8); g.fillStyle = k % 3 === 1 ? 'rgba(255,236,160,0.95)' : 'rgba(255,255,255,0.85)'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? s * 0.45 : s; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); } }
  };
  if (kind !== 'stripe') { let k = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) { const px = (x + (y % 2) * 0.5) * S / 6 + rr(r, -8, 8), py = (y + 0.5) * S / 8 + rr(r, -6, 6); wrap(L, px, py, 30, 30, (ox, oy) => motif(px + ox, py + oy, k)); k++; } }
  specks(L, 8000, r, 1.4, (q) => `rgba(${q() > 0.5 ? '255,255,255' : '0,0,0'},0.025)`, 0.12);
  return fin(L, 1.2); }); }

/** rectangular area rug with border + field pattern + fringe-friendly ends. pal = [field, border, motif, accent] */
export function rugRectTex(pal: string[], kind: 'geo' | 'kilim' | 'soft' = 'geo', seed = 29) { return once('rugr' + pal.join() + kind, () => {
  const W = 512, Hh = 512, L = layers(W, Hh, 0.6, 1.0), {g, hg} = L, r = R(seed);
  g.fillStyle = pal[1]; g.fillRect(0, 0, W, Hh); g.fillStyle = pal[0]; g.fillRect(34, 34, W - 68, Hh - 68);
  g.strokeStyle = pal[2]; g.lineWidth = 6; g.strokeRect(20, 20, W - 40, Hh - 40); g.strokeStyle = pal[3]; g.lineWidth = 3; g.strokeRect(44, 44, W - 88, Hh - 88);
  if (kind === 'geo' || kind === 'kilim') { for (let y = 80; y < Hh - 60; y += 64) for (let x = 80; x < W - 60; x += 64) { const k = ((x + y) / 64) % 2;
      g.fillStyle = k ? pal[2] : pal[3]; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x, y - 20); g.lineTo(x + 20, y); g.lineTo(x, y + 20); g.lineTo(x - 20, y); g.fill();
      if (kind === 'kilim') { g.fillStyle = pal[1]; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.fill(); } g.globalAlpha = 1; } }
  else { for (let k = 0; k < 18; k++) { g.fillStyle = [pal[2], pal[3]][k % 2]; g.globalAlpha = 0.5; g.beginPath(); g.arc(70 + r() * (W - 140), 70 + r() * (Hh - 140), 10 + r() * 22, 0, 7); g.fill(); } g.globalAlpha = 1; }
  for (let y = 0; y < Hh; y += 3) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`; g.fillRect(0, y, W, 1); hg.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.1})`; hg.fillRect(0, y, W, 1); }
  specks(L, 22000, r, 1.6, (q) => `rgba(${q() > 0.5 ? '255,250,240' : '40,25,15'},${0.04 + q() * 0.08})`, 0.4);
  return fin(L, 2.4); }); }

/** round braided-look rug in soft colours (kids room) */
export function rugRoundTex(pal: string[], seed = 31) { return once('rugo' + pal.join(), () => {
  const S = 512, L = layers(S, S, 0.6, 1.0), {g, hg} = L, r = R(seed); g.fillStyle = pal[0]; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 22; k++) { const rad = 250 - k * 11; if (rad < 6) break; g.strokeStyle = pal[k % pal.length]; g.lineWidth = 11; g.beginPath(); g.arc(256, 256, rad, 0, 7); g.stroke();
    hg.strokeStyle = 'rgb(200,200,200)'; hg.lineWidth = 7; hg.beginPath(); hg.arc(256, 256, rad, 0, 7); hg.stroke();
    for (let a = 0; a < 6.28; a += 0.08 * (250 / Math.max(rad, 40))) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.save(); g.translate(256 + Math.cos(a) * rad, 256 + Math.sin(a) * rad); g.rotate(a + (k % 2 ? 0.6 : -0.6)); g.fillRect(-1, -5, 2, 10); g.restore(); } }
  specks(L, 9000, r, 1.4, (q) => `rgba(${q() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`, 0.3);
  const p = pbr(L, 2.4, 1, 1); p.map.wrapS = p.map.wrapT = THREE.ClampToEdgeWrapping; p.map.userData.pbr = {n: p.normalMap, r: p.roughnessMap}; return p.map; }); }

/** book spine: neutral white with title bands (tinted per instance) */
export function spineTex() { return once('spine', () => { const L = layers(64, 128, 0.5, 0.7), {g} = L, r = R(33); g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, 64, 128);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 14, 64, 4); g.fillRect(0, 108, 64, 4); g.fillStyle = 'rgba(255,240,200,0.75)'; g.fillRect(12, 40, 40, 6); g.fillRect(16, 52, 32, 4);
  specks(L, 600, r, 1.2, () => 'rgba(0,0,0,0.05)'); return fin(L, 0.8); }); }

/** leaf: light vein pattern (tinted per instance) */
export function leafTex() { return once('leaf', () => { const L = layers(128, 256, 0.5, 0.55), {g, hg} = L; const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, '#c9c9c9'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#c9c9c9');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 256); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 0); g.stroke();
  g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,0.55)'; for (let y = 30; y < 250; y += 22) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * 30, y - 8, 64 + s * 60, y - 30); g.stroke(); }
  hg.strokeStyle = 'rgb(90,90,90)'; hg.lineWidth = 4; hg.beginPath(); hg.moveTo(64, 256); hg.lineTo(64, 0); hg.stroke(); return fin(L, 1.5); }); }

/** soft knit (throws) / quilted bedding pattern. kind 'knit' = cable-ish chunky knit; 'stars' = duvet print */
export function knitTex(c: string, kind: 'knit' | 'stars' | 'check' = 'knit', c2 = '#ffffff', seed = 35) { return once('knit' + c + kind + c2, () => {
  const S = 256, L = layers(S, S, 0.5, 0.95), {g, hg} = L, r = R(seed); g.fillStyle = c; g.fillRect(0, 0, S, S);
  if (kind === 'knit') for (let y = 0; y < S; y += 12) for (let x = 0; x < S; x += 10) { for (const s of [-1, 1]) { g.fillStyle = `rgba(255,255,255,${0.06 + r() * 0.05})`; g.beginPath(); g.ellipse(x + 5 + s * 2.4, y + 6, 2.6, 5.5, s * 0.5, 0, 7); g.fill();
      hg.fillStyle = 'rgb(220,220,220)'; hg.beginPath(); hg.ellipse(x + 5 + s * 2.4, y + 6, 2.4, 5.2, s * 0.5, 0, 7); hg.fill(); } hg.fillStyle = 'rgb(60,60,60)'; hg.fillRect(x, y, 1, 12); }
  else if (kind === 'check') { for (let k = 0; k < S; k += 64) { g.fillStyle = c2; g.globalAlpha = 0.35; g.fillRect(k, 0, 24, S); g.fillRect(0, k, S, 24); } g.globalAlpha = 1; }
  else for (let k = 0; k < 14; k++) { const x = r() * S, y = r() * S, s = rr(r, 5, 9); wrap(L, x, y, s, s, (ox, oy) => { g.fillStyle = c2; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? s * 0.45 : s; g.lineTo(x + ox + Math.cos(a) * q, y + oy + Math.sin(a) * q); } g.fill(); }); }
  for (let y = 0; y < S; y += 2) { g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.03})`; g.fillRect(0, y, S, 1); }
  return fin(L, 1.6); }); }
