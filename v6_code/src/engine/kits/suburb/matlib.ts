// ENGINE kit suburb / matlib (2026-11-29, material quality pass): shared helpers for procedural PBR-ish textures.
// Every texture is painted into THREE canvases at once: colour, height (-> normalMap via Sobel) and roughness (-> roughnessMap).
// Also: wrapped blotches (tile-safe), a world-space "breakup" shader patch (kills tiling + bakes wall-base grime), an equirect env.
import * as THREE from 'three';

export type Cv = CanvasRenderingContext2D;
export const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
export const R = (s: number) => () => ((s = (s * 16807 + 11) % 2147483647) / 2147483647);
export const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
export const hsl = (hex: string, dh: number, ds: number, dl: number) => { const c = new THREE.Color(hex); c.offsetHSL(dh, ds, dl); return '#' + c.getHexString(); };
export const gray = (v: number) => { const n = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${n},${n},${n})`; };
export const seedOf = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 2147483000; return h + 1; };

/** a set of three painting contexts that share one coordinate system */
export type Layers = {w: number; h: number; c: HTMLCanvasElement; hc: HTMLCanvasElement; rc: HTMLCanvasElement; g: Cv; hg: Cv; rg: Cv};
export function layers(w: number, h: number, height0 = 0.5, rough0 = 0.8): Layers {
  const [c, g] = cv(w, h), [hc, hg] = cv(w, h), [rc, rg] = cv(w, h);
  hg.fillStyle = gray(height0); hg.fillRect(0, 0, w, h); rg.fillStyle = gray(rough0); rg.fillRect(0, 0, w, h);
  return {w, h, c, hc, rc, g, hg, rg};
}
/** run a draw op on one context, repeated at wrap offsets so that anything crossing the border tiles seamlessly */
export function wrap(L: Layers, x: number, y: number, rx: number, ry: number, fn: (dx: number, dy: number) => void) {
  for (const ox of [-L.w, 0, L.w]) for (const oy of [-L.h, 0, L.h]) { if (x + ox + rx < 0 || x + ox - rx > L.w || y + oy + ry < 0 || y + oy - ry > L.h) continue; fn(ox, oy); }
}
/** soft round blotch on any contexts (colour rgba string per layer; pass null to skip a layer) */
export function blotch(L: Layers, x: number, y: number, rad: number, col: string | null, hcol: string | null = null, rcol: string | null = null) {
  wrap(L, x, y, rad, rad, (ox, oy) => {
    for (const [g, s] of [[L.g, col], [L.hg, hcol], [L.rg, rcol]] as [Cv, string | null][]) { if (!s) continue;
      const m = s.match(/rgba?\(([^)]+)\)/)![1].split(',').map(Number), a = m.length > 3 ? m[3] : 1;
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad); gr.addColorStop(0, `rgba(${m[0]},${m[1]},${m[2]},${a})`); gr.addColorStop(1, `rgba(${m[0]},${m[1]},${m[2]},0)`);
      g.fillStyle = gr; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2); }
  });
}
/** random small specks (aggregate / grain) */
export function specks(L: Layers, n: number, r: () => number, size: number, col: (r: () => number) => string | null, hv = 0.0, rv = 0.0) {
  for (let i = 0; i < n; i++) { const x = r() * L.w, y = r() * L.h, s = size * (0.6 + r() * 0.9); const cc = col(r);
    wrap(L, x, y, s, s, (ox, oy) => { if (cc) { L.g.fillStyle = cc; L.g.fillRect(x + ox, y + oy, s, s); }
      if (hv) { L.hg.fillStyle = `rgba(${hv > 0 ? 255 : 0},${hv > 0 ? 255 : 0},${hv > 0 ? 255 : 0},${Math.abs(hv)})`; L.hg.fillRect(x + ox, y + oy, s, s); }
      if (rv) { L.rg.fillStyle = `rgba(${rv > 0 ? 255 : 0},${rv > 0 ? 255 : 0},${rv > 0 ? 255 : 0},${Math.abs(rv)})`; L.rg.fillRect(x + ox, y + oy, s, s); } }); }
}

function mk(c: HTMLCanvasElement, srgb: boolean, rx: number, ry: number) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
/** height canvas -> tangent-space normal map canvas (wraps around, so it tiles) */
export function normalFrom(hc: HTMLCanvasElement, strength: number) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d')!.getImageData(0, 0, w, h).data, [nc, ng] = cv(w, h), out = ng.createImageData(w, h), o = out.data;
  const H = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4; o[i] = (nx * 0.5 + 0.5) * 255; o[i + 1] = (ny * 0.5 + 0.5) * 255; o[i + 2] = (nz * 0.5 + 0.5) * 255; o[i + 3] = 255; }
  ng.putImageData(out, 0, 0); return nc;
}
export type PBR = {map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture};
/** layers -> textures. repeat applies to all three */
export function pbr(L: Layers, nStrength = 2.5, rx = 1, ry = 1): PBR {
  return {map: mk(L.c, true, rx, ry), normalMap: mk(normalFrom(L.hc, nStrength), false, rx, ry), roughnessMap: mk(L.rc, false, rx, ry)};
}
/** keep the normal / roughness canvases of a kind, but give each colour its own albedo (saves memory) */
export function clonePBR(p: PBR, colorCanvas: HTMLCanvasElement, rx = 1, ry = 1): PBR {
  const m = mk(colorCanvas, true, rx, ry); const n = p.normalMap.clone(), r = p.roughnessMap.clone(); n.needsUpdate = r.needsUpdate = true; n.repeat.set(rx, ry); r.repeat.set(rx, ry);
  return {map: m, normalMap: n, roughnessMap: r};
}
export const texOf = mk;

// ------------------------------------------------------------------------------- world-space breakup shader patch
/** Multiplies albedo by low-frequency world-space noise (kills tile repetition) and, optionally, darkens the base of walls (grime) /
 *  road wheel tracks / manholes. Albedo only: lighting is untouched. */
export function breakup(m: THREE.MeshStandardMaterial, o: {amp?: number; scale?: number; grime?: number; road?: boolean; hue?: number; seed?: number; rain?: number} = {}) {
  const amp = o.amp ?? 0.18, sc = o.scale ?? 0.35, grime = o.grime ?? 0, road = !!o.road, seed = o.seed ?? 1, hue = o.hue ?? 0, rain = o.rain ?? 0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBA = {value: amp}; sh.uniforms.uBS = {value: sc}; sh.uniforms.uBG = {value: grime}; sh.uniforms.uBSeed = {value: seed}; sh.uniforms.uBH = {value: hue};
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform float uBA; uniform float uBS; uniform float uBG; uniform float uBSeed; uniform float uBH;
float bh(vec3 p){ p = fract(p * 0.3183099 + 0.1 + uBSeed * 0.137); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bh(i), bh(i + vec3(1,0,0)), f.x), mix(bh(i + vec3(0,1,0)), bh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(bh(i + vec3(0,0,1)), bh(i + vec3(1,0,1)), f.x), mix(bh(i + vec3(0,1,1)), bh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float bfbm(vec3 p){ return bn(p) * 0.55 + bn(p * 2.3) * 0.3 + bn(p * 5.1) * 0.15; }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 wp = vWP; float n = bfbm(wp * uBS) - 0.5; diffuseColor.rgb *= 1.0 + n * 2.0 * uBA;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.0 + uBH, 1.0, 1.0 - uBH), clamp(n * 2.0 + 0.5, 0.0, 1.0));
  ${grime > 0 ? `float gy = 1.0 - smoothstep(0.0, 1.1, wp.y); float gn = 0.55 + 0.9 * bfbm(vec3(wp.x * 2.5 + wp.z * 2.5, wp.y * 1.2, 3.0));
  diffuseColor.rgb *= 1.0 - uBG * gy * gn;
  float sp = (1.0 - smoothstep(0.0, 0.9, wp.y)) * step(0.55, bn(vec3(wp.x * 4.0 + wp.z * 4.0, 0.0, 7.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.7, 0.55), 0.35 * sp * uBG);` : ''}
  ${rain > 0 ? `float rs = smoothstep(0.55, 0.9, bn(vec3(wp.x * 3.5 + wp.z * 3.5, wp.y * 0.12, 11.0))) * (1.0 - smoothstep(0.0, 5.0, wp.y) * 0.0);
  diffuseColor.rgb *= 1.0 - rs * ${rain.toFixed(2)};` : ''}
  ${road ? `{ float lc = abs(wp.z - 10.4), rc = abs(wp.z - 14.6);
    float trk = max(exp(-pow((lc - 0.85) / 0.32, 2.0)), exp(-pow((rc - 0.85) / 0.32, 2.0))) * (0.7 + 0.6 * bn(vec3(wp.x * 0.6, 1.0, 2.0)));
    diffuseColor.rgb *= 1.0 - 0.22 * trk;
    float cn = exp(-pow((wp.z - 12.5) / 0.25, 2.0)); diffuseColor.rgb *= 1.0 - 0.1 * cn * bn(vec3(wp.x * 1.4, 0.0, 5.0));
    for (int k = 0; k < 4; k++) { vec2 c = k == 0 ? vec2(-7.0, 14.6) : k == 1 ? vec2(9.0, 10.4) : k == 2 ? vec2(-22.0, 10.4) : vec2(24.0, 14.6);
      float d = length(wp.xz - c); if (d < 0.5) { float ring = smoothstep(0.0, 0.03, abs(d - 0.44)) * smoothstep(0.0, 0.03, abs(d - 0.34)); float cross = (abs(fract((wp.x - c.x) * 9.0) - 0.5) < 0.07 || abs(fract((wp.z - c.y) * 9.0) - 0.5) < 0.07) ? 0.8 : 1.0;
        diffuseColor.rgb = mix(vec3(0.07, 0.07, 0.08) * (0.7 + 0.3 * ring) * cross, diffuseColor.rgb, smoothstep(0.46, 0.5, d)); } } }` : ''}
}`);
  };
  m.customProgramCacheKey = () => `bk${amp}_${sc}_${grime}_${road}_${seed}_${hue}_${rain}`;
  return m;
}

