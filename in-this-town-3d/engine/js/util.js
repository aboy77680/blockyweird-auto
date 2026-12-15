// Shared helpers: math, easing, seeded random, procedural canvas textures, materials, mesh helpers.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, x) => (b === a ? (x >= b ? 1 : 0) : clamp((x - a) / (b - a)));
export const smooth = t => t * t * (3 - 2 * t);
export const E = {
  linear: t => t,
  in: t => t * t * t,
  out: t => 1 - Math.pow(1 - t, 3),
  inout: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  sine: t => .5 - .5 * Math.cos(Math.PI * t),
  back: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  elastic: t => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI) / 3) + 1),
  expoIn: t => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
};
export function rng(seed) {
  let s = seed | 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const hash = (str) => { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const toV = (a) => (a instanceof THREE.Vector3 ? a.clone() : Array.isArray(a) ? V(a[0] || 0, a[1] || 0, a[2] || 0) : V());
export const deg = d => d * Math.PI / 180;
export const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
export const noise1 = (t, s = 0) => Math.sin(t * 1.31 + s) * .5 + Math.sin(t * 2.71 + s * 1.7) * .3 + Math.sin(t * 5.13 + s * 2.3) * .2;
export const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
export function shade(hex, amt) { const c = new THREE.Color(hex); const hs = {}; c.getHSL(hs); c.setHSL(hs.h, hs.s, clamp(hs.l + amt)); return '#' + c.getHexString(); }

// ---------- canvas textures
export function canvasTex(w, h, draw, { repeat = 0, srgb = true, rx, ry } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat || rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx ?? repeat, ry ?? rx ?? repeat); }
  return t;
}
// layered value noise painted on a canvas (cheap fBm): small random grids upscaled with smoothing
export function fbm(g, w, h, seed, { octaves = 5, base = 4, alpha = .5, dark = '#000', light = '#fff', amt = 1 } = {}) {
  const r = rng(seed);
  for (let o = 0; o < octaves; o++) {
    const n = base * Math.pow(2, o); const c = document.createElement('canvas'); c.width = n; c.height = n; const cg = c.getContext('2d');
    const id = cg.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = r() * 255; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; } cg.putImageData(id, 0, 0);
    // tileable: draw 3x3 so the upscaled edges wrap
    g.save(); g.globalAlpha = alpha * amt * Math.pow(.62, o); g.globalCompositeOperation = 'overlay'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) g.drawImage(c, dx * w, dy * h, w, h);
    g.restore();
  }
  void dark; void light;
}
export function speckle(g, w, h, seed, n, colors, rmin = 1, rmax = 3) {
  const r = rng(seed); for (let i = 0; i < n; i++) { g.fillStyle = colors[(r() * colors.length) | 0]; const s = rmin + r() * (rmax - rmin); g.beginPath(); g.ellipse(r() * w, r() * h, s, s * (.6 + r() * .8), r() * 3, 0, 7); g.fill(); }
}
export function noiseFill(base, amt, seed, blotch = 0) {
  return (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    fbm(g, w, h, seed + 1, { amt: blotch ? .9 : .5 });
    const id = g.getImageData(0, 0, w, h);
    for (let i = 0; i < id.data.length; i += 4) { const n = (r() - .5) * amt; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
    g.putImageData(id, 0, 0);
  };
}
const texCache = {};
export function tex(name, rep = 1, ry) {
  const k = name + rep + ':' + ry; if (texCache[k]) return texCache[k];
  const o = { repeat: rep, ry };
  const T = {
    asphalt: () => canvasTex(512, 512, (g, w, h) => { noiseFill('#5d6168', 22, 3, 1)(g, w, h); speckle(g, w, h, 4, 900, ['#7b8088', '#4a4e55', '#8d9199'], .6, 1.6); }, o),
    grass: () => canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#5fae3c'; g.fillRect(0, 0, w, h); fbm(g, w, h, 5, { amt: 1.3, base: 3 });
      const r = rng(6); for (let i = 0; i < 7000; i++) { const x = r() * w, y = r() * h, l = 3 + r() * 7; g.strokeStyle = r() < .5 ? `hsla(${95 + r() * 25},${55 + r() * 20}%,${30 + r() * 22}%,.55)` : `hsla(${80 + r() * 20},60%,${50 + r() * 15}%,.45)`; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 3, y - l); g.stroke(); }
    }, o),
    lawn: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#62b33d'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,160,.06)' : 'rgba(0,40,0,.06)'; g.fillRect(0, i * h / 8, w, h / 8); } fbm(g, w, h, 15, { amt: .8 }); const r = rng(16); for (let i = 0; i < 5000; i++) { g.fillStyle = `hsla(${90 + r() * 30},60%,${30 + r() * 30}%,.5)`; g.fillRect(r() * w, r() * h, 1.2, 3 + r() * 4); } }, o),
    dirt: () => canvasTex(256, 256, (g, w, h) => { noiseFill('#9b7a52', 30, 6, 1)(g, w, h); speckle(g, w, h, 7, 300, ['#7a5a38', '#b8976a'], .8, 2.4); }, o),
    sand: () => canvasTex(512, 512, (g, w, h) => { noiseFill('#ecd39b', 18, 61, 1)(g, w, h); const r = rng(62); g.strokeStyle = 'rgba(160,120,60,.12)'; g.lineWidth = 3; for (let i = 0; i < 22; i++) { const y = r() * h; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * .03 + i) * 6); g.stroke(); } speckle(g, w, h, 63, 600, ['#d6b97a', '#fff3d0', '#b89a64'], .5, 1.5); }, o),
    concrete: () => canvasTex(256, 256, (g, w, h) => { noiseFill('#c4c7cc', 14, 7, 1)(g, w, h); g.strokeStyle = 'rgba(90,95,100,.35)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); }, o),
    sidewalk: () => canvasTex(256, 256, (g, w, h) => { noiseFill('#d3d3cf', 12, 71, 1)(g, w, h); g.strokeStyle = 'rgba(110,110,105,.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); g.strokeRect(1, 1, w - 2, h - 2); }, o),
    carpet: () => canvasTex(256, 256, noiseFill('#6c7a92', 22, 8, 1), o),
    rug: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#b8463c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f2d28a'; g.lineWidth = 18; g.strokeRect(30, 30, w - 60, h - 60); g.lineWidth = 6; g.strokeRect(70, 70, w - 140, h - 140); g.fillStyle = '#2f4f7a'; g.beginPath(); g.ellipse(w / 2, h / 2, 120, 80, 0, 0, 7); g.fill(); fbm(g, w, h, 9, { amt: .4 }); }, o),
    stone: () => canvasTex(256, 256, (g, w, h) => { noiseFill('#a7adb5', 26, 9, 1)(g, w, h); g.strokeStyle = 'rgba(60,64,70,.35)'; g.lineWidth = 2; for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 24; x < w; x += 48) g.strokeRect(x, y, 48, 32); }, o),
    cobble: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#6e6a66'; g.fillRect(0, 0, w, h); const r = rng(81); for (let y = 0; y < h; y += 40) for (let x = (y / 40 % 2) * 30; x < w + 40; x += 60) { g.fillStyle = `hsl(${25 + r() * 20},${8 + r() * 10}%,${52 + r() * 16}%)`; g.beginPath(); g.roundRect(x - 27 + r() * 3, y + 3, 54, 34, 10); g.fill(); } fbm(g, w, h, 82, { amt: .5 }); }, o),
    brick: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d8d0c4'; g.fillRect(0, 0, w, h); const r = rng(12); for (let y = 0; y < h; y += 24) for (let x = (y / 24 % 2) * 26 - 26; x < w; x += 52) { g.fillStyle = `hsl(${8 + r() * 10},${48 + r() * 15}%,${40 + r() * 10}%)`; g.fillRect(x + 2, y + 2, 48, 20); } fbm(g, w, h, 13, { amt: .4 }); }, o),
    wood: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#a0623a'; g.fillRect(0, 0, w, h); const r = rng(21); for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(60,30,10,${.1 + r() * .2})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + r() * 8 - 4, w * .6, y + r() * 8 - 4, w, y); g.stroke(); } }, o),
    planks: () => canvasTex(512, 512, (g, w, h) => { const r = rng(31); for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(30,${42 + r() * 10}%,${50 + r() * 8}%)`; g.fillRect(0, i * 64, w, 64); for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(90,50,20,${.08 + r() * .12})`; g.lineWidth = 1; g.beginPath(); const yy = i * 64 + r() * 64; g.moveTo(0, yy); g.lineTo(w, yy + (r() - .5) * 6); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, i * 64, w, 3); for (let k = 0; k < 2; k++) g.fillRect(r() * w, i * 64, 3, 64); } }, o),
    tiles: () => canvasTex(256, 256, (g, w, h) => { noiseFill('#eef0f2', 8, 41, 1)(g, w, h); g.strokeStyle = '#c3c8ce'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } }, o),
    linoleum: () => canvasTex(256, 256, (g, w, h) => { const r = rng(44); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#e8e4da' : '#d5d0c4'; g.fillRect(x * 64, y * 64, 64, 64); } speckle(g, w, h, 45, 500, ['#b8b2a4', '#f4f1ea', '#a39d90'], .5, 1.4); void r; }, o),
    checker: () => canvasTex(256, 256, (g, w, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#d9c79a' : '#bfa877'; g.fillRect(x * 64, y * 64, 64, 64); } }, o),
    siding: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 21) { const gr = g.createLinearGradient(0, y, 0, y + 21); gr.addColorStop(0, 'rgba(0,0,0,.14)'); gr.addColorStop(.25, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(255,255,255,.06)'); g.fillStyle = gr; g.fillRect(0, y, w, 21); } }, o),
    shingles: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const r = rng(51); for (let y = 0; y < h; y += 26) for (let x = (y / 26 % 2) * 16 - 16; x < w; x += 32) { g.fillStyle = `rgba(0,0,0,${.03 + r() * .12})`; g.fillRect(x + 1, y + 1, 30, 24); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + 23, 32, 3); } }, o),
    plaster: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); fbm(g, w, h, 91, { amt: .35 }); }, o),
    leaves: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const r = rng(101); for (let i = 0; i < 900; i++) { const v = 150 + r() * 105 | 0; g.fillStyle = `rgb(${v * .9 | 0},${v},${v * .8 | 0})`; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 5, 2 + r() * 3, r() * 3, 0, 7); g.fill(); } }, o),
    bark: () => canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const r = rng(111); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(0,0,0,${.1 + r() * .25})`; g.lineWidth = 1 + r() * 3; const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - .5) * 20, h * .3, x + (r() - .5) * 20, h * .7, x, h); g.stroke(); } }, o),
    metal: () => canvasTex(256, 256, (g, w, h) => { noiseFill('#c8ccd2', 10, 121, 1)(g, w, h); for (let i = 0; i < 200; i++) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, Math.random() * h, w, 1); } }, o),
    water: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const r = rng(131); for (let i = 0; i < 600; i++) { g.strokeStyle = `rgba(255,255,255,${.2 + r() * .4})`; g.fillStyle = 'rgba(0,40,80,.06)'; const x = r() * w, y = r() * h, s = 6 + r() * 30; g.beginPath(); g.ellipse(x, y, s, s * .25, 0, 0, 7); g.fill(); } fbm(g, w, h, 132, { amt: .6 }); }, o),
  };
  texCache[k] = (T[name] || T.concrete)();
  return texCache[k];
}

// ---------- fabric patterns for clothes (full-coverage textures on torso / limbs)
const fabCache = {};
export function fabric(kind, main, accent = '#ffffff', third = '#222222') {
  const key = [kind, main, accent, third].join('|'); if (fabCache[key]) return fabCache[key];
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = main; g.fillRect(0, 0, w, h);
    switch (kind) {
      case 'plaid': {
        g.globalAlpha = .55; g.fillStyle = third; for (let x = 0; x < w; x += 64) g.fillRect(x + 16, 0, 26, h); for (let y = 0; y < h; y += 64) g.fillRect(0, y + 16, w, 26);
        g.globalAlpha = .5; g.fillStyle = accent; for (let x = 0; x < w; x += 64) g.fillRect(x + 50, 0, 5, h); for (let y = 0; y < h; y += 64) g.fillRect(0, y + 50, w, 5);
        g.globalAlpha = .12; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1; break;
      }
      case 'stripes': g.fillStyle = accent; for (let y = 0; y < h; y += 48) g.fillRect(0, y, w, 20); break;
      case 'denim': { const r = rng(141); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(255,255,255,${r() * .08})`; g.fillRect(r() * w, r() * h, 4, 1); } fbm(g, w, h, 142, { amt: .35 }); break; }
      case 'knit': { g.globalAlpha = .12; g.fillStyle = '#000'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 3, h); g.globalAlpha = 1; break; }
      case 'camo': { const r = rng(151); for (let i = 0; i < 40; i++) { g.fillStyle = [accent, third, shade(main, -.12)][i % 3]; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 30, 10 + r() * 18, r() * 3, 0, 7); g.fill(); } break; }
      case 'dots': { g.fillStyle = accent; for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 16; x < w; x += 32) { g.beginPath(); g.arc(x + 8, y + 8, 5, 0, 7); g.fill(); } break; }
      default: { fbm(g, w, h, 161, { amt: .18 }); }
    }
  }, { repeat: 1 });
  fabCache[key] = t; return t;
}