// ------------------------------------------------------------------------------- environment for reflections (equirect, auto-PMREM'd by three)
let envCache: Record<string, THREE.Texture> = {};
export function envTex(night: boolean) {
  const key = night ? 'n' : 'd'; if (envCache[key]) return envCache[key];
  const [c, g] = cv(256, 128), r = R(5);
  const grd = g.createLinearGradient(0, 0, 0, 128);
  if (night) { grd.addColorStop(0, '#0a1330'); grd.addColorStop(0.5, '#2b3d6b'); grd.addColorStop(0.62, '#3c4c78'); grd.addColorStop(0.66, '#141a28'); grd.addColorStop(1, '#0b0e16'); }
  else { grd.addColorStop(0, '#4f93e0'); grd.addColorStop(0.45, '#bcd8f2'); grd.addColorStop(0.55, '#f2f6fa'); grd.addColorStop(0.58, '#8a8f86'); grd.addColorStop(1, '#4b4f48'); }
  g.fillStyle = grd; g.fillRect(0, 0, 256, 128);
  if (night) { for (let i = 0; i < 14; i++) { const x = r() * 256; g.fillStyle = 'rgba(255,190,110,0.8)'; g.fillRect(x, 74 + r() * 5, 3 + r() * 4, 3); }
    g.fillStyle = 'rgba(235,240,255,0.9)'; g.beginPath(); g.arc(150, 40, 6, 0, 7); g.fill(); }
  else { g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(70, 34, 9, 0, 7); g.fill(); for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(r() * 256, 25 + r() * 35, 20 + r() * 30, 6); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return (envCache[key] = t);
}