// ---------- materials & mesh helpers
const matCache = {};
export function M(color, opts = {}) {
  const k = color + JSON.stringify(opts, (key, v) => (v && v.isTexture ? v.uuid : v));
  if (!matCache[k]) matCache[k] = new THREE.MeshStandardMaterial({ color, roughness: .62, metalness: 0, ...opts });
  return matCache[k];
}
// textured material: color multiplies a procedural texture
export const MT = (color, texName, rep = 1, opts = {}, ry) => M(color, { map: tex(texName, rep, ry), ...opts });
export function mesh(geo, mat, cast = true, recv = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m; }
export function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) { const m = mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
export function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, parent, seg = 24) { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
export function sph(r, mat, x = 0, y = 0, z = 0, parent, seg = 18) { const m = mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * .7 | 0)), mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
export function emissive(color, intensity = 1) { return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: .4 }); }
export function textPlane(w, h, draw, { px = 256, emissiveI = 0 } = {}) {
  const t = canvasTex(Math.round(px * w / h), px, draw);
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: .8, emissive: emissiveI ? '#ffffff' : '#000000', emissiveMap: emissiveI ? t : null, emissiveIntensity: emissiveI });
  return mesh(new THREE.PlaneGeometry(w, h), mat, false, true);
}
export function fitText(g, lines, w, h, { font = "'BS Black'", color = '#fff', maxSize = 120, lineGap = 1.08 } = {}) {
  let size = maxSize; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (; size > 8; size -= 2) { g.font = `900 ${size}px ${font}`; const wide = Math.max(...lines.map(l => g.measureText(l).width)); if (wide < w * .9 && lines.length * size * lineGap < h * .9) break; }
  g.fillStyle = color; const total = lines.length * size * lineGap;
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 - total / 2 + size * lineGap * (i + .5)));
  return size;
}
// soft round shadow texture (contact shadows under feet / props)
export const blobTex = (() => { let t; return () => t || (t = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(.5, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { srgb: false })); })();
export function blob(w, d, parent, x = 0, z = 0, y = .03, opacity = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1; if (parent) parent.add(m); return m;
}
