// ENGINE kit suburb/house (2026-11-30): a COMPLETE family house interior for Roblox-style stories (reusable, one group).
// Ground floor, local coords (metres), floor y = 0, ceiling H = 2.8:
//   KIDS ROOM   x -7 .. -2, z -4 .. 4   (two beds: Leo's under the back window, the big brother's on the left wall; desk, wardrobe,
//                                        bookshelf, toy chest, beanbag, rug, posters, ceiling light, curtains, nightstand + clock + lamp)
//   OPEN PLAN   x -2 ..  6, z -4 .. 4   KITCHEN along the back wall (counters, sink under the window, stove + hood, fridge with magnets,
//                                        upper cabinets, microwave, kettle, toaster, plants), DINING table with 4 chairs + pendant lamp,
//                                        LIVING corner (sofa, armchair, coffee table, TV unit, rug, floor lamp, bookcase, plants, frames)
//   doors: kids room <-> open plan in the wall x = -2 (z 2.4 .. 3.3); front door in the front wall z = 4 (x 0.4 .. 1.4).
// Windows show a painted outside (day or night). Lights: day = sunlight through the windows + soft sky fill; night = ceiling lamps.
// Use: <House h={{p: [x, y, z], night: false}} />. Staging constants: HOUSE (seats, beds, room centres).
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {staticFile} from 'remotion';
import {preloadImage} from '../../core/preload';
import {RoundedBoxGeometry, mergeBufferGeometries} from 'three-stdlib';
import {envTex} from './matlib';
import {woodGrain, paintTex, fabricTex, marbleTex, floorTileTex, brushedTex, leatherTex, boxUV, oakFloorTex, subwayTex, wallpaperTex, rugRectTex, rugRoundTex, spineTex, leafTex, knitTex} from './houseMats';

const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tx = (c: HTMLCanvasElement, rx = 1, ry = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
const rnd = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const FONT = '"Archivo Black", Impact, sans-serif';
const std = (o: THREE.MeshStandardMaterialParameters) => {
  const m = new THREE.MeshStandardMaterial({roughness: 0.6, metalness: 0, ...o}); const p = (o.map as any)?.userData?.pbr;
  if (p) { m.normalMap = p.n; m.roughnessMap = p.r; m.roughness = 1; }
  if ((o.metalness ?? 0) >= 0.5) { m.envMap = envTex(false); m.envMapIntensity = 1.0; } else if ((m.roughness <= 0.4) && !p) { m.envMap = envTex(false); m.envMapIntensity = 0.4; }
  return m; };
const C: Record<string, THREE.MeshStandardMaterial> = {};
/** v2 material pass: textured material with world-scale UVs (size = metres per texture tile) */
const T = (map: THREE.Texture, o: THREE.MeshStandardMaterialParameters = {}, size = 0.9, grain = true) => { const k = map.uuid + JSON.stringify(o) + size + grain; if (C[k]) return C[k];
  const m = std({map, roughness: 1, ...o}); m.userData.uvSize = size; m.userData.grain = grain; return (C[k] = m); };
const col = (c: string, rough = 0.55, metal = 0) => (C[c + rough + metal] ??= std({color: c, roughness: rough, metalness: metal}));

export const HOUSE = {H: 2.8,
  kids: {x0: -7, x1: -2, z0: -4, z1: 4, c: [-4.5, 0] as [number, number]},
  open: {x0: -2, x1: 6, z0: -4, z1: 4, c: [2, 0] as [number, number]},
  /** Leo's bed (under the kids-room back window): local rect + mattress top; head at x0 */
  leoBed: {x0: -5.75, x1: -3.75, z0: -3.95, z1: -2.95, top: 0.62},
  /** big brother's bed along the left wall: head at z0 */
  broBed: {x0: -6.95, x1: -5.95, z0: -1.4, z1: 0.6, top: 0.62},
  kidsWin: {x: -4.75, y0: 0.95, y1: 2.3, w: 1.4},
  /** dining table + seats [x, z, ry] (ry = which way the sitter faces) */
  table: {x: 1.0, z: -0.4, top: 0.78, w: 1.6, d: 0.95}, seat: 0.46,
  seats: {north: [1.0, -1.18, 0], south: [1.0, 0.38, Math.PI], west: [-0.05, -0.4, Math.PI / 2], east: [2.05, -0.4, -Math.PI / 2]} as Record<string, [number, number, number]>,
  sofa: {x: 3.0, z: 2.6, ry: Math.PI / 2, seat: 0.45},
};

// ---------------------------------------------------------------- textures
/** 2026-11-30 v4: day windows show the REAL suburb (stills rendered from the suburb kit: public/house/view_a.jpg, view_b.jpg),
 *  not a painted picture. Preloaded at import (engine/core/preload: Video.tsx waits for them before drawing). Night keeps the painted outside. */
const VIEW_IMG: Record<string, HTMLImageElement> = typeof document !== 'undefined' ? {'view_a.jpg': preloadImage(staticFile('house/view_a.jpg')), 'view_b.jpg': preloadImage(staticFile('house/view_b.jpg'))} : {};
const VIEW_TEX: Record<string, THREE.Texture> = {};
function viewTex(name: string) { if (VIEW_TEX[name]) return VIEW_TEX[name]; const t = new THREE.Texture(VIEW_IMG[name]); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; VIEW_TEX[name] = t; return t; }
function outsideTex(night: boolean) { const [c, g] = cv(1024, 512), r = rnd(7);
  const sk = g.createLinearGradient(0, 0, 0, 300); if (night) { sk.addColorStop(0, '#0b1433'); sk.addColorStop(1, '#2a3f78'); } else { sk.addColorStop(0, '#5aa8f0'); sk.addColorStop(1, '#cfe8fb'); }
  g.fillStyle = sk; g.fillRect(0, 0, 1024, 512);
  if (!night) for (let k = 0; k < 7; k++) { g.fillStyle = 'rgba(255,255,255,0.85)'; const x = r() * 1024, y = 40 + r() * 120; for (let q = 0; q < 5; q++) { g.beginPath(); g.arc(x + q * 26, y + Math.sin(q) * 8, 22 + r() * 14, 0, 7); g.fill(); } }
  else for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`; g.fillRect(r() * 1024, r() * 260, 2, 2); }
  for (let x = 0; x < 1024; x += 150 + r() * 80) { const w = 120 + r() * 60, h = 90 + r() * 40, hc = ['#e8d6b0', '#c9dbe8', '#e8c0b0', '#d6e8c0'][Math.floor(r() * 4)];   // houses across the street
    g.fillStyle = night ? '#28304a' : hc; g.fillRect(x, 330 - h, w, h); g.fillStyle = night ? '#1a1f30' : '#7a4a3a'; g.beginPath(); g.moveTo(x - 10, 330 - h); g.lineTo(x + w / 2, 330 - h - 50); g.lineTo(x + w + 10, 330 - h); g.fill();
    for (let k = 0; k < 2; k++) { g.fillStyle = night ? (r() > 0.4 ? '#ffcf70' : '#111827') : '#9fc8e8'; g.fillRect(x + 18 + k * (w - 54), 330 - h + 22, 30, 30); } }
  for (let x = 0; x < 1024; x += 70 + r() * 60) { g.fillStyle = night ? '#16301c' : '#3f8a3a'; g.beginPath(); g.arc(x, 300 - r() * 30, 40 + r() * 20, 0, 7); g.fill(); }
  g.fillStyle = night ? '#1d2e1c' : '#6fbf4f'; g.fillRect(0, 330, 1024, 182);
  g.fillStyle = night ? '#9aa0aa' : '#ffffff'; for (let x = 0; x < 1024; x += 22) g.fillRect(x, 380, 10, 70); g.fillRect(0, 395, 1024, 8); g.fillRect(0, 425, 1024, 8);
  return tx(c); }
function frameArt(seed: number) { const [c, g] = cv(256, 320), r = rnd(seed * 13 + 5), k = seed % 4;
  const pal = [['#c0673f', '#8d9d86', '#d8b25a', '#2f4e6e', '#efe5d2'], ['#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#f4f1de'], ['#b5543c', '#5d7690', '#e9c46a', '#264653', '#f1e9da']][seed % 3];
  if (seed >= 4 && seed <= 6) { // kid's crayon drawing
    g.fillStyle = '#fdfcf8'; g.fillRect(0, 0, 256, 320); g.lineWidth = 6; g.lineCap = 'round'; g.strokeStyle = '#3aa592'; g.beginPath(); g.moveTo(10, 250); for (let x = 10; x < 250; x += 20) g.lineTo(x, 250 + Math.sin(x) * 4); g.stroke();
    g.strokeStyle = '#e0453a'; g.strokeRect(60, 160, 100, 85); g.beginPath(); g.moveTo(50, 165); g.lineTo(110, 105); g.lineTo(170, 165); g.stroke(); g.strokeStyle = '#3a7bd5'; g.strokeRect(95, 200, 30, 45);
    g.fillStyle = '#f2c230'; g.beginPath(); g.arc(205, 60, 26, 0, 7); g.fill(); g.strokeStyle = '#f2c230'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(205 + Math.cos(i * 0.8) * 34, 60 + Math.sin(i * 0.8) * 34); g.lineTo(205 + Math.cos(i * 0.8) * 46, 60 + Math.sin(i * 0.8) * 46); g.stroke(); }
    g.strokeStyle = '#2a2c33'; g.lineWidth = 4; for (const x of [190, 215]) { g.beginPath(); g.arc(x, 205, 10, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x, 215); g.lineTo(x, 245); g.stroke(); } return tx(c); }
  g.fillStyle = pal[4]; g.fillRect(0, 0, 256, 320);
  if (k === 0 || k === 2) { // layered landscape: sky gradient, sun, hills
    const sk = g.createLinearGradient(0, 0, 0, 220); sk.addColorStop(0, k ? '#f2cc8f' : '#bcd3dc'); sk.addColorStop(1, pal[4]); g.fillStyle = sk; g.fillRect(0, 0, 256, 320);
    g.fillStyle = pal[2]; g.beginPath(); g.arc(80 + r() * 100, 90, 30, 0, 7); g.fill();
    for (let l = 0; l < 4; l++) { g.fillStyle = [pal[1], pal[0], pal[3], '#2b2b2b'][l]; g.globalAlpha = 0.55 + l * 0.15; g.beginPath(); g.moveTo(0, 320); const y0 = 150 + l * 40; for (let x = 0; x <= 256; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.02 + l * 2 + r()) * 18 + Math.sin(x * 0.05 + l) * 8); g.lineTo(256, 320); g.fill(); } g.globalAlpha = 1; }
  else if (k === 1) { // mid-century shapes: arches + circles
    for (let i = 0; i < 4; i++) { g.fillStyle = pal[i]; const x = 30 + (i % 2) * 110 + r() * 30, y = 60 + Math.floor(i / 2) * 140; if (i % 2) { g.beginPath(); g.arc(x + 40, y + 40, 42, 0, 7); g.fill(); } else { g.beginPath(); g.moveTo(x, y + 90); g.lineTo(x, y + 40); g.arc(x + 40, y + 40, 40, Math.PI, 0); g.lineTo(x + 80, y + 90); g.fill(); } }
    g.strokeStyle = pal[3]; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 160); g.bezierCurveTo(90, 120, 160, 200, 236, 150); g.stroke(); }
  else { // botanical line drawing
    g.strokeStyle = pal[3]; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 300); g.bezierCurveTo(120, 220, 140, 120, 128, 30); g.stroke();
    for (let i = 0; i < 9; i++) { const y = 260 - i * 26, s2 = i % 2 ? 1 : -1; g.fillStyle = i % 3 ? pal[1] : pal[0]; g.globalAlpha = 0.85; g.save(); g.translate(128 + s2 * 4, y); g.rotate(s2 * 0.9); g.beginPath(); g.ellipse(s2 * 30, 0, 34, 12, 0, 0, 7); g.fill(); g.restore(); } g.globalAlpha = 1; }
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.04)`; g.fillRect(r() * 256, r() * 320, 2, 2); }   // paper grain
  return tx(c); }
function posterArt(kind: number) { const [c, g] = cv(256, 360); if (kind === 0) { g.fillStyle = '#1d2a55'; g.fillRect(0, 0, 256, 360); g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(180, 90, 40, 0, 7); g.fill();
    g.fillStyle = '#e8e8e8'; g.beginPath(); g.moveTo(110, 110); g.quadraticCurveTo(150, 180, 140, 270); g.lineTo(80, 270); g.quadraticCurveTo(70, 180, 110, 110); g.fill(); g.fillStyle = '#e0453a'; g.fillRect(80, 255, 60, 15);
    g.fillStyle = '#fff'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.fillText('SPACE', 128, 330); }
  else { g.fillStyle = '#f2c230'; g.fillRect(0, 0, 256, 360); g.fillStyle = '#3a7bd5'; g.beginPath(); g.arc(128, 150, 80, 0, 7); g.fill(); g.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(128 + Math.cos(k * 1.26) * 50, 150 + Math.sin(k * 1.26) * 50, 18, 0, 7); g.fill(); }
    g.fillStyle = '#e0453a'; g.font = `900 34px ${FONT}`; g.textAlign = 'center'; g.fillText('GOAL!', 128, 320); }
  return tx(c); }
function booksTex(seed: number) { const [c, g] = cv(256, 64), r = rnd(seed); let x = 0; while (x < 256) { const w = 8 + r() * 14; g.fillStyle = ['#e0453a', '#3a7bd5', '#f2c230', '#3aa592', '#7b5236', '#c86ad8', '#f4f1ea', '#2a2c33'][Math.floor(r() * 8)];
    const h = 44 + r() * 20; g.fillRect(x, 64 - h, w - 1, h); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x + 2, 64 - h + 6, w - 5, 3); x += w; } return tx(c); }
function tvTex(on: boolean) { const [c, g] = cv(320, 180); if (!on) { const gr = g.createLinearGradient(0, 0, 320, 180); gr.addColorStop(0, '#2a2f3a'); gr.addColorStop(1, '#0b0d12'); g.fillStyle = gr; g.fillRect(0, 0, 320, 180); return tx(c); }
  g.fillStyle = '#4aa8f0'; g.fillRect(0, 0, 320, 180); g.fillStyle = '#6fbf4f'; g.fillRect(0, 120, 320, 60); g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(250, 50, 24, 0, 7); g.fill(); return tx(c); }
function magnetsTex() { const [c, g] = cv(128, 256), r = rnd(4); g.clearRect(0, 0, 128, 256);
  for (let k = 0; k < 4; k++) { const x = 10 + (k % 2) * 60, y = 20 + Math.floor(k / 2) * 110; g.fillStyle = '#fbfaf5'; g.fillRect(x, y, 52, 70); g.strokeStyle = ['#e0453a', '#3a7bd5', '#3aa592', '#f2c230'][k]; g.lineWidth = 3;
    g.beginPath(); for (let q = 0; q < 4; q++) { g.moveTo(x + 6, y + 14 + q * 14); g.lineTo(x + 20 + r() * 26, y + 14 + q * 14 + r() * 6); } g.stroke(); g.fillStyle = ['#e0453a', '#3a7bd5', '#3aa592', '#f2c230'][(k + 1) % 4]; g.beginPath(); g.arc(x + 26, y + 2, 7, 0, 7); g.fill(); }
  return tx(c); }

export type HouseP = {p: [number, number, number]; ry?: number; night?: boolean; /** ceiling lamps 0..1 (default: on at night) */ lamps?: number; tv?: boolean; open?: number; t?: number; /** hide the quilt on Leo's bed (the story lays its own Blanket over a lying character) */ noLeoQuilt?: boolean};
type V3 = [number, number, number];
type It = {p: V3; r?: V3; s?: number | V3; c?: string; q?: THREE.Quaternion};

export const House: React.FC<{h: HouseP}> = ({h}) => {
  const night = !!h.night;
  const rig = useMemo(() => {
    const g = new THREE.Group(), r = rnd(31);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, par: THREE.Object3D = g) => {
      if ((m as any).userData?.uvSize && geo.attributes.normal) boxUV(geo, (m as any).userData.uvSize, (m as any).userData.grain !== false);
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
    const box = (w: number, hh: number, d: number) => new THREE.BoxGeometry(w, hh, d), rb = (w: number, hh: number, d: number, rr = 0.03) => new RoundedBoxGeometry(w, hh, d, 2, Math.min(rr, w / 2 - 0.001, hh / 2 - 0.001, d / 2 - 0.001));
    const cyl = (a: number, b: number, hh: number, s = 16) => new THREE.CylinderGeometry(a, b, hh, s), sph = (a: number, s = 16) => new THREE.SphereGeometry(a, s, Math.max(8, s * 0.7));
    const flat = (o: THREE.Mesh) => { o.castShadow = false; return o; };
    const grp = (x: number, y: number, z: number, ry = 0, par: THREE.Object3D = g) => { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.y = ry; par.add(q); return q; };
    /** turned / thrown shapes: profile [radius, y] pairs */
    const lathe = (pts: [number, number][], seg = 24) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(Math.max(0.0005, a), b)), seg);
    /** cushion / pillow: a superellipsoid (eH -> boxy outline, eV -> thick (small) or pillowy thin edges (1)) */
    const pillow = (w: number, hh: number, d: number, eH = 0.28, eV = 0.55, seg = 24, sag = 0) => { const geo = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)), p = geo.attributes.position as THREE.BufferAttribute;
      const sp = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
      for (let i = 0; i < p.count; i++) { const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i), x = sp(nx, eH) * w / 2, z = sp(nz, eH) * d / 2;
        p.setXYZ(i, x, sp(ny, eV) * hh / 2 - sag * (1 - Math.abs(sp(nx, eH))) * (1 - Math.abs(sp(nz, eH))) * hh, z); }
      geo.computeVertexNormals(); return geo; };
    /** curtain panel with folds (deeper at the hem) */
    const drape = (w: number, hh: number, folds: number, amp: number, seed = 1) => { const geo = new THREE.PlaneGeometry(w, hh, folds * 8, 10), p = geo.attributes.position as THREE.BufferAttribute, q = rnd(seed);
      const ph = Array.from({length: 4}, () => q() * 6);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), t = 1 - (y + hh / 2) / hh, u = (x / w + 0.5) * folds * Math.PI * 2;
        p.setZ(i, (Math.sin(u + ph[0]) * 0.75 + Math.sin(u * 2.03 + ph[1]) * 0.25) * amp * (0.7 + 0.5 * t)); }
      geo.computeVertexNormals(); return geo; };
    /** duvet lying over a mattress: length L along x, width W across z, sides hang `hang` m. y = 0 at the top surface */
    const duvet = (L: number, W: number, hang: number, seed = 3) => { const nu = 36, nv = 26, geo = new THREE.PlaneGeometry(L, W + 2 * hang, nu, nv), p = geo.attributes.position as THREE.BufferAttribute, q = rnd(seed), rb2 = 0.05;
      const ph = [q() * 6, q() * 6, q() * 6];
      for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = -p.getY(i), av = Math.abs(v), s = Math.sign(v) || 1; let y: number, z: number;
        if (av <= W / 2) { y = 0.012 * Math.sin(u * 7 + v * 4 + ph[0]) + 0.008 * Math.sin(u * 13 - v * 9 + ph[1]) + 0.01 * (1 - (2 * av / W) ** 2); z = v; }
        else { const o = av - W / 2; if (o < Math.PI / 2 * rb2) { const a = o / rb2; z = s * (W / 2 + rb2 * Math.sin(a)); y = -rb2 * (1 - Math.cos(a)); } else { z = s * (W / 2 + rb2); y = -rb2 - (o - Math.PI / 2 * rb2); }
          z += s * 0.012 * Math.max(0, Math.sin(u * 11 + ph[2])) * Math.min(1, o / 0.15); }
        p.setXYZ(i, u, y, z); }
      geo.computeVertexNormals(); return geo; };
    /** instanced copies (per-instance colour multiplies the material) */
    const inst = (geo: THREE.BufferGeometry, m: THREE.Material, list: It[], par: THREE.Object3D = g, shadow = true) => { if (!list.length) return null;
      const im = new THREE.InstancedMesh(geo, m, list.length), o = new THREE.Object3D();
      list.forEach((it, i) => { o.position.set(...it.p); if (it.q) o.quaternion.copy(it.q); else o.rotation.set(...(it.r ?? [0, 0, 0] as V3)); const s = it.s ?? 1; if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(...s); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
        if (it.c) im.setColorAt(i, new THREE.Color(it.c)); });
      im.castShadow = shadow; im.receiveShadow = true; par.add(im); return im; };
    const UP = new THREE.Vector3(0, 1, 0);
    /** cylinder item between two points (for instanced stems / rods; unit cylinder geometry) */
    const seg = (a: V3, b: V3, rad: number, c?: string): It => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
      return {p: A.clone().add(B).multiplyScalar(0.5).toArray() as V3, q: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), s: [rad, L, rad], c}; };
    const H = HOUSE.H, K = HOUSE.kids, O = HOUSE.open;

    // ---------------------------------------------------------------- palette / materials
    const matte = (m: THREE.MeshStandardMaterial, rgh = 0.9) => { m.roughnessMap = null; m.roughness = rgh; m.needsUpdate = true; return m; };
    const trim = col('#f3efe7', 0.42), trimK = col('#f5f3ee', 0.42), ceilM = matte(T(paintTex('#f1ede6', 51), {}, 1.6), 0.95);
    const floorO = T(oakFloorTex('#b08458', 21), {}, 2.0), floorK = T(oakFloorTex('#c39a6b', 22), {}, 2.0);
    const wallO = matte(T(paintTex('#e4d8c3', 41), {}, 1.6)), wallBot = matte(T(wallpaperTex('botanical'), {}, 0.8, false), 0.85), wallKids = matte(T(wallpaperTex('kids'), {}, 1.0, false), 0.85);
    const wainO = T(paintTex('#8d9d86', 43), {}, 0.8), wainK = matte(T(paintTex('#efe2c4', 44), {}, 0.8), 0.6); matte(wainO, 0.6);
    const pine = T(woodGrain('#d2a46c', 'pine', 3)), oak = T(woodGrain('#b98a55', 'oak', 4)), walnut = T(woodGrain('#6e4a30', 'walnut', 5)), teak = T(woodGrain('#9a6a3e', 'teak', 6));
    const steel = col('#c9ced6', 0.25, 0.75), black = col('#24262b', 0.4), brass = col('#c9a24e', 0.3, 0.8), chrome = col('#e6e8ec', 0.12, 1.0), darkGlass = col('#121418', 0.08, 0.4);
    const white = col('#f6f4ee', 0.45), ceramic = col('#f7f4ee', 0.18), terracotta = T(paintTex('#c0673f', 61), {roughness: 1}, 0.4), soil = col('#3b2a1e', 0.95);
    const pm = (c: string, size = 0.6, seed = 5) => T(paintTex(c, seed), {}, size);
    const fab = (c: string, kind: 'linen' | 'velvet' | 'boucle' = 'linen', seed = 7, size = 0.4) => T(fabricTex(c, kind, seed), {}, size);
    const bookM = std({map: spineTex(), roughness: 0.75}), leafM = std({map: leafTex(), roughness: 0.55, side: THREE.DoubleSide});
    const unitBox = box(1, 1, 1), unitCyl = cyl(1, 1, 1, 8);
    const BOOKC = ['#8c3b32', '#2f4e6e', '#d8b25a', '#3f6b52', '#e9e1cf', '#6d4c7d', '#c46a3c', '#264653', '#a7b8a0', '#f0c987', '#7a2e2e', '#4a6fa5', '#d9d4c7', '#1f2a36'];
    const GREENS = ['#3f7d3a', '#4c8f44', '#2f6b33', '#5aa04c', '#3a7442', '#4f8a3a'];

    // ---------------------------------------------------------------- reusable props
    /** row of books standing on y=0 of a group (x along the row). Some gaps, an occasional flat stack */
    const books = (x: number, y: number, z: number, len: number, ry: number, seed: number, maxH = 0.26, depth = 0.17, par: THREE.Object3D = g) => {
      const q = grp(x, y, z, ry, par), rr2 = rnd(seed), list: It[] = []; let u = -len / 2; const pc = () => BOOKC[Math.floor(rr2() * BOOKC.length)];
      while (u < len / 2 - 0.03) { const a = rr2();
        if (a < 0.05) { u += 0.05 + rr2() * 0.06; continue; }
        if (a < 0.12 && u < len / 2 - 0.26) { let yy = 0; const n = 2 + Math.floor(rr2() * 3), W = 0.16 + rr2() * 0.05; for (let k = 0; k < n; k++) { const t = 0.022 + rr2() * 0.02; list.push({p: [u + W / 2 + 0.01, yy + t / 2, 0], r: [0, (rr2() - 0.5) * 0.25, 0], s: [W, t, depth * 0.9], c: pc()}); yy += t; } u += W + 0.03; continue; }
        const w = 0.018 + rr2() * 0.03, hh = maxH * (0.6 + rr2() * 0.4); list.push({p: [u + w / 2, hh / 2, (rr2() - 0.5) * 0.02], s: [w, hh, depth * (0.8 + rr2() * 0.2)], c: pc()}); u += w + 0.003; }
      inst(unitBox, bookM, list, q); return q; };
    /** leaf geometry: length 1 along +y, folded along the midrib, drooping at the tip */
    const leafGeo = (wid = 0.42, droop = 0.25) => { const geo = new THREE.PlaneGeometry(1, 1, 4, 8), p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) + 0.5, pr = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.75), x = u * wid * pr;
        p.setXYZ(i, x, v, -Math.abs(x) * 0.45 + v * v * droop); }
      geo.computeVertexNormals(); return geo; };
    const LEAF = leafGeo(), BLADE = leafGeo(0.16, 0.03), SMALL = leafGeo(0.6, 0.15);
    const leafIt = (x: number, y: number, z: number, az: number, tilt: number, len: number, c: string, twist = 0): It => ({p: [x, y, z], r: [tilt, Math.PI / 2 - az, twist], s: [len, len, len], c});
    const leaves = (geo: THREE.BufferGeometry, list: It[], par: THREE.Object3D) => { const im = new THREE.InstancedMesh(geo, leafM, list.length), o = new THREE.Object3D(); o.rotation.order = 'YXZ';
      list.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(...it.r!); o.scale.set(...(it.s as V3)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new THREE.Color(it.c!)); });
      im.castShadow = true; im.receiveShadow = true; par.add(im); };
    const potGeo = (rad: number, hh: number) => lathe([[0, 0], [rad * 0.72, 0], [rad * 0.78, 0.012], [rad, hh * 0.93], [rad * 1.07, hh * 0.95], [rad * 1.07, hh], [rad * 0.96, hh], [rad * 0.93, hh * 0.9], [0, hh * 0.9]], 28);
    /** potted plant. kind: tree (fiddle-leaf on a trunk) | bush (leaves on stems from the soil) | snake (upright blades) | trail (pothos spilling over) | herb */
    const plant = (kind: 'tree' | 'bush' | 'snake' | 'trail' | 'herb', x: number, y: number, z: number, s = 1, potM: THREE.Material = ceramic, seed = 1, par: THREE.Object3D = g) => {
      const q = grp(x, y, z, 0, par), rr2 = rnd(seed * 7 + 3), pr = (kind === 'tree' ? 0.17 : kind === 'herb' ? 0.055 : kind === 'trail' ? 0.08 : 0.12) * s, ph = (kind === 'tree' ? 0.32 : kind === 'herb' ? 0.09 : kind === 'trail' ? 0.12 : 0.24) * s;
      add(potGeo(pr, ph), potM, 0, 0, 0, 0, 0, 0, q); flat(add(cyl(pr * 0.92, pr * 0.92, 0.01, 20), soil, 0, ph * 0.9, 0, 0, 0, 0, q));
      const L: It[] = [], st: It[] = [], gc = () => GREENS[Math.floor(rr2() * GREENS.length)], y0 = ph * 0.9;
      if (kind === 'tree') { const th = 1.25 * s; st.push(seg([0, y0, 0], [0.02 * s, y0 + th, 0.01], 0.018 * s, '#6b4a2e'));
        for (let i = 0; i < 30; i++) { const t = 0.35 + 0.65 * (i / 30), a = i * 2.4, yy = y0 + th * t; L.push(leafIt(Math.cos(a) * 0.03, yy, Math.sin(a) * 0.03, a, 0.5 + rr2() * 0.8, (0.2 + rr2() * 0.08) * s * (1.1 - t * 0.3), gc(), (rr2() - 0.5) * 0.6)); } }
      else if (kind === 'bush') for (let i = 0; i < 16; i++) { const a = i * 2.4 + rr2() * 0.4, len = (0.22 + rr2() * 0.3) * s, tl = 0.25 + rr2() * 0.55, tip: V3 = [Math.cos(a) * Math.sin(tl) * len, y0 + Math.cos(tl) * len, Math.sin(a) * Math.sin(tl) * len];
        st.push(seg([0, y0, 0], tip, 0.006 * s, '#4f7a3a')); L.push(leafIt(tip[0], tip[1], tip[2], a, 0.9 + rr2() * 0.5, (0.17 + rr2() * 0.08) * s, gc(), (rr2() - 0.5) * 0.5)); }
      else if (kind === 'snake') for (let i = 0; i < 11; i++) { const a = rr2() * 6.28, d = rr2() * pr * 0.6; L.push({p: [Math.cos(a) * d, y0, Math.sin(a) * d], r: [0.05 + rr2() * 0.2, Math.PI / 2 - a, 0], s: [0.9, (0.35 + rr2() * 0.35) * s, 0.9], c: ['#2e5a34', '#3d6e3a', '#4a7d42'][i % 3]}); }
      else if (kind === 'trail') { for (let i = 0; i < 12; i++) { const a = i * 2.4; L.push(leafIt(Math.cos(a) * pr * 0.5, y0 + 0.02, Math.sin(a) * pr * 0.5, a, 0.9 + rr2() * 0.5, 0.07 * s, gc())); }
        for (let k = 0; k < 4; k++) { const a = k * 1.6 + rr2(); for (let j = 0; j < 6; j++) { const rad = pr * 1.05 + 0.01 * j, yy = y0 - j * 0.045 * s; L.push(leafIt(Math.cos(a) * rad, yy, Math.sin(a) * rad, a + (j % 2 ? 0.5 : -0.5), 1.9 + rr2() * 0.4, 0.06 * s, gc())); } } }
      else for (let i = 0; i < 22; i++) { const a = rr2() * 6.28, d = rr2() * pr * 0.7; L.push(leafIt(Math.cos(a) * d, y0 + rr2() * 0.06 * s, Math.sin(a) * d, a, 0.3 + rr2() * 0.9, 0.05 * s, gc())); }
      leaves(kind === 'snake' ? BLADE : kind === 'trail' || kind === 'herb' ? SMALL : LEAF, L, q); if (st.length) inst(unitCyl, col('#ffffff', 0.7), st, q); return q; };
    /** framed picture: frame + white mat + art (+ glass sheen). face = direction the picture looks (ry) */
    const picture = (x: number, y: number, z: number, ry: number, w: number, hh: number, art: THREE.Texture, frameM: THREE.Material = black, mat = 0.05) => {
      const q = grp(x, y, z, ry); const fw = 0.025;
      add(box(w, fw, 0.03), frameM, 0, hh / 2 - fw / 2, 0.015, 0, 0, 0, q); add(box(w, fw, 0.03), frameM, 0, -hh / 2 + fw / 2, 0.015, 0, 0, 0, q);
      add(box(fw, hh, 0.03), frameM, w / 2 - fw / 2, 0, 0.015, 0, 0, 0, q); add(box(fw, hh, 0.03), frameM, -w / 2 + fw / 2, 0, 0.015, 0, 0, 0, q);
      flat(add(box(w - fw, hh - fw, 0.008), col('#f7f4ec', 0.8), 0, 0, 0.006, 0, 0, 0, q)); flat(add(new THREE.PlaneGeometry(w - 2 * fw - 2 * mat, hh - 2 * fw - 2 * mat), std({map: art, roughness: 0.55}), 0, 0, 0.0115, 0, 0, 0, q));
      return q; };
    /** brass bar pull on two posts (along local x) */
    const pull = (x: number, y: number, z: number, w = 0.12, vertical = false, par: THREE.Object3D = g, face = 1) => { const q = grp(x, y, z, face > 0 ? 0 : Math.PI, par); if (vertical) q.rotation.z = Math.PI / 2;
      add(cyl(0.006, 0.006, w, 8), brass, 0, 0, 0.028, 0, 0, Math.PI / 2, q); for (const s2 of [-1, 1]) add(cyl(0.005, 0.005, 0.028, 6), brass, s2 * (w / 2 - 0.008), 0, 0.014, Math.PI / 2, 0, 0, q); return q; };
    /** shaker door / drawer front: frame around a recessed panel, + pull. face = +1 when the front looks to +z */
    const shaker = (w: number, hh: number, x: number, y: number, z: number, m: THREE.Material, face = 1, handle: 'bar' | 'knob' | 'vbar' | 'none' = 'bar', hx = 0, par: THREE.Object3D = g) => { const f = Math.min(0.06, w * 0.14, hh * 0.2), t = 0.016;
      add(box(w - 0.004, hh - 0.004, 0.012), m, x, y, z, 0, 0, 0, par); for (const s2 of [-1, 1]) { add(box(f, hh - 0.004, t), m, x + s2 * (w / 2 - f / 2 - 0.002), y, z + face * 0.01, 0, 0, 0, par); add(box(w - 2 * f - 0.004, f, t), m, x, y + s2 * (hh / 2 - f / 2 - 0.002), z + face * 0.01, 0, 0, 0, par); }
      if (handle === 'bar') pull(x + hx, y + (hh > 0.3 ? hh / 2 - 0.09 : 0), z + face * 0.012, Math.min(0.14, w * 0.5), false, par, face);
      else if (handle === 'vbar') pull(x + hx, y, z + face * 0.012, 0.16, true, par, face);
      else if (handle === 'knob') add(sph(0.016, 10), brass, x + hx, y, z + face * 0.032, 0, 0, 0, par); };
    /** mug / cup */
    const mug = (x: number, y: number, z: number, c: string, ry = 0, par: THREE.Object3D = g) => { const q = grp(x, y, z, ry, par); add(lathe([[0, 0], [0.036, 0], [0.04, 0.008], [0.042, 0.09], [0.038, 0.09], [0.036, 0.012], [0, 0.012]], 20), col(c, 0.25), 0, 0, 0, 0, 0, 0, q);
      add(new THREE.TorusGeometry(0.024, 0.007, 8, 14, Math.PI), col(c, 0.25), 0.042, 0.045, 0, 0, 0, -Math.PI / 2, q); return q; };
    /** table / desk lamp: turned base + fabric drum shade */
    const lamp = (x: number, y: number, z: number, baseC: string, shadeC: string, s = 1, on = night) => { const q = grp(x, y, z, 0);
      add(lathe([[0, 0], [0.07, 0], [0.075, 0.01], [0.06, 0.05], [0.085, 0.13], [0.07, 0.22], [0.02, 0.25], [0.012, 0.26], [0, 0.26]].map(([a, b]) => [a * s, b * s] as [number, number]), 24), col(baseC, 0.25), 0, 0, 0, 0, 0, 0, q);
      add(cyl(0.006, 0.006, 0.08 * s, 6), brass, 0, 0.3 * s, 0, 0, 0, 0, q);
      add(cyl(0.1 * s, 0.13 * s, 0.17 * s, 28, ), std({map: fabricTex(shadeC, 'linen', 71), color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffd59a', emissiveIntensity: on ? 0.9 : 0, transparent: false}), 0, 0.37 * s, 0, 0, 0, 0, q);
      return q; };

    // ---------------------------------------------------------------- floors, ceilings
    const fl = (x0: number, x1: number, z0: number, z1: number, m: THREE.Material) => { add(box(x1 - x0, 0.2, z1 - z0), m, (x0 + x1) / 2, -0.1, (z0 + z1) / 2); add(box(x1 - x0, 0.2, z1 - z0), ceilM, (x0 + x1) / 2, H + 0.1, (z0 + z1) / 2); };
    fl(K.x0, K.x1, K.z0, K.z1, floorK); fl(O.x0, O.x1, O.z0, O.z1, floorO);
    // ---------------------------------------------------------------- walls: body boxes + per-face decoration (skirting, wainscot, chair rail, crown)
    type Hole = {a: number; b: number; y0: number; y1: number};
    const wallSeg = (alongX: boolean, c: number, a0: number, a1: number, y0: number, y1: number, m: THREE.Material, off: number, th: number) => { if (a1 - a0 < 0.01 || y1 - y0 < 0.01) return;
      const L = a1 - a0, mid = (a0 + a1) / 2; if (alongX) add(box(L, y1 - y0, th), m, mid, (y0 + y1) / 2, c + off); else add(box(th, y1 - y0, L), m, c + off, (y0 + y1) / 2, mid); };
    const wall = (alongX: boolean, c: number, a0: number, a1: number, holes: Hole[], m: THREE.Material, off: number, th = 0.2) => {
      let a = a0; for (const ho of [...holes].sort((p, q) => p.a - q.a)) { wallSeg(alongX, c, a, ho.a, 0, H, m, off, th); wallSeg(alongX, c, ho.a, ho.b, 0, ho.y0, m, off, th); wallSeg(alongX, c, ho.a, ho.b, ho.y1, H, m, off, th); a = ho.b; }
      wallSeg(alongX, c, a, a1, 0, H, m, off, th); };
    const shp = (pts: [number, number][]) => new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    const SKIRT = shp([[0, 0], [0.02, 0], [0.02, 0.1], [0.016, 0.11], [0.014, 0.122], [0.008, 0.128], [0.004, 0.136], [0, 0.136]]);
    const CROWN = shp([[0, 0], [0, -0.115], [0.014, -0.115], [0.014, -0.1], [0.02, -0.096], [0.03, -0.07], [0.045, -0.045], [0.065, -0.026], [0.09, -0.016], [0.105, -0.016], [0.105, 0]]);
    const RAIL = shp([[0, 0], [0.018, 0], [0.026, 0.01], [0.03, 0.022], [0.026, 0.034], [0.018, 0.042], [0, 0.042]]);
    const run = (sh: THREE.Shape, alongX: boolean, c: number, inward: number, a0: number, a1: number, y: number, m: THREE.Material) => { if (a1 - a0 < 0.02) return;
      const geo = new THREE.ExtrudeGeometry(sh, {depth: a1 - a0, bevelEnabled: false, curveSegments: 4}); geo.translate(0, 0, -(a1 - a0) / 2); const mid = (a0 + a1) / 2;
      const o = alongX ? add(geo, m, mid, y, c, 0, -inward * Math.PI / 2, 0) : add(geo, m, c, y, mid, 0, inward > 0 ? 0 : Math.PI, 0); o.castShadow = false; };
    /** flat strip glued on the wall face (along the run) */
    const strip = (alongX: boolean, c: number, inward: number, a: number, b: number, y0: number, y1: number, t: number, m: THREE.Material) => { if (b - a < 0.01 || y1 - y0 < 0.005) return;
      const o = alongX ? add(box(b - a, y1 - y0, t), m, (a + b) / 2, (y0 + y1) / 2, c + inward * t / 2) : add(box(t, y1 - y0, b - a), m, c + inward * t / 2, (y0 + y1) / 2, (a + b) / 2); o.castShadow = false; };
    type Face = {alongX: boolean; c: number; inward: number; a0: number; a1: number; holes: Hole[]; wain?: {h: number; m: THREE.Material; skip?: [number, number][]}; tm: THREE.Material};
    const decorate = (F: Face) => { const {alongX, c, inward, a0, a1, tm} = F;
      // spans of the run not cut by a hole that reaches the floor (doors)
      const doors = F.holes.filter((q) => q.y0 < 0.05).sort((p, q) => p.a - q.a); const spans: [number, number][] = []; let a = a0;
      for (const d of doors) { spans.push([a, d.a]); a = d.b; } spans.push([a, a1]);
      for (const [p, q] of spans) run(SKIRT, alongX, c, inward, p, q, 0, tm);
      run(CROWN, alongX, c, inward, a0, a1, H, tm);
      if (!F.wain) return; const W = F.wain, sk = W.skip ?? [];
      // wainscot spans: cut by doors + skip ranges; below windows the panel height drops under the sill
      const cuts = [...doors.map((d) => [d.a - 0.08, d.b + 0.08] as [number, number]), ...sk].sort((p, q) => p[0] - q[0]); const ws: [number, number][] = []; a = a0;
      for (const [p, q] of cuts) { if (p > a) ws.push([a, p]); a = Math.max(a, q); } if (a < a1) ws.push([a, a1]);
      for (const [p, q] of ws) { // split further at windows that come down below the wainscot top
        const pts = [p, q]; for (const ho of F.holes) if (ho.y0 >= 0.05 && ho.y0 < W.h + 0.1) { if (ho.a - 0.1 > p && ho.a - 0.1 < q) pts.push(ho.a - 0.1); if (ho.b + 0.1 > p && ho.b + 0.1 < q) pts.push(ho.b + 0.1); }
        pts.sort((x1, x2) => x1 - x2);
        for (let i = 0; i < pts.length - 1; i++) { const u0 = pts[i], u1 = pts[i + 1], um = (u0 + u1) / 2; const win = F.holes.find((ho) => ho.y0 >= 0.05 && um > ho.a - 0.1 && um < ho.b + 0.1);
          const hh = win ? Math.min(W.h, win.y0 - 0.1) : W.h; if (hh < 0.3) continue;
          strip(alongX, c, inward, u0, u1, 0.13, hh, 0.012, W.m);   // backer board
          const t2 = 0.034; strip(alongX, c, inward, u0, u1, 0.13, 0.2, t2, W.m); strip(alongX, c, inward, u0, u1, hh - 0.07, hh, t2, W.m);   // rails
          const n = Math.max(1, Math.round((u1 - u0) / 0.6)), st = (u1 - u0) / n; for (let k = 0; k <= n; k++) { const uc = u0 + k * st, sw = 0.07; strip(alongX, c, inward, Math.max(u0, uc - sw / 2), Math.min(u1, uc + sw / 2), 0.2, hh - 0.07, t2, W.m); }
          run(RAIL, alongX, c, inward, u0 - 0.005, u1 + 0.005, hh - 0.025, tm); } } };
    const kw = HOUSE.kidsWin;
    const H_KB: Hole[] = [{a: kw.x - kw.w / 2, b: kw.x + kw.w / 2, y0: kw.y0, y1: kw.y1}], H_KL: Hole[] = [{a: 1.6, b: 2.8, y0: 0.95, y1: 2.2}], H_SH: Hole[] = [{a: 2.4, b: 3.3, y0: 0, y1: 2.1}];
    const H_OB: Hole[] = [{a: 0.4, b: 1.8, y0: 1.05, y1: 2.15}, {a: 4.6, b: 5.6, y0: 0.9, y1: 2.3}], H_OR: Hole[] = [{a: 0.3, b: 1.5, y0: 0.9, y1: 2.3}], H_OF: Hole[] = [{a: 0.4, b: 1.4, y0: 0, y1: 2.15}, {a: 2.6, b: 4.4, y0: 0.8, y1: 2.3}];
    wall(true, K.z0, K.x0, K.x1, H_KB, wallKids, -0.1); wall(false, K.x0, K.z0, K.z1, H_KL, wallKids, -0.1); wall(true, K.z1, K.x0, K.x1, [], wallKids, 0.1);
    wall(false, -2, -4, 4, H_SH, wallKids, -0.05, 0.1); wall(false, -2, -4, 4, H_SH, wallO, 0.05, 0.1);   // shared wall: kids side / open side
    wall(true, O.z0, O.x0, O.x1, H_OB, wallO, -0.1); wall(false, O.x1, O.z0, O.z1, H_OR, wallBot, 0.1); wall(true, O.z1, O.x0, O.x1, H_OF, wallO, 0.1);
    const WK = {h: 0.95, m: wainK}, WO = {h: 0.92, m: wainO};
    decorate({alongX: true, c: K.z0, inward: 1, a0: K.x0, a1: K.x1, holes: H_KB, wain: WK, tm: trimK});
    decorate({alongX: false, c: K.x0, inward: 1, a0: K.z0, a1: K.z1, holes: H_KL, wain: WK, tm: trimK});
    decorate({alongX: true, c: K.z1, inward: -1, a0: K.x0, a1: K.x1, holes: [], wain: WK, tm: trimK});
    decorate({alongX: false, c: -2.1, inward: -1, a0: K.z0, a1: K.z1, holes: H_SH, wain: {...WK, skip: [[-3.1, -1.7], [-0.1, 1.3]]}, tm: trimK});   // behind desk + wardrobe: no panels
    decorate({alongX: true, c: O.z0, inward: 1, a0: O.x0, a1: O.x1, holes: H_OB, tm: trim});
    decorate({alongX: false, c: O.x1, inward: -1, a0: O.z0, a1: O.z1, holes: H_OR, wain: {...WO, skip: [[-4, -3.5]]}, tm: trim});
    decorate({alongX: true, c: O.z1, inward: -1, a0: O.x0, a1: O.x1, holes: H_OF, wain: WO, tm: trim});
    decorate({alongX: false, c: -1.9, inward: 1, a0: O.z0, a1: O.z1, holes: H_SH, wain: {...WO, skip: [[-4, -3.3], [-0.05, 1.25]]}, tm: trim});
    // door casings (architraves) both sides of the inner door, inside the front door
    const casing = (alongX: boolean, c: number, inward: number, a: number, b: number, top: number) => { strip(alongX, c, inward, a - 0.08, a, 0, top + 0.08, 0.022, trim); strip(alongX, c, inward, b, b + 0.08, 0, top + 0.08, 0.022, trim); strip(alongX, c, inward, a - 0.08, b + 0.08, top, top + 0.09, 0.024, trim); };
    casing(false, -2.1, -1, 2.4, 3.3, 2.1); casing(false, -1.9, 1, 2.4, 3.3, 2.1); casing(true, O.z1, -1, 0.4, 1.4, 2.15);
    flat(add(box(0.2, 2.1, 0.012), trim, -2, 1.05, 2.4 + 0.006)); flat(add(box(0.2, 2.1, 0.012), trim, -2, 1.05, 3.3 - 0.006)); flat(add(box(0.2, 0.012, 0.9), trim, -2, 2.1 - 0.006, 2.85));   // jamb linings
    // ---------------------------------------------------------------- windows: frame, sash, sill + apron, glass, painted outside
    const glass = new THREE.MeshPhysicalMaterial({color: '#cfe3f3', roughness: 0.05, transparent: true, opacity: 0.12, metalness: 0.1, envMap: envTex(night), envMapIntensity: 0.6});
    const outM = new THREE.MeshBasicMaterial({map: outsideTex(night), toneMapped: false});
    const viewM = night ? [outM, outM] : ['view_a.jpg', 'view_a.jpg'].map((n) => new THREE.MeshBasicMaterial({map: viewTex(n), toneMapped: false, color: '#f2f2f2'}));
    let winN = 0;
    const win = (alongX: boolean, c: number, a: number, b: number, y0: number, y1: number, side: number) => { const w = b - a, mid = (a + b) / 2, fr = new THREE.Group(); g.add(fr);
      if (alongX) fr.position.set(mid, 0, c); else { fr.position.set(c, 0, mid); fr.rotation.y = Math.PI / 2; }
      const s = alongX ? side : -side, wm = col('#f7f5f0', 0.35);   // local +z points into the room when s = -1
      add(rb(w + 0.24, 0.1, 0.06, 0.01), wm, 0, y1 + 0.05, -s * 0.1, 0, 0, 0, fr); for (const q of [-1, 1]) add(rb(0.1, y1 - y0 + 0.2, 0.06, 0.01), wm, q * (w / 2 + 0.05), (y0 + y1) / 2, -s * 0.1, 0, 0, 0, fr);   // casing
      for (const q of [-1, 1]) flat(add(box(0.02, y1 - y0, 0.2), wm, q * (w / 2 - 0.01), (y0 + y1) / 2, 0, 0, 0, 0, fr)); flat(add(box(w, 0.02, 0.2), wm, 0, y1 - 0.01, 0, 0, 0, 0, fr));   // reveals
      add(rb(w + 0.3, 0.04, 0.26, 0.012), wm, 0, y0 - 0.02, -s * 0.1, 0, 0, 0, fr); add(rb(w + 0.16, 0.08, 0.03, 0.01), wm, 0, y0 - 0.09, -s * 0.215, 0, 0, 0, fr);   // sill + apron
      const fz = -s * 0.02; for (const q of [-1, 1]) add(box(0.06, y1 - y0, 0.06), wm, q * (w / 2 - 0.03), (y0 + y1) / 2, fz, 0, 0, 0, fr); add(box(w, 0.06, 0.06), wm, 0, y1 - 0.03, fz, 0, 0, 0, fr); add(box(w, 0.07, 0.06), wm, 0, y0 + 0.035, fz, 0, 0, 0, fr);
      add(box(0.05, y1 - y0, 0.05), wm, 0, (y0 + y1) / 2, fz, 0, 0, 0, fr); add(box(w, 0.045, 0.05), wm, 0, y0 + (y1 - y0) * 0.62, fz, 0, 0, 0, fr);   // sash bars
      flat(add(new THREE.PlaneGeometry(w, y1 - y0), glass, 0, (y0 + y1) / 2, fz, 0, 0, 0, fr));
      const PW = night ? w * 6 : Math.max(w * 2.9, 4.0), o = flat(add(new THREE.PlaneGeometry(PW, night ? (y1 - y0) * 4.5 : PW * 950 / 1080), night ? outM : viewM[(winN++) % 2], 0, (y0 + y1) / 2 + (night ? 0.4 : 0.15), s * 3.0, 0, s > 0 ? Math.PI : 0, 0, fr)); o.receiveShadow = false;   // v4: real suburb view, 4 m out
      return fr; };
    win(true, K.z0, kw.x - kw.w / 2, kw.x + kw.w / 2, kw.y0, kw.y1, -1); win(false, K.x0, 1.6, 2.8, 0.95, 2.2, 1);
    win(true, O.z0, 0.4, 1.8, 1.05, 2.15, -1); win(true, O.z0, 4.6, 5.6, 0.9, 2.3, -1); win(false, O.x1, 0.3, 1.5, 0.9, 2.3, -1); win(true, O.z1, 2.6, 4.4, 0.8, 2.3, 1);
    // curtains: linen panels with deep folds, rod with finials, rings
    const curtain = (x: number, y: number, z: number, w: number, hh: number, c: string, ry = 0, seed = 1) => { const m = T(fabricTex(c, 'linen', 80 + seed), {side: THREE.DoubleSide}, 0.5), q = grp(x, y, z, ry);
      add(cyl(0.014, 0.014, w + 1.0, 10), brass, 0, hh / 2 + 0.08, 0, 0, 0, Math.PI / 2, q); for (const s2 of [-1, 1]) add(sph(0.032, 12), brass, s2 * (w / 2 + 0.52), hh / 2 + 0.08, 0, 0, 0, 0, q);
      for (const s2 of [-1, 1]) { const pw = 0.46; add(drape(pw, hh, 4, 0.035, seed + s2), m, s2 * (w / 2 + 0.2), 0, 0.03, 0, 0, 0, q);
        for (let k = 0; k < 5; k++) flat(add(new THREE.TorusGeometry(0.022, 0.004, 6, 12), brass, s2 * (w / 2 + 0.2) + (k - 2) * 0.1, hh / 2 + 0.08, 0, 0, 0, 0, q)); } };
    curtain(kw.x, (kw.y0 + kw.y1) / 2 + 0.15, K.z0 + 0.14, kw.w, 2.2, '#e2b450', 0, 1); curtain(K.x0 + 0.14, 1.75, 2.2, 1.2, 2.0, '#e2b450', Math.PI / 2, 2);
    curtain(3.5, 1.62, O.z1 - 0.14, 1.8, 2.3, '#d8ccb4', 0, 3); curtain(O.x1 - 0.14, 1.68, 0.9, 1.2, 2.2, '#d8ccb4', Math.PI / 2, 4);
    { // kitchen window: roman blind (folded) in a check fabric
      const m = T(knitTex('#e9e2d2', 'check', '#5d7690'), {}, 0.5); for (let k = 0; k < 4; k++) add(pillow(1.36, 0.1, 0.06, 0.2, 0.8, 16), m, 1.1, 2.06 - k * 0.075, O.z0 + 0.1 + k * 0.004); }
    // ---------------------------------------------------------------- doors
    { const doorM = pm('#f1ede4', 0.6, 91), leaf = grp(-2 + 0.03, 0, 2.43, -1.2);
      add(box(0.85, 2.04, 0.04), doorM, 0.425, 1.02, 0, 0, 0, 0, leaf); for (const [yy, hh] of [[0.55, 0.75], [1.5, 0.85]]) for (const s2 of [-1, 1]) { const pz = s2 * 0.021; add(box(0.6, hh, 0.006), doorM, 0.425, yy, pz, 0, 0, 0, leaf);
        flat(add(box(0.64, 0.025, 0.012), doorM, 0.425, yy + hh / 2 + 0.012, pz, 0, 0, 0, leaf)); flat(add(box(0.64, 0.025, 0.012), doorM, 0.425, yy - hh / 2 - 0.012, pz, 0, 0, 0, leaf)); }
      for (const s2 of [-1, 1]) { add(cyl(0.025, 0.025, 0.012, 16), brass, 0.77, 1.0, s2 * 0.026, Math.PI / 2, 0, 0, leaf); add(cyl(0.008, 0.008, 0.1, 8), brass, 0.73, 1.0, s2 * 0.05, 0, 0, Math.PI / 2, leaf); }
      // front door: panels, glazed top, brass knob + letter plate, mat, hooks with coats, shoes
      const fdM = pm('#2f5f7a', 0.6, 92), fd = grp(0.9, 0, O.z1 - 0.04, 0); add(box(1.0, 2.12, 0.06), fdM, 0, 1.06, 0, 0, 0, 0, fd);
      for (const [yy, hh, gl] of [[0.45, 0.6, false], [1.12, 0.5, false], [1.7, 0.6, true]] as [number, number, boolean][]) for (const xx of [-0.22, 0.22]) {
        if (gl) { flat(add(box(0.36, hh, 0.01), std({color: '#bcd6ea', roughness: 0.08, metalness: 0.2, envMap: envTex(night), envMapIntensity: 0.8}), xx, yy, -0.031, 0, 0, 0, fd)); }
        else add(rb(0.36, hh, 0.02, 0.008), fdM, xx, yy, -0.03, 0, 0, 0, fd); }
      add(sph(0.035, 14), brass, -0.38, 1.05, -0.06, 0, 0, 0, fd); add(box(0.26, 0.06, 0.012), brass, 0, 0.82, -0.034, 0, 0, 0, fd);
      flat(add(new THREE.PlaneGeometry(0.95, 0.6), std({map: rugRectTex(['#8a5a3a', '#5a3a26', '#c49a6a', '#3a261a'], 'soft', 41), roughness: 1}), 0.9, 0.012, O.z1 - 0.42, -Math.PI / 2));
      // coat hooks on the front wall left of the door + coats + a backpack
      add(rb(0.9, 0.09, 0.025, 0.008), oak, -0.25, 1.75, O.z1 - 0.02); for (let k = 0; k < 4; k++) add(cyl(0.01, 0.01, 0.07, 8), brass, -0.58 + k * 0.22, 1.73, O.z1 - 0.06, Math.PI / 2, 0, 0);
      const coat = (x: number, c: string, len: number, sd: number) => { const cm = T(fabricTex(c, 'linen', 95 + sd), {side: THREE.DoubleSide}, 0.4), q = grp(x, 1.72, O.z1 - 0.09, 0); const geo = drape(0.34, len, 3, 0.03, sd), p2 = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p2.count; i++) { const t = (p2.getY(i) + len / 2) / len; p2.setX(i, p2.getX(i) * (0.55 + 0.45 * Math.min(1, (1 - t) * 3 + 0.2))); p2.setZ(i, p2.getZ(i) - 0.05 * (1 - t)); } geo.computeVertexNormals();
        add(geo, cm, 0, -len / 2 + 0.02, 0, 0.03, 0, 0, q); add(pillow(0.2, 0.07, 0.12, 0.5, 0.7, 14), cm, 0, 0.0, -0.01, 0.3, 0, 0, q); };
      coat(-0.58, '#b5543c', 0.75, 1); coat(-0.36, '#2f4e6e', 0.9, 2); coat(0.08, '#d8b25a', 0.55, 3);
      { const q = grp(-0.14, 1.45, O.z1 - 0.12, 0); add(rb(0.26, 0.32, 0.12, 0.05), fab('#3aa592', 'linen', 99), 0, 0, 0, 0, 0, 0, q); add(rb(0.2, 0.12, 0.05, 0.03), fab('#2f8a7a', 'linen', 98), 0, -0.06, 0.07, 0, 0, 0, q); }
      for (const [x, c] of [[-0.55, '#e0453a'], [-0.32, '#2f4e6e'], [-0.1, '#f2f0ea']] as [number, string][]) for (const s2 of [-1, 1]) add(pillow(0.09, 0.08, 0.24, 0.5, 0.6, 12), col(c, 0.6), x + s2 * 0.05, 0.04, O.z1 - 0.2, 0, (s2 * 0.1), 0); }

    // =================================================================== KIDS ROOM
    { const B = HOUSE.leoBed, Q = HOUSE.broBed;
      /** bed: frame rails + legs, mattress (top = 0.62), headboard with posts + slats, footboard, puffy pillow(s), duvet with folds */
      const bed = (x0: number, x1: number, z0: number, z1: number, alongX: boolean, frame: THREE.Material, duv: THREE.Material | null, pillowC: string[], upholster?: THREE.Material) => {
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = alongX ? x1 - x0 : z1 - z0, W = alongX ? z1 - z0 : x1 - x0, q = grp(cx, 0, cz, alongX ? 0 : -Math.PI / 2);   // local x = length (head at -x), local z = width
        add(rb(L, 0.2, W, 0.02), frame, 0, 0.3, 0, 0, 0, 0, q); for (const a of [-1, 1]) for (const b of [-1, 1]) add(rb(0.07, 0.22, 0.07, 0.01), frame, a * (L / 2 - 0.04), 0.11, b * (W / 2 - 0.04), 0, 0, 0, q);
        flat(add(pillow(L - 0.06, 0.2, W - 0.06, 0.1, 0.22, 28), col('#f4f2ec', 0.85), 0, 0.51, 0, 0, 0, 0, q));   // mattress: top 0.61
        flat(add(rb(L - 0.04, 0.03, W - 0.04, 0.012), col('#e8e4da', 0.9), 0, 0.42, 0, 0, 0, 0, q));
        // headboard (-x) + footboard (+x)
        for (const [ex, hh] of [[-L / 2 - 0.03, 1.0], [L / 2 + 0.03, 0.62]] as [number, number][]) { for (const b of [-1, 1]) { add(rb(0.07, hh, 0.07, 0.015), frame, ex, hh / 2, b * (W / 2 + 0.01), 0, 0, 0, q); add(sph(0.045, 14), frame, ex, hh + 0.03, b * (W / 2 + 0.01), 0, 0, 0, q); }
          add(rb(0.05, 0.07, W, 0.015), frame, ex, hh - 0.06, 0, 0, 0, 0, q); add(rb(0.05, 0.06, W, 0.015), frame, ex, 0.44, 0, 0, 0, 0, q);
          if (upholster && ex < 0) add(pillow(0.08, hh - 0.6, W - 0.08, 0.2, 0.5, 20), upholster, ex + 0.01, (hh + 0.47) / 2, 0, 0, 0, 0, q);
          else { const n = Math.round(W / 0.12); for (let k = 0; k < n; k++) add(rb(0.03, hh - 0.56, 0.05, 0.01), frame, ex, (hh + 0.44) / 2 - 0.0, -W / 2 + (k + 0.5) * W / n, 0, 0, 0, q); } }
        pillowC.forEach((pc, i) => flat(add(pillow(0.36, 0.13, Math.min(0.6, W - 0.2), 0.3, 0.85, 20), fab(pc, 'linen', 62 + i, 0.4), -L / 2 + 0.24 + i * 0.05, 0.66 + i * 0.07, (pillowC.length > 1 ? (i - 0.5) * 0.06 : 0), 0, 0, -0.25 - i * 0.3, q)));
        if (duv) { add(duvet(L * 0.66, W - 0.04, 0.24, 5), duv, L / 2 - L * 0.33 - 0.02, 0.63, 0, 0, 0, 0, q);
          add(pillow(0.32, 0.06, W + 0.02, 0.25, 0.7, 16), duv, -L / 2 + L * 0.34, 0.65, 0, 0, 0, 0, q); }   // turned-down fold
        return q; };
      bed(B.x0, B.x1, B.z0, B.z1, true, pine, h.noLeoQuilt ? null : T(knitTex('#f3b6c4', 'stars', '#ffffff'), {side: THREE.DoubleSide}, 0.6), ['#ffffff']);
      const broBed = bed(Q.x0, Q.x1, Q.z0, Q.z1, false, pm('#34507a', 0.6, 63), T(knitTex('#3e5f8f', 'stars', '#f2d27a'), {side: THREE.DoubleSide}, 0.6), ['#f6f3ec', '#f2c94c'], fab('#8fa9c9', 'velvet', 64));
      { // teddy bear sitting on the brother's bed
        const tb = grp(-6.25, 0.64, -0.75, Math.PI / 2 + 0.3), fm = fab('#b07a4a', 'boucle', 65, 0.3), fl2 = fab('#e9cfa8', 'boucle', 66, 0.3);
        add(pillow(0.2, 0.24, 0.17, 0.75, 0.75, 16), fm, 0, 0.12, 0, 0, 0, 0, tb); add(sph(0.1, 16), fm, 0, 0.32, 0.01, 0, 0, 0, tb); for (const s2 of [-1, 1]) { add(sph(0.035, 10), fm, s2 * 0.075, 0.4, 0, 0, 0, 0, tb); add(pillow(0.07, 0.07, 0.17, 0.8, 0.8, 10), fm, s2 * 0.08, 0.04, 0.09, 0, 0, 0, tb); add(pillow(0.06, 0.15, 0.06, 0.8, 0.8, 10), fm, s2 * 0.11, 0.17, 0.04, 0.4, 0, s2 * 0.5, tb); }
        add(sph(0.045, 12), fl2, 0, 0.3, 0.085, 0, 0, 0, tb); add(sph(0.014, 8), black, 0, 0.315, 0.125, 0, 0, 0, tb); for (const s2 of [-1, 1]) add(sph(0.011, 8), black, s2 * 0.035, 0.35, 0.09, 0, 0, 0, tb);
        add(new THREE.TorusGeometry(0.06, 0.012, 8, 20), col('#e0453a', 0.6), 0, 0.235, 0.0, Math.PI / 2, 0, 0, tb); }
      void broBed;
      // nightstand between the beds: walnut, two drawers, lamp, alarm clock, books, glass of water
      const nx = -6.45, nz = -2.6; add(rb(0.5, 0.5, 0.42, 0.015), walnut, nx, 0.33, nz); for (const a of [-1, 1]) for (const b of [-1, 1]) add(cyl(0.018, 0.012, 0.1, 8), walnut, nx + a * 0.2, 0.05, nz + b * 0.16);
      shaker(0.46, 0.2, nx, 0.46, nz + 0.212, walnut, 1, 'knob'); shaker(0.46, 0.22, nx, 0.23, nz + 0.212, walnut, 1, 'knob');
      lamp(nx + 0.11, 0.58, nz - 0.06, '#7fb3a8', '#f7efe0', 0.8);
      { const ck = grp(nx - 0.12, 0.58, nz + 0.06, 0.3); add(rb(0.16, 0.09, 0.07, 0.02), col('#e0453a', 0.35), 0, 0.055, 0, 0, 0, 0, ck); const [c, gg] = cv(128, 64); gg.fillStyle = '#0b0b0d'; gg.fillRect(0, 0, 128, 64); gg.fillStyle = '#ff6a3a'; gg.font = '900 40px monospace'; gg.textAlign = 'center'; gg.fillText('7:30', 64, 48);
        flat(add(new THREE.PlaneGeometry(0.12, 0.055), new THREE.MeshBasicMaterial({map: tx(c), toneMapped: false}), 0, 0.055, 0.0355, 0, 0, 0, ck)); }
      books(nx - 0.1, 0.58, nz - 0.12, 0.18, Math.PI / 2, 7, 0.05, 0.14);
      // rug: soft braided round rug
      const rug = flat(add(new THREE.CircleGeometry(1, 64), std({map: rugRoundTex(['#efe6d6', '#a9c6e0', '#f2d27a', '#efe6d6', '#e8b4b8', '#b9cdb0']), roughness: 1}), -4.4, 0.012, -0.6, -Math.PI / 2)); rug.scale.set(1.45, 1.05, 1);
      // DESK (against the shared wall): oak top, drawer pedestal, legs, wall shelf above + pinboard, lamp, globe, notebook, pencil cup, laptop
      const dx = -2.45, dz = -2.4; add(rb(0.62, 0.035, 1.3, 0.008), oak, dx, 0.745, dz);
      for (const zz of [dz - 0.6]) for (const xx of [dx - 0.26, dx + 0.26]) add(rb(0.045, 0.73, 0.045, 0.01), oak, xx, 0.365, zz);
      add(rb(0.56, 0.72, 0.42, 0.01), pm('#f2efe8', 0.6, 67), dx, 0.37, dz + 0.42);
      { // the 3 drawer fronts face -x (into the room): build in a rotated group
        const dg = grp(dx - 0.285, 0, dz + 0.42, -Math.PI / 2); for (let k = 0; k < 3; k++) shaker(0.4, 0.21, 0, 0.6 - k * 0.235, 0, pm(['#e8a0a8', '#a9c6e0', '#f2d27a'][k], 0.6, 68 + k), 1, 'bar', 0, dg); }
      const mon = add(rb(0.04, 0.3, 0.5, 0.015), col('#2a2c33', 0.35), dx + 0.17, 1.03, dz - 0.2); flat(add(new THREE.PlaneGeometry(0.46, 0.26), std({map: tvTex(true), emissive: '#ffffff', emissiveMap: tvTex(true), emissiveIntensity: 0.35}), -0.021, 0, 0, 0, -Math.PI / 2, 0, mon));
      add(cyl(0.012, 0.012, 0.16, 8), col('#2a2c33', 0.35), dx + 0.18, 0.84, dz - 0.2); add(rb(0.14, 0.012, 0.18, 0.004), col('#2a2c33', 0.35), dx + 0.18, 0.77, dz - 0.2);
      add(rb(0.16, 0.012, 0.42, 0.004), col('#e8e8e4', 0.4), dx - 0.08, 0.77, dz - 0.2); add(rb(0.06, 0.02, 0.09, 0.01), col('#f4f1ea', 0.35), dx - 0.08, 0.775, dz + 0.1);   // keyboard + mouse
      add(rb(0.2, 0.012, 0.28, 0.004), col('#3a7bd5', 0.6), dx - 0.14, 0.768, dz - 0.5, 0, 0.25, 0); add(rb(0.19, 0.004, 0.27, 0.002), col('#fbfaf5', 0.8), dx - 0.14, 0.776, dz - 0.5, 0, 0.25, 0);   // notebook
      { const pc = grp(dx - 0.02, 0.763, dz + 0.42, 0); add(lathe([[0, 0], [0.04, 0], [0.042, 0.1], [0.038, 0.1], [0.036, 0.008], [0, 0.008]], 20), col('#e07a5f', 0.3), 0, 0, 0, 0, 0, 0, pc);
        inst(unitCyl, col('#ffffff', 0.5), [0, 1, 2, 3, 4].map((k) => ({p: [Math.cos(k * 1.3) * 0.015, 0.1, Math.sin(k * 1.3) * 0.015] as V3, r: [Math.cos(k) * 0.15, 0, Math.sin(k) * 0.15] as V3, s: [0.004, 0.16, 0.004] as V3, c: ['#f2c230', '#3a7bd5', '#3aa592', '#e0453a', '#c86ad8'][k]})), pc); }
      { const gl = grp(dx + 0.05, 0.763, dz + 0.2, 0); add(lathe([[0, 0], [0.06, 0], [0.05, 0.015], [0.012, 0.03], [0.012, 0.06], [0, 0.06]], 20), brass, 0, 0, 0, 0, 0, 0, gl);
        const gm = std({map: (() => { const [c, gg] = cv(256, 128); gg.fillStyle = '#5aa0d8'; gg.fillRect(0, 0, 256, 128); gg.fillStyle = '#7dbf5a'; const rq = rnd(5); for (let k = 0; k < 9; k++) { gg.beginPath(); gg.ellipse(rq() * 256, 20 + rq() * 88, 14 + rq() * 26, 8 + rq() * 18, rq() * 3, 0, 7); gg.fill(); } return tx(c); })(), roughness: 0.35});
        add(sph(0.1, 24), gm, 0, 0.17, 0, 0.4, 0, 0, gl); add(new THREE.TorusGeometry(0.11, 0.005, 6, 32, Math.PI), brass, 0, 0.17, 0, 0, Math.PI / 2, 0.4, gl); }
      // desk lamp (arm)
      { const dl = grp(dx + 0.12, 0.763, dz - 0.52, 0); add(cyl(0.06, 0.065, 0.02, 20), col('#f2c230', 0.35), 0, 0.01, 0, 0, 0, 0, dl); add(cyl(0.009, 0.009, 0.3, 8), col('#f2c230', 0.35), 0, 0.15, 0.03, 0.2, 0, 0, dl);
        add(cyl(0.008, 0.008, 0.26, 8), col('#f2c230', 0.35), 0, 0.37, -0.03, -0.7, 0, 0, dl); add(cyl(0.035, 0.07, 0.09, 20, ), std({color: '#f2c230', roughness: 0.35, side: THREE.DoubleSide, emissive: '#ffe0a0', emissiveIntensity: night ? 0.6 : 0}), 0, 0.44, -0.18, 2.2, 0, 0, dl); }
      { // desk chair: red seat shell on a 5-star base
        const ch = grp(dx - 0.55, 0, dz - 0.1, -Math.PI / 2 + 0.3), cm = fab('#d6533f', 'linen', 69, 0.3); add(pillow(0.46, 0.09, 0.44, 0.3, 0.4, 20), cm, 0, 0.48, 0, 0, 0, 0, ch);
        add(pillow(0.44, 0.44, 0.07, 0.3, 0.45, 20), cm, 0, 0.78, -0.21, -0.12, 0, 0, ch); add(cyl(0.02, 0.02, 0.35, 10), chrome, 0, 0.27, -0.21, 0, 0, 0, ch); add(cyl(0.025, 0.025, 0.36, 12), chrome, 0, 0.24, 0, 0, 0, 0, ch);
        for (let k = 0; k < 5; k++) { const a = k * 1.2566; add(rb(0.28, 0.03, 0.04, 0.01), black, Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12, 0, -a, 0, ch); add(sph(0.025, 10), black, Math.cos(a) * 0.25, 0.025, Math.sin(a) * 0.25, 0, 0, 0, ch); } }
      // wall shelf above the desk with books + toys, pinboard with notes
      add(rb(0.22, 0.03, 1.1, 0.008), oak, -2.21, 1.55, dz); for (const zz of [dz - 0.4, dz + 0.4]) add(box(0.14, 0.02, 0.02), brass, -2.17, 1.53, zz);
      books(-2.2, 1.565, dz + 0.2, 0.5, Math.PI / 2, 11, 0.22, 0.15); add(rb(0.1, 0.1, 0.1, 0.02), col('#e0453a', 0.4), -2.22, 1.615, dz - 0.3, 0, 0.3, 0); add(rb(0.08, 0.08, 0.08, 0.02), col('#3a7bd5', 0.4), -2.22, 1.705, dz - 0.3, 0, -0.2, 0);
      { const rk = grp(-2.22, 1.565, dz - 0.12, 0); add(cyl(0.04, 0.04, 0.14, 14), col('#f4f1ea', 0.35), 0, 0.07, 0, 0, 0, 0, rk); add(new THREE.ConeGeometry(0.04, 0.08, 14), col('#e0453a', 0.4), 0, 0.18, 0, 0, 0, 0, rk); for (let k = 0; k < 3; k++) add(box(0.005, 0.06, 0.04), col('#e0453a', 0.4), Math.cos(k * 2.1) * 0.04, 0.03, Math.sin(k * 2.1) * 0.04, 0, -k * 2.1, 0, rk); add(cyl(0.014, 0.014, 0.01, 12), col('#7fc8f0', 0.2), 0.0, 0.1, 0.04, Math.PI / 2, 0, 0, rk); }
      { const pb = grp(-2.1 - 0.012, 1.15, dz - 0.05, -Math.PI / 2); add(rb(0.72, 0.5, 0.02, 0.006), oak, 0, 0, 0, 0, 0, 0, pb); flat(add(box(0.66, 0.44, 0.012), std({map: (() => { const [c, gg] = cv(256, 160), rq = rnd(9); gg.fillStyle = '#c49a6c'; gg.fillRect(0, 0, 256, 160); for (let k = 0; k < 2200; k++) { gg.fillStyle = `rgba(${rq() > 0.5 ? '90,60,30' : '230,200,160'},0.35)`; gg.fillRect(rq() * 256, rq() * 160, 2, 2); }
        for (let k = 0; k < 6; k++) { const x = 12 + (k % 3) * 82 + rq() * 10, y = 10 + Math.floor(k / 3) * 74 + rq() * 8; gg.save(); gg.translate(x + 30, y + 30); gg.rotate((rq() - 0.5) * 0.25); gg.fillStyle = ['#fff6a8', '#ffffff', '#a8e0ff', '#ffc0cb', '#ffffff', '#c8f0b0'][k]; gg.fillRect(-30, -30, 62, 56);
          gg.strokeStyle = ['#3a7bd5', '#e0453a', '#3aa592'][k % 3]; gg.lineWidth = 2; for (let l = 0; l < 4; l++) { gg.beginPath(); gg.moveTo(-22, -18 + l * 11); gg.lineTo(-22 + 20 + rq() * 24, -18 + l * 11); gg.stroke(); } gg.fillStyle = ['#e0453a', '#3a7bd5', '#f2c230'][k % 3]; gg.beginPath(); gg.arc(0, -26, 4, 0, 7); gg.fill(); gg.restore(); }
        return tx(c); })(), roughness: 0.95}), 0, 0, 0.012, 0, 0, 0, pb)); }
      // WARDROBE (shared wall, front): painted, plinth + cornice, two shaker doors with long pulls, storage boxes on top
      { const wm = pm('#f2efe8', 0.6, 70), wd = grp(-2.42, 0, 0.6, -Math.PI / 2); add(rb(1.3, 2.0, 0.6, 0.01), wm, 0, 1.06, 0, 0, 0, 0, wd); add(box(1.26, 0.08, 0.56), col('#d9d4c8', 0.6), 0, 0.04, 0.01, 0, 0, 0, wd);
        add(rb(1.36, 0.06, 0.64, 0.01), wm, 0, 2.09, 0, 0, 0, 0, wd); for (const s2 of [-1, 1]) shaker(0.63, 1.9, s2 * 0.322, 1.06, 0.305, wm, 1, 'vbar', -s2 * 0.24, wd);
        add(rb(0.42, 0.24, 0.36, 0.03), fab('#7fb3a8', 'linen', 72), -0.3, 2.24, 0, 0, 0.1, 0, wd); add(rb(0.36, 0.2, 0.32, 0.03), fab('#e8b4b8', 'linen', 73), 0.25, 2.22, 0, 0, -0.08, 0, wd); }
      // laundry basket by the wardrobe with a hoodie spilling out
      { const lb = grp(-2.45, 0, 1.65, 0); add(lathe([[0, 0], [0.17, 0], [0.2, 0.36], [0.21, 0.37], [0.19, 0.37], [0.18, 0.02], [0, 0.02]], 28), T(knitTex('#d8c7a4', 'knit', '#ffffff', 74), {}, 0.25), 0, 0, 0, 0, 0, 0, lb);
        add(pillow(0.3, 0.1, 0.26, 0.5, 0.6, 16, 0.2), fab('#7a5cd6', 'linen', 75), 0, 0.38, 0, 0.2, 0.4, 0.1, lb); }
      // BOOKSHELF on the back wall right of the window: pine, 5 shelves, books, baskets in the bottom row, globe-less toys
      const bx = -3.0, bz2 = K.z0 + 0.17; for (const y of [0.05, 0.5, 0.95, 1.4, 1.85]) add(rb(1.1, 0.03, 0.3, 0.006), pine, bx, y, bz2); for (const x of [bx - 0.55, bx + 0.55]) add(rb(0.035, 1.88, 0.3, 0.006), pine, x, 0.95, bz2);
      flat(add(box(1.08, 1.84, 0.01), pm('#a9c6e0', 0.6, 76), bx, 0.95, K.z0 + 0.025));
      for (const s2 of [-1, 1]) add(pillow(0.48, 0.36, 0.27, 0.12, 0.35, 16), T(knitTex(s2 < 0 ? '#c9b48c' : '#b9cdb0', 'knit', '#fff', 77), {}, 0.25), bx + s2 * 0.26, 0.245, bz2);
      books(bx - 0.1, 0.515, bz2, 0.86, 0, 13, 0.3, 0.2); books(bx + 0.2, 0.965, bz2, 0.6, 0, 17, 0.28, 0.2); books(bx - 0.25, 1.415, bz2, 0.5, 0, 19, 0.26, 0.2);
      add(rb(0.14, 0.14, 0.14, 0.03), col('#e0453a', 0.4), bx - 0.38, 1.035, bz2, 0, 0.3, 0); add(rb(0.12, 0.12, 0.12, 0.03), col('#f2c230', 0.4), bx - 0.38, 1.165, bz2, 0, -0.2, 0);
      { const tr = grp(bx + 0.3, 1.415, bz2, 0); add(cyl(0.06, 0.07, 0.04, 16), walnut, 0, 0.02, 0, 0, 0, 0, tr); add(lathe([[0.012, 0], [0.012, 0.08], [0.05, 0.1], [0.065, 0.2], [0.0, 0.2]], 20), brass, 0, 0.04, 0, 0, 0, 0, tr); }
      plant('trail', bx + 0.35, 1.865, bz2, 1.0, terracotta, 3);
      { const dn = grp(bx - 0.3, 1.865, bz2, 0.4), gm = col('#5fb36a', 0.45); add(pillow(0.22, 0.1, 0.1, 0.6, 0.7, 14), gm, 0, 0.07, 0, 0, 0, 0, dn); add(pillow(0.06, 0.16, 0.06, 0.7, 0.8, 10), gm, 0.1, 0.15, 0, 0, 0, -0.5, dn); add(sph(0.045, 12), gm, 0.16, 0.24, 0, 0, 0, 0, dn); add(pillow(0.12, 0.04, 0.04, 0.6, 0.8, 10), gm, -0.15, 0.05, 0, 0, 0, 0.5, dn);
        for (const [px, pz] of [[-0.06, 0.03], [0.06, 0.03], [-0.06, -0.03], [0.06, -0.03]]) add(cyl(0.02, 0.02, 0.05, 8), gm, px, 0.025, pz, 0, 0, 0, dn); for (let k = 0; k < 4; k++) add(new THREE.ConeGeometry(0.018, 0.04, 6), col('#f2c230', 0.5), -0.06 + k * 0.05, 0.13, 0, 0, 0, 0, dn); }
      // TOY CHEST + toys, BEANBAG, ball, blocks, toy car
      { const tc = grp(-6.4, 0, 2.95, 0), tm2 = pm('#e8a0a8', 0.6, 78); add(rb(0.9, 0.46, 0.5, 0.02), tm2, 0, 0.25, 0, 0, 0, 0, tc); for (const s2 of [-1, 1]) add(rb(0.06, 0.48, 0.52, 0.01), pine, s2 * 0.45, 0.25, 0, 0, 0, 0, tc);
        add(rb(0.98, 0.05, 0.56, 0.015), pine, 0, 0.5, 0, 0, 0, 0, tc); shaker(0.8, 0.36, 0, 0.26, 0.252, tm2, 1, 'none', 0, tc); add(sph(0.06, 16), col('#f2c230', 0.4), 0, 0.26, 0.29, 0, 0, 0, tc);
        add(rb(0.12, 0.12, 0.12, 0.02), col('#3a7bd5', 0.4), -0.3, 0.585, 0.05, 0, 0.4, 0, tc); add(rb(0.12, 0.12, 0.12, 0.02), col('#3aa592', 0.4), -0.18, 0.585, -0.05, 0, -0.2, 0, tc); }
      const bean = add(pillow(0.95, 0.7, 0.9, 0.7, 0.75, 32, 0.25), fab('#8c74d6', 'velvet', 79, 0.4), -5.35, 0.33, 3.15, 0, 0.5, 0); bean.scale.set(1, 1, 1);
      flat(add(pillow(0.3, 0.07, 0.3, 0.4, 0.8, 16), fab('#f2c94c', 'linen', 80), -5.25, 0.55, 3.1, 0.25, 0.4, 0.1));
      { const bm = std({map: (() => { const [c, gg] = cv(128, 64); gg.fillStyle = '#f2c230'; gg.fillRect(0, 0, 128, 64); gg.fillStyle = '#e0453a'; gg.fillRect(0, 26, 128, 12); gg.fillStyle = '#3a7bd5'; gg.fillRect(40, 0, 12, 64); return tx(c); })(), roughness: 0.4});
        add(sph(0.13, 24), bm, -4.2, 0.13, 1.6, 0.3, 0.5, 0); }
      inst(rb(1, 1, 1, 0.15), col('#ffffff', 0.4), [0, 1, 2, 3, 4, 5].map((k) => ({p: [-3.6 + (k % 4) * 0.15 + (k > 3 ? 0.07 : 0), 0.06 + (k > 3 ? 0.12 : 0), 1.0 + (k % 2) * 0.08] as V3, r: [0, k * 0.4, 0] as V3, s: 0.12, c: ['#e0453a', '#3a7bd5', '#3aa592', '#f2c230', '#c86ad8', '#f28c28'][k]})));
      { const car = grp(-3.3, 0, 1.55, 0.7); add(rb(0.22, 0.07, 0.11, 0.02), col('#e0453a', 0.3), 0, 0.06, 0, 0, 0, 0, car); add(rb(0.11, 0.06, 0.1, 0.02), col('#bfe3f5', 0.1), -0.01, 0.115, 0, 0, 0, 0, car); for (const a of [-1, 1]) for (const b of [-1, 1]) add(cyl(0.028, 0.028, 0.02, 14), black, a * 0.07, 0.028, b * 0.055, Math.PI / 2, 0, 0, car); }
      // WALL DECOR: framed posters, bunting over the brother's bed, star decals
      picture(K.x0 + 0.012, 1.85, -0.4, Math.PI / 2, 0.5, 0.7, posterArt(0), pm('#f2efe8', 0.6, 81), 0.03);
      picture(-4.0, 1.75, K.z1 - 0.012, Math.PI, 0.55, 0.75, posterArt(1), oak, 0.03);
      picture(-5.35, 1.95, K.z1 - 0.012, Math.PI, 0.32, 0.4, frameArt(4), walnut); picture(-5.35, 1.45, K.z1 - 0.012, Math.PI, 0.32, 0.32, frameArt(5), walnut); picture(-4.85, 1.7, K.z1 - 0.012, Math.PI, 0.3, 0.4, frameArt(6), walnut);
      { const bt: It[] = [], cs = ['#e0453a', '#f2c230', '#3a7bd5', '#3aa592', '#e8a0a8', '#f28c28']; for (let k = 0; k < 9; k++) { const zz = -1.55 + k * 0.25, yy = 2.3 - Math.sin((k + 0.5) / 9 * Math.PI) * 0.18;
          bt.push({p: [K.x0 + 0.03, yy - 0.08, zz], r: [0, Math.PI / 2, Math.PI], s: [0.18, 0.18, 1], c: cs[k % cs.length]}); }
        const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0, 0.5, 0], 3)); tri.setIndex([0, 1, 2]); tri.computeVertexNormals();
        inst(tri, std({color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide}), bt, g, false);
        const pts = Array.from({length: 20}, (_, k) => new THREE.Vector3(K.x0 + 0.03, 2.3 - Math.sin(k / 19 * Math.PI) * 0.18 + 0.01, -1.67 + k / 19 * 2.24)); flat(add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.004, 4), col('#f4f1ea', 0.8), 0, 0, 0)); }
      // string lights along the back wall (warm bulbs on a sagging wire)
      { const pts: THREE.Vector3[] = []; const bl: It[] = []; for (let k = 0; k <= 30; k++) { const x = -6.9 + k * (3.5 / 30) * 1.0, sag = 0.12 * Math.abs(Math.sin(k / 10 * Math.PI)); pts.push(new THREE.Vector3(x, 2.58 - sag, K.z0 + 0.06)); if (k % 2 === 1) bl.push({p: [x, 2.58 - sag - 0.04, K.z0 + 0.07], s: [0.025, 0.035, 0.025], c: ['#ffe9a8', '#ffd0c0', '#d0ecff'][k % 3]}); }
        flat(add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.003, 4), col('#2a2c33', 0.6), 0, 0, 0)); inst(sph(1, 10), std({color: '#ffffff', emissive: '#ffd890', emissiveIntensity: night ? 2 : 0.35, roughness: 0.3}), bl, g, false); }
      // ceiling light: flush dome with brass ring
      add(lathe([[0, 0], [0.3, 0], [0.3, -0.02], [0.26, -0.08], [0.15, -0.13], [0, -0.14]], 32), std({color: '#fffaf0', emissive: '#fff1d0', emissiveIntensity: night ? 1.2 : 0.15, roughness: 0.4}), K.c[0], H - 0.005, K.c[1]);
      add(new THREE.TorusGeometry(0.3, 0.012, 8, 40), brass, K.c[0], H - 0.02, K.c[1], Math.PI / 2, 0, 0); }

    // =================================================================== KITCHEN (back wall of the open plan)
    { const bz = O.z0, cab = pm('#3f5871', 0.6, 101), upper = pm('#e6dfcf', 0.6, 102), top = T(marbleTex(), {}, 1.2), cy = 0.91, fz = bz + 0.62;
      flat(add(new THREE.PlaneGeometry(8, 2.6), T(floorTileTex('#d6cfc2'), {roughness: 1}, 1.2), 2, 0.004, bz + 1.3, -Math.PI / 2));
      flat(add(new THREE.PlaneGeometry(3.0, 0.75), std({map: rugRectTex(['#e9dfcc', '#5d7690', '#c0673f', '#8d9d86'], 'kilim', 43), roughness: 1}), 0.6, 0.012, bz + 1.0, -Math.PI / 2));   // runner
      const x0 = -1.85, x1 = 3.6;
      add(box(x1 - x0, 0.77, 0.6), cab, (x0 + x1) / 2, 0.1 + 0.385, bz + 0.3); add(box(x1 - x0, 0.1, 0.54), col('#2a3440', 0.6), (x0 + x1) / 2, 0.05, bz + 0.27);   // carcass + toe kick
      // countertop around the sink cut-out
      const ct = (a: number, b: number, z0: number, z1: number) => add(box(b - a, 0.04, z1 - z0), top, (a + b) / 2, cy - 0.02, bz + (z0 + z1) / 2);
      ct(x0 - 0.02, 0.8, 0, 0.65); ct(1.4, x1 + 0.02, 0, 0.65); ct(0.8, 1.4, 0, 0.12); ct(0.8, 1.4, 0.55, 0.65);
      // fronts: unit list
      type U = [number, number, 'drawers' | 'door' | 'sink' | 'dw' | 'oven'];
      const units: U[] = [[-1.85, -1.25, 'drawers'], [-1.25, -0.65, 'door'], [-0.65, -0.05, 'drawers'], [-0.05, 0.55, 'door'], [0.55, 1.65, 'sink'], [1.65, 2.4, 'dw'], [2.4, 3.0, 'oven'], [3.0, 3.6, 'drawers']];
      for (const [a, b, k] of units) { const w = b - a - 0.006, cx = (a + b) / 2, z = fz + 0.006;
        if (k === 'drawers') { shaker(w, 0.18, cx, 0.77, z, cab); shaker(w, 0.25, cx, 0.545, z, cab); shaker(w, 0.3, cx, 0.255, z, cab); }
        else if (k === 'door') { shaker(w, 0.16, cx, 0.78, z, cab); shaker(w, 0.58, cx, 0.405, z, cab, 1, 'knob', w / 2 - 0.07); }
        else if (k === 'sink') { add(box(w, 0.14, 0.02), cab, cx, 0.79, z); for (const s2 of [-1, 1]) shaker(w / 2 - 0.003, 0.6, cx + s2 * w / 4, 0.4, z, cab, 1, 'knob', -s2 * (w / 4 - 0.07)); }
        else if (k === 'dw') { shaker(w, 0.76, cx, 0.48, z, cab, 1, 'bar'); }
        else { // oven: steel fascia, dark glass window, handle, control strip with knobs + clock
          add(box(w, 0.77, 0.02), T(brushedTex('#b9bec6'), {metalness: 0.8, roughness: 0.32}, 0.6), cx, 0.485, z); add(rb(w - 0.08, 0.36, 0.012, 0.01), darkGlass, cx, 0.4, z + 0.012);
          add(rb(w - 0.18, 0.2, 0.004, 0.01), col('#3a2e26', 0.3, 0.2), cx, 0.4, z + 0.019); add(cyl(0.011, 0.011, w - 0.12, 10), chrome, cx, 0.64, z + 0.05, 0, 0, Math.PI / 2); for (const s2 of [-1, 1]) add(cyl(0.007, 0.007, 0.04, 8), chrome, cx + s2 * (w / 2 - 0.1), 0.64, z + 0.03, Math.PI / 2, 0, 0);
          add(box(w, 0.11, 0.024), col('#1c1e22', 0.35, 0.3), cx, 0.81, z + 0.004); for (let i = 0; i < 4; i++) add(cyl(0.018, 0.018, 0.022, 14), chrome, cx - 0.21 + i * 0.12 + (i > 1 ? 0.06 : 0), 0.81, z + 0.024, Math.PI / 2, 0, 0);
          flat(add(new THREE.PlaneGeometry(0.06, 0.025), new THREE.MeshBasicMaterial({color: '#6fe0a0', toneMapped: false}), cx + 0.0, 0.81, z + 0.0175));
          // tea towel over the handle
          add(drape(0.2, 0.32, 2, 0.006, 9), T(knitTex('#f2f0ea', 'check', '#c0673f'), {side: THREE.DoubleSide}, 0.4), cx + 0.08, 0.5, z + 0.065); } }
      // sink: steel basin, drain, gooseneck tap, soap, sponge
      { const sx2 = 1.1, sz = bz + 0.335, bw = 0.6, bd = 0.43, dep = 0.2, sm2 = T(brushedTex('#c4c9d0'), {metalness: 0.85, roughness: 0.28}, 0.5);
        add(box(bw, 0.01, bd), sm2, sx2, cy - dep, sz); for (const s2 of [-1, 1]) { add(box(0.01, dep, bd), sm2, sx2 + s2 * bw / 2, cy - dep / 2, sz); add(box(bw, dep, 0.01), sm2, sx2, cy - dep / 2, sz + s2 * bd / 2); }
        flat(add(cyl(0.035, 0.035, 0.004, 16), col('#55595f', 0.3, 0.8), sx2, cy - dep + 0.007, sz));
        const tz = bz + 0.085, tp = [[sx2, cy, tz], [sx2, cy + 0.24, tz], [sx2, cy + 0.33, tz + 0.06], [sx2, cy + 0.3, tz + 0.17], [sx2, cy + 0.21, tz + 0.21]].map((p) => new THREE.Vector3(...p));
        add(cyl(0.028, 0.032, 0.04, 16), chrome, sx2, cy + 0.02, tz); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tp), 30, 0.013, 10), chrome, 0, 0, 0); add(cyl(0.008, 0.008, 0.09, 8), chrome, sx2 + 0.045, cy + 0.07, tz, 0, 0, -1.1);
        add(lathe([[0, 0], [0.032, 0], [0.034, 0.12], [0.02, 0.14], [0.008, 0.15], [0, 0.15]], 16), col('#7fb3a8', 0.15), sx2 + 0.38, cy, bz + 0.12); add(cyl(0.005, 0.005, 0.04, 6), chrome, sx2 + 0.38, cy + 0.17, bz + 0.12);
        add(rb(0.09, 0.03, 0.06, 0.01), col('#f2c230', 0.9), sx2 + 0.38, cy + 0.015, bz + 0.22); }
      // dish rack with plates + cups
      { const dr = grp(1.95, cy, bz + 0.33, 0); add(rb(0.44, 0.015, 0.32, 0.006), col('#e9e6df', 0.4), 0, 0.008, 0, 0, 0, 0, dr);
        const wires: It[] = []; for (const zz of [-0.13, 0.13]) for (let k = 0; k < 9; k++) wires.push({p: [-0.2 + k * 0.05, 0.08, zz], s: [0.003, 0.14, 0.003]}); for (const yy of [0.03, 0.15]) for (const zz of [-0.13, 0.13]) wires.push({p: [0, yy, zz], r: [0, 0, Math.PI / 2], s: [0.003, 0.42, 0.003]});
        inst(unitCyl, chrome, wires, dr, false);
        inst(cyl(1, 1, 1, 28), ceramic, [0, 1, 2, 3, 4].map((k) => ({p: [-0.17 + k * 0.045, 0.12, -0.02] as V3, r: [0, 0, Math.PI / 2 - 0.12] as V3, s: [0.11, 0.012, 0.11] as V3, c: k % 2 ? '#ffffff' : '#dfe9ef'})), dr);
        for (const [xx, c] of [[0.1, '#c0673f'], [0.17, '#5d7690']] as [number, string][]) { const cu = mug(xx, 0.13, 0.05, c, 0, dr); cu.rotation.x = Math.PI; } }
      // hob + pot + pan
      { const hx = 2.7; add(rb(0.58, 0.012, 0.5, 0.004), col('#0d0e10', 0.08, 0.3), hx, cy + 0.006, bz + 0.31);
        for (const [a, b, rad] of [[-0.14, -0.11, 0.085], [0.14, -0.11, 0.065], [-0.14, 0.12, 0.065], [0.14, 0.12, 0.085]] as [number, number, number][]) flat(add(new THREE.TorusGeometry(rad, 0.003, 4, 40), col('#5a5d63', 0.4), hx + a, cy + 0.013, bz + 0.31 + b, Math.PI / 2, 0, 0));
        const pot = grp(hx - 0.14, cy + 0.012, bz + 0.2, 0.3), pc = col('#c8452f', 0.25); add(lathe([[0, 0], [0.11, 0], [0.12, 0.01], [0.12, 0.15], [0.125, 0.155], [0.11, 0.155], [0.11, 0.015], [0, 0.015]], 28), pc, 0, 0, 0, 0, 0, 0, pot);
        add(lathe([[0, 0.05], [0.04, 0.045], [0.12, 0.01], [0.125, 0], [0, 0]], 28), pc, 0, 0.155, 0, 0, 0, 0, pot); add(sph(0.018, 10), black, 0, 0.21, 0, 0, 0, 0, pot); for (const s2 of [-1, 1]) add(rb(0.05, 0.02, 0.04, 0.008), pc, s2 * 0.14, 0.12, 0, 0, 0, 0, pot);
        const pan = grp(hx + 0.14, cy + 0.012, bz + 0.43, -0.5); add(lathe([[0, 0], [0.1, 0], [0.12, 0.045], [0.112, 0.045], [0.095, 0.008], [0, 0.008]], 28), col('#2a2c30', 0.35, 0.4), 0, 0, 0, 0, 0, 0, pan); add(rb(0.2, 0.02, 0.03, 0.01), walnut, 0.21, 0.04, 0, 0, 0, 0.1, pan); }
      // hood: steel canopy (square frustum) + chimney
      { const hm = T(brushedTex('#c4c9d0'), {metalness: 0.8, roughness: 0.3}, 0.6), can = add(cyl(0.13 * Math.SQRT2, 0.36 * Math.SQRT2, 0.24, 4), hm, 2.7, 1.74, bz + 0.25, 0, Math.PI / 4, 0); can.scale.set(1, 1, 0.68);
        add(box(0.73, 0.04, 0.5), hm, 2.7, 1.6, bz + 0.25); add(box(0.27, H - 1.86, 0.24), hm, 2.7, (1.86 + H) / 2, bz + 0.12); flat(add(box(0.6, 0.005, 0.4), col('#3a3d42', 0.5, 0.5), 2.7, 1.577, bz + 0.25)); }
      // subway backsplash (under the window only up to the sill)
      const bs = T(subwayTex(), {}, 0.6, false); const bsp = (a: number, b: number, y0: number, y1: number) => flat(add(new THREE.PlaneGeometry(b - a, y1 - y0), bs, (a + b) / 2, (y0 + y1) / 2, bz + 0.004));
      bsp(x0, 0.28, cy, 1.69); bsp(0.28, 1.92, cy, 1.06); bsp(1.92, x1, cy, 1.69);
      // upper cabinets with cornice + under-cabinet light strip
      const upperRun = (a: number, b: number, n: number) => { const w = b - a, cx = (a + b) / 2; add(box(w, 0.72, 0.34), upper, cx, 2.05, bz + 0.17); add(rb(w + 0.04, 0.05, 0.38, 0.01), upper, cx, 2.435, bz + 0.19); add(box(w + 0.02, 0.025, 0.37), upper, cx, 2.475, bz + 0.185);
        for (let k = 0; k < n; k++) shaker(w / n - 0.006, 0.7, a + (k + 0.5) * w / n, 2.05, bz + 0.346, upper, 1, 'knob', (k % 2 ? -1 : 1) * (w / n / 2 - 0.06));
        flat(add(box(w - 0.06, 0.01, 0.03), std({color: '#fff6e0', emissive: '#ffe6b0', emissiveIntensity: night ? 1.5 : 0.5}), cx, 1.685, bz + 0.3)); };
      upperRun(x0, 0.25, 3); upperRun(1.95, 2.33, 1); upperRun(3.07, x1, 1);
      // open oak shelf above the window: plates, jars, a trailing plant
      { add(rb(1.5, 0.035, 0.24, 0.006), oak, 1.1, 2.38, bz + 0.12); for (const xx of [0.5, 1.7]) add(box(0.02, 0.12, 0.18), brass, xx, 2.31, bz + 0.1);
        inst(cyl(1, 1, 1, 28), ceramic, [0, 1, 2, 3].map((k) => ({p: [0.55 + k * 0.012, 2.52, bz + 0.09] as V3, r: [Math.PI / 2 - 0.15, 0, 0] as V3, s: [0.12, 0.012, 0.12] as V3, c: k % 2 ? '#ffffff' : '#e7eef2'})));
        for (const [xx, hh, c] of [[0.85, 0.16, '#f2efe6'], [0.97, 0.12, '#c0673f'], [1.07, 0.18, '#f2efe6'], [1.32, 0.1, '#5d7690']] as [number, number, string][]) { add(lathe([[0, 0], [0.045, 0], [0.048, hh * 0.9], [0.04, hh], [0, hh]], 20), col(c, 0.25), xx, 2.398, bz + 0.12); add(cyl(0.043, 0.043, 0.02, 20), oak, xx, 2.398 + hh + 0.01, bz + 0.12); }
        plant('trail', 1.6, 2.398, bz + 0.12, 1.0, ceramic, 5); }
      // fridge: brushed steel, french doors + freezer drawer, long pulls, magnets & drawings
      { const fx = 4.1, fm = col('#d3d7dc', 0.3, 0.7), ff = bz + 0.79; add(rb(0.84, 1.95, 0.72, 0.02), fm, fx, 0.975, bz + 0.42);
        for (const [a, b, c2, d] of [[fx, 0.725, 0.84, 0.008], [fx, 1.35, 0.006, 1.2]] as [number, number, number, number][]) flat(add(box(c2, d, 0.01), col('#3a3d42', 0.6), a, b, ff));
        for (const s2 of [-1, 1]) pull(fx + s2 * 0.045, 1.35, ff, 0.5, true); pull(fx, 0.62, ff, 0.5, false);
        flat(add(new THREE.PlaneGeometry(0.36, 0.7), std({map: magnetsTex(), transparent: true, alphaTest: 0.05, roughness: 0.8}), fx - 0.21, 1.35, ff + 0.006));
        add(rb(0.38, 0.2, 0.3, 0.03), T(knitTex('#c9b48c', 'knit', '#fff', 104), {}, 0.25), fx - 0.1, 2.05, bz + 0.45); add(lathe([[0, 0], [0.06, 0], [0.07, 0.1], [0.05, 0.22], [0.025, 0.26], [0, 0.26]], 18), col('#3f6b52', 0.15), fx + 0.22, 1.95, bz + 0.45);
        const ck = grp(fx, 2.4, bz + 0.025, 0); add(cyl(0.16, 0.16, 0.035, 36), walnut, 0, 0, 0, Math.PI / 2, 0, 0, ck); add(cyl(0.135, 0.135, 0.04, 36), col('#fbf8f0', 0.6), 0, 0, 0.003, Math.PI / 2, 0, 0, ck);
        for (let k = 0; k < 12; k++) add(box(0.006, k % 3 ? 0.015 : 0.03, 0.004), black, Math.sin(k * Math.PI / 6) * 0.115, Math.cos(k * Math.PI / 6) * 0.115, 0.024, 0, 0, -k * Math.PI / 6, ck);
        add(box(0.008, 0.08, 0.004), black, 0.02, 0.03, 0.028, 0, 0, -0.6, ck); add(box(0.006, 0.11, 0.004), black, -0.02, -0.04, 0.03, 0, 0, 2.8, ck); }
      // coffee nook under the side window: low cabinet, coffee machine, mugs, a jar of cookies
      { const nx2 = 5.27, cw = 1.28; add(box(cw, 0.66, 0.44), walnut, nx2, 0.42, bz + 0.22); add(rb(cw + 0.03, 0.035, 0.47, 0.006), oak, nx2, 0.77, bz + 0.235); add(box(cw - 0.04, 0.09, 0.4), col('#3a2a1e', 0.7), nx2, 0.045, bz + 0.2);
        for (const s2 of [-1, 1]) shaker(cw / 2 - 0.01, 0.62, nx2 + s2 * cw / 4, 0.42, bz + 0.446, walnut, 1, 'knob', -s2 * (cw / 4 - 0.07));
        const cm = grp(nx2 - 0.3, 0.79, bz + 0.27, 0); add(rb(0.22, 0.32, 0.3, 0.03), col('#2a2c30', 0.35, 0.2), 0, 0.16, 0, 0, 0, 0, cm); add(rb(0.18, 0.04, 0.12, 0.01), chrome, 0, 0.27, 0.12, 0, 0, 0, cm); add(rb(0.16, 0.02, 0.1, 0.005), chrome, 0, 0.012, 0.13, 0, 0, 0, cm);
        mug(0, 0.022, 0.13, '#f2efe6', 0, cm); add(cyl(0.012, 0.012, 0.04, 8), chrome, 0, 0.23, 0.13, 0, 0, 0, cm);
        mug(nx2 - 0.02, 0.79, bz + 0.33, '#c0673f', 0.8); mug(nx2 + 0.1, 0.79, bz + 0.3, '#7fb3a8', -0.4);
        add(lathe([[0, 0], [0.07, 0], [0.075, 0.16], [0.06, 0.17], [0, 0.17]], 20), std({color: '#e6f0f4', roughness: 0.05, transparent: true, opacity: 0.45}), nx2 + 0.33, 0.79, bz + 0.24); add(cyl(0.065, 0.065, 0.03, 20), oak, nx2 + 0.33, 0.975, bz + 0.24);
        inst(cyl(1, 1, 1, 14), col('#c08a4a', 0.8), [0, 1, 2, 3].map((k) => ({p: [nx2 + 0.33 + (k % 2 - 0.5) * 0.05, 0.81 + Math.floor(k / 2) * 0.05, bz + 0.24 + (k % 2 - 0.5) * 0.02] as V3, r: [0.3 * k, 0, 0.2] as V3, s: [0.035, 0.008, 0.035] as V3})));
        plant('herb', nx2 + 0.18, 0.79, bz + 0.12, 1.4, terracotta, 7); }
      // counter clutter (left): microwave, toaster, kettle, canisters, cutting board + bread, herbs; (right of hob): utensil crock, oil, salt & pepper; knife block
      { const mw = grp(-1.5, cy, bz + 0.3, 0); add(rb(0.5, 0.3, 0.36, 0.02), col('#ecebe6', 0.3), 0, 0.15, 0, 0, 0, 0, mw); add(rb(0.33, 0.21, 0.01, 0.01), darkGlass, -0.06, 0.15, 0.18, 0, 0, 0, mw); add(box(0.1, 0.24, 0.006), col('#2a2c30', 0.4), 0.18, 0.15, 0.18, 0, 0, 0, mw);
        add(cyl(0.008, 0.008, 0.18, 8), chrome, 0.11, 0.15, 0.2, 0, 0, 0, mw); flat(add(new THREE.PlaneGeometry(0.06, 0.02), new THREE.MeshBasicMaterial({color: '#6fe0a0', toneMapped: false}), 0.18, 0.23, 0.184, 0, 0, 0, mw)); }
      { const ts = grp(-0.98, cy, bz + 0.3, 0.1); add(rb(0.28, 0.18, 0.16, 0.05), col('#9fc4c8', 0.3), 0, 0.09, 0, 0, 0, 0, ts); for (const s2 of [-1, 1]) flat(add(box(0.2, 0.004, 0.025), black, 0, 0.181, s2 * 0.03, 0, 0, 0, ts)); add(rb(0.03, 0.02, 0.02, 0.005), chrome, 0.15, 0.13, 0, 0, 0, 0, ts); }
      { const kt = grp(-0.6, cy, bz + 0.28, -0.6), km = col('#f2efe6', 0.2); add(lathe([[0, 0], [0.085, 0], [0.1, 0.06], [0.095, 0.15], [0.06, 0.2], [0.03, 0.21], [0, 0.21]], 28), km, 0, 0, 0, 0, 0, 0, kt);
        add(new THREE.TorusGeometry(0.07, 0.012, 8, 20, Math.PI), black, 0, 0.2, 0, 0, 0, 0, kt); add(cyl(0.012, 0.025, 0.12, 10), km, 0.11, 0.13, 0, 0, 0, -0.9, kt); add(sph(0.016, 10), black, 0, 0.215, 0, 0, 0, 0, kt); }
      for (const [x, c, hh] of [[-0.32, '#f2efe6', 0.2], [-0.18, '#f2efe6', 0.16], [-0.05, '#f2efe6', 0.12]] as [number, string, number][]) { add(lathe([[0, 0], [0.055, 0], [0.058, hh], [0, hh]], 20), col(c, 0.2), x, cy, bz + 0.16); add(lathe([[0, 0], [0.06, 0], [0.06, 0.02], [0.015, 0.03], [0.012, 0.05], [0, 0.05]], 20), oak, x, cy + hh, bz + 0.16); }
      { add(rb(0.03, 0.4, 0.28, 0.01), oak, 0.3, cy + 0.2, bz + 0.05, -0.12 + Math.PI / 2, Math.PI / 2, 0); add(rb(0.36, 0.02, 0.24, 0.008), oak, 0.3, cy + 0.01, bz + 0.33, 0, 0.15, 0);
        add(pillow(0.26, 0.12, 0.13, 0.6, 0.6, 18), T(knitTex('#c8894a', 'knit', '#fff', 105), {}, 0.15), 0.28, cy + 0.08, bz + 0.33, 0, 0.15, 0); }
      plant('herb', 0.62, cy, bz + 0.16, 1, terracotta, 9);
      { add(rb(0.12, 0.22, 0.1, 0.02), walnut, 2.25, cy + 0.11, bz + 0.12, -0.15, 0, 0); for (let k = 0; k < 4; k++) add(rb(0.02, 0.08, 0.016, 0.005), black, 2.21 + (k % 2) * 0.04, cy + 0.25, bz + 0.1 + Math.floor(k / 2) * 0.03, -0.15, 0, 0); }
      { add(lathe([[0, 0], [0.07, 0], [0.072, 0.16], [0.065, 0.16], [0, 0.02]], 20), col('#5d7690', 0.2), 3.3, cy, bz + 0.18); inst(unitCyl, oak, [0, 1, 2, 3].map((k) => ({p: [3.3 + Math.cos(k * 1.6) * 0.02, cy + 0.22, bz + 0.18 + Math.sin(k * 1.6) * 0.02] as V3, r: [Math.cos(k * 2) * 0.2, 0, Math.sin(k * 2) * 0.2] as V3, s: [0.008, 0.3, 0.008] as V3})));
        add(lathe([[0, 0], [0.035, 0], [0.036, 0.18], [0.012, 0.24], [0.01, 0.28], [0, 0.28]], 16), std({color: '#a8b85a', roughness: 0.05, transparent: true, opacity: 0.8}), 3.47, cy, bz + 0.13);
        for (const [xx, c] of [[3.15, '#f4f1ea'], [3.2, '#2a2c30']] as [number, string][]) add(lathe([[0, 0], [0.018, 0], [0.02, 0.06], [0.012, 0.09], [0, 0.09]], 12), col(c, 0.3), xx, cy, bz + 0.45); }
      // calendar on the shared wall
      { const [c, gg] = cv(128, 180); gg.fillStyle = '#fbfaf5'; gg.fillRect(0, 0, 128, 180); gg.fillStyle = '#7fb3a8'; gg.fillRect(0, 0, 128, 60); gg.fillStyle = '#f2c230'; gg.beginPath(); gg.arc(90, 25, 14, 0, 7); gg.fill();
        gg.strokeStyle = '#bbb'; for (let i = 0; i < 6; i++) { gg.beginPath(); gg.moveTo(4, 70 + i * 18); gg.lineTo(124, 70 + i * 18); gg.stroke(); } for (let i = 0; i < 7; i++) { gg.beginPath(); gg.moveTo(4 + i * 20, 70); gg.lineTo(4 + i * 20, 160); gg.stroke(); } gg.strokeStyle = '#e0453a'; gg.lineWidth = 2; gg.beginPath(); gg.arc(54, 115, 8, 0, 7); gg.stroke();
        flat(add(new THREE.PlaneGeometry(0.3, 0.42), std({map: tx(c), roughness: 0.9}), -1.9 + 0.006, 1.6, -2.6, 0, Math.PI / 2, 0)); } }

    // =================================================================== DINING (table, 4 chairs, pendant, fruit bowl, flowers)
    { const TB = HOUSE.table; flat(add(new THREE.PlaneGeometry(2.7, 2.0), std({map: rugRectTex(['#ece2cf', '#b5543c', '#5d7690', '#d8b25a'], 'kilim', 45), roughness: 1}), TB.x, 0.014, TB.z + 0.05, -Math.PI / 2));
      add(rb(TB.w, 0.05, TB.d, 0.015), walnut, TB.x, TB.top - 0.025, TB.z); add(box(TB.w - 0.16, 0.08, TB.d - 0.16), walnut, TB.x, TB.top - 0.09, TB.z);
      const legG = lathe([[0.022, 0], [0.026, 0.05], [0.03, 0.3], [0.036, 0.55], [0.04, 0.6], [0.04, TB.top - 0.13], [0.045, TB.top - 0.12], [0.045, TB.top - 0.05]], 14);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(legG, walnut, TB.x + sx * (TB.w / 2 - 0.09), 0, TB.z + sz * (TB.d / 2 - 0.09));
      flat(add(new THREE.PlaneGeometry(TB.w * 0.3, TB.d * 1.0), std({map: fabricTex('#efe6d2', 'linen', 25), roughness: 1}), TB.x, TB.top + 0.002, TB.z, -Math.PI / 2));   // runner
      const pads = [fabricTex('#c9583c', 'linen', 21), fabricTex('#e3c76a', 'linen', 22), fabricTex('#d9d2c3', 'boucle', 23), fabricTex('#7c8f6a', 'linen', 24)];
      Object.entries(HOUSE.seats).forEach(([nm, [sx, sz, sry]], ci) => { const ch = grp(sx, 0, sz, sry);
        const fr = nm === 'north' || nm === 'south' ? oak : pm('#8fa58c', 0.5, 110), sy = HOUSE.seat;
        add(rb(0.44, 0.035, 0.42, 0.012), fr, 0, sy - 0.02, 0, 0, 0, 0, ch); add(pillow(0.4, 0.05, 0.38, 0.25, 0.5, 18), T(pads[ci], {}, 0.4), 0, sy + 0.022, 0.01, 0, 0, 0, ch);
        for (const a of [-1, 1]) for (const b of [-1, 1]) add(cyl(0.02, 0.015, sy - 0.035, 10), fr, a * 0.19, (sy - 0.035) / 2, b * 0.18, b < 0 ? -0.05 : 0.05, 0, a * 0.04, ch);
        for (const a of [-1, 1]) add(cyl(0.017, 0.02, 0.5, 10), fr, a * 0.19, sy + 0.24, -0.2, -0.08, 0, 0, ch);
        add(rb(0.42, 0.09, 0.03, 0.012), fr, 0, sy + 0.45, -0.237, -0.08, 0, 0, ch); add(box(0.36, 0.02, 0.02), fr, 0, 0.18, 0.18, 0, 0, 0, ch); add(box(0.36, 0.02, 0.02), fr, 0, 0.18, -0.18, 0, 0, 0, ch);
        if (fr === oak) for (let k = -2; k <= 2; k++) add(cyl(0.008, 0.008, 0.36, 6), fr, k * 0.07, sy + 0.22, -0.21, -0.08, 0, 0, ch); else add(rb(0.38, 0.06, 0.025, 0.01), fr, 0, sy + 0.22, -0.215, -0.08, 0, 0, ch); });
      // fruit bowl + fruit (apples, orange, lemon, bananas)
      { const fb = grp(TB.x - 0.3, TB.top, TB.z, 0); add(lathe([[0, 0], [0.06, 0], [0.065, 0.012], [0.14, 0.05], [0.165, 0.085], [0.158, 0.088], [0.13, 0.055], [0.06, 0.02], [0, 0.02]], 32), col('#e8dcc4', 0.3), 0, 0, 0, 0, 0, 0, fb);
        for (const [a, b, yy, rad, c] of [[-0.05, 0, 0.07, 0.05, '#c8352c'], [0.05, 0.035, 0.07, 0.048, '#f28c28'], [0.01, -0.06, 0.07, 0.046, '#7fb03f'], [0.02, 0.02, 0.13, 0.045, '#c8352c'], [-0.07, 0.06, 0.08, 0.04, '#f2d23a']] as [number, number, number, number, string][]) add(sph(rad, 18), col(c, 0.35), a, yy, b, 0, 0, 0, fb);
        for (let k = 0; k < 3; k++) add(new THREE.TorusGeometry(0.09, 0.018, 8, 16, 1.6), col('#f2d23a', 0.5), 0.0, 0.1 + k * 0.012, 0.04 - k * 0.025, Math.PI / 2 - 0.3, 0.2 + k * 0.15, 1.0, fb); }
      // vase with flowers on stems with leaves
      { const vs = grp(TB.x + 0.35, TB.top, TB.z, 0); add(lathe([[0, 0], [0.05, 0], [0.065, 0.06], [0.06, 0.14], [0.035, 0.2], [0.04, 0.22], [0.034, 0.22], [0.03, 0.2], [0, 0.2]], 28), col('#7fa8c0', 0.12), 0, 0, 0, 0, 0, 0, vs);
        const st: It[] = [], fl: It[] = [], lv: It[] = [], rq = rnd(41); for (let k = 0; k < 7; k++) { const a = k * 0.9, tilt = 0.15 + rq() * 0.3, len = 0.22 + rq() * 0.12, tip: V3 = [Math.cos(a) * Math.sin(tilt) * len, 0.19 + Math.cos(tilt) * len, Math.sin(a) * Math.sin(tilt) * len];
          st.push(seg([0, 0.15, 0], tip, 0.003, '#4f7a3a')); fl.push({p: tip, s: [0.035, 0.025, 0.035], c: ['#f28aa0', '#ffffff', '#f2c230', '#e05a6a', '#f6d0e0', '#ffffff', '#f28c28'][k]}); lv.push(leafIt(tip[0] * 0.5, 0.25 + rq() * 0.06, tip[2] * 0.5, a + 0.6, 1.0, 0.07, GREENS[k % 6])); }
        inst(unitCyl, col('#ffffff', 0.7), st, vs); inst(sph(1, 12), col('#ffffff', 0.7), fl, vs); leaves(LEAF, lv, vs); for (const it of fl) add(sph(0.012, 8), col('#f2c230', 0.6), it.p[0], it.p[1] + 0.022, it.p[2], 0, 0, 0, vs); }
      // place settings: placemats + plates + cups (north / south)
      for (const [sx, sz] of [[TB.x, TB.z - 0.3], [TB.x, TB.z + 0.3]]) { flat(add(rb(0.38, 0.004, 0.28, 0.002), T(knitTex('#d9c7a4', 'knit', '#fff', 111), {}, 0.25), sx, TB.top + 0.003, sz));
        add(lathe([[0, 0], [0.07, 0], [0.11, 0.012], [0.125, 0.02], [0.118, 0.022], [0.1, 0.014], [0, 0.008]], 32), ceramic, sx, TB.top + 0.005, sz); mug(sx + 0.17, TB.top + 0.005, sz, '#7fb3a8', 0.4); }
      // pendant: green enamel dome on a cord, brass inside, warm bulb
      add(cyl(0.05, 0.05, 0.03, 20), brass, TB.x, H - 0.015, TB.z); add(cyl(0.004, 0.004, 0.6, 6), black, TB.x, H - 0.33, TB.z);
      const dome = lathe([[0.02, 0.24], [0.06, 0.235], [0.14, 0.2], [0.2, 0.12], [0.23, 0.03], [0.24, 0], [0.235, 0], [0.225, 0.03], [0.195, 0.115], [0.135, 0.19], [0.055, 0.225], [0.02, 0.23]], 40);
      add(dome, std({color: '#38584a', roughness: 0.35, side: THREE.DoubleSide}), TB.x, H - 0.87, TB.z); add(cyl(0.03, 0.03, 0.04, 16), brass, TB.x, H - 0.63, TB.z);
      add(sph(0.05, 14), std({color: '#fff6e0', emissive: '#ffe0a0', emissiveIntensity: night ? 2.5 : 0.6}), TB.x, H - 0.8, TB.z); }

    // =================================================================== LIVING (front-right corner)
    { const S = HOUSE.sofa, sofaM = fab('#6f8f86', 'velvet', 31, 0.45), sofaD = fab('#688a80', 'velvet', 32, 0.45), sofa = grp(S.x, 0, S.z, S.ry);
      flat(add(new THREE.PlaneGeometry(3.0, 2.1), std({map: rugRectTex(['#efe5d2', '#c0673f', '#8d9d86', '#2f4e6e'], 'geo', 47), roughness: 1}), 4.3, 0.014, 2.6, -Math.PI / 2));
      { const fr: It[] = []; for (const zz of [1.55, 3.65]) for (let k = 0; k < 60; k++) fr.push({p: [2.82 + k * 0.025, 0.006, zz + (zz > 3 ? 0.04 : -0.04)], s: [0.008, 0.004, 0.08], c: '#f2ead8'}); inst(unitBox, col('#ffffff', 1), fr, g, false); }   // rug fringe
      add(rb(2.1, 0.22, 0.88, 0.05), sofaM, 0, 0.2, 0, 0, 0, 0, sofa); add(rb(2.1, 0.44, 0.2, 0.07), sofaM, 0, 0.52, -0.34, 0, 0, 0, sofa);
      for (const s2 of [-1, 1]) { add(pillow(0.98, 0.17, 0.72, 0.18, 0.38, 26, 0.12), sofaD, s2 * 0.5, 0.39, 0.06, 0, 0, 0, sofa); add(pillow(0.98, 0.52, 0.22, 0.2, 0.42, 26), sofaD, s2 * 0.5, 0.73, -0.2, -0.16, 0, 0, sofa);
        add(pillow(0.2, 0.42, 0.9, 0.3, 0.35, 22), sofaM, s2 * 1.05, 0.42, 0, 0, 0, 0, sofa); add(pillow(0.24, 0.12, 0.92, 0.3, 0.6, 22), sofaM, s2 * 1.05, 0.64, 0, 0, 0, 0, sofa); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) add(lathe([[0.012, 0], [0.022, 0.1], [0.026, 0.1], [0, 0.1]], 12), walnut, a * 0.98, 0, b * 0.36, 0, 0, 0, sofa);
      for (const [s2, t2, kind, rz] of [[-0.72, '#d9a441', 'linen', 0.2], [0.72, '#efe8da', 'boucle', -0.25], [0.38, '#b85c3c', 'velvet', -0.1]] as [number, string, 'linen' | 'velvet' | 'boucle', number][]) add(pillow(0.42, 0.42, 0.14, 0.3, 0.85, 22), fab(t2, kind, 33 + s2 * 10), s2, 0.7, -0.08, -0.25, 0, rz, sofa);
      add(duvet(0.6, 0.24, 0.32, 9), T(knitTex('#e9e1cf', 'knit', '#fff', 36), {side: THREE.DoubleSide}, 0.3), 1.05, 0.71, 0.1, 0, Math.PI / 2, 0, sofa);   // knit throw over the arm
      // coffee table: marble top on a teak frame, tray, candle, books, plant, mug, remote
      const ctp = [4.4, 2.6]; add(rb(1.1, 0.04, 0.6, 0.015), T(marbleTex('#2f3134', '#8a8a86', 12), {}, 1.0), ctp[0], 0.43, ctp[1]); add(rb(1.04, 0.06, 0.54, 0.01), teak, ctp[0], 0.38, ctp[1]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) add(cyl(0.025, 0.018, 0.36, 10), teak, ctp[0] + a * 0.46, 0.18, ctp[1] + b * 0.21, 0, 0, a * 0.06); add(rb(0.98, 0.02, 0.46, 0.006), teak, ctp[0], 0.12, ctp[1]);
      books(ctp[0], 0.13, ctp[1], 0.6, Math.PI / 2 + 0.1, 51, 0.05, 0.2);
      { const tr = grp(ctp[0] + 0.22, 0.45, ctp[1] - 0.02, 0.2); add(rb(0.36, 0.025, 0.24, 0.01), brass, 0, 0.012, 0, 0, 0, 0, tr); add(lathe([[0, 0], [0.04, 0], [0.04, 0.09], [0, 0.09]], 20), col('#efe6d6', 0.6), -0.08, 0.025, 0, 0, 0, 0, tr); add(cyl(0.002, 0.002, 0.015, 4), black, -0.08, 0.122, 0, 0, 0, 0, tr);
        add(lathe([[0, 0], [0.035, 0], [0.04, 0.06], [0.02, 0.1], [0.022, 0.12], [0, 0.12]], 20), col('#c0673f', 0.3), 0.08, 0.025, 0.03, 0, 0, 0, tr); }
      books(ctp[0] - 0.25, 0.45, ctp[1] - 0.08, 0.28, 0.15, 53, 0.04, 0.24); mug(ctp[0] - 0.35, 0.45, ctp[1] + 0.16, '#e0453a', 0.6); add(rb(0.05, 0.02, 0.17, 0.01), black, ctp[0] - 0.05, 0.46, ctp[1] + 0.17, 0, 0.3, 0);
      // media unit: walnut credenza with slatted doors on legs; TV with thin bezel; decor
      { const mu = grp(O.x1 - 0.24, 0, 2.6, -Math.PI / 2); add(rb(1.8, 0.46, 0.42, 0.012), walnut, 0, 0.36, 0, 0, 0, 0, mu);
        const sl: It[] = []; for (let k = 0; k < 58; k++) sl.push({p: [-0.86 + k * 0.03, 0.36, 0.214], s: [0.018, 0.4, 0.012]}); inst(unitBox, walnut, sl, mu); for (const xx of [-0.45, 0.45]) flat(add(box(0.004, 0.42, 0.02), col('#2a1a10', 0.8), xx, 0.36, 0.22, 0, 0, 0, mu));
        for (const a of [-1, 1]) for (const b of [-1, 1]) add(cyl(0.02, 0.014, 0.13, 10), walnut, a * 0.82, 0.065, b * 0.16, 0, 0, 0, mu);
        add(rb(1.32, 0.76, 0.04, 0.012), col('#16171b', 0.3, 0.3), 0, 1.38, -0.17, 0, 0, 0, mu); flat(add(new THREE.PlaneGeometry(1.26, 0.7), std({map: tvTex(!!h.tv), roughness: 0.08, envMap: envTex(night), envMapIntensity: 0.5}), 0, 1.38, -0.149, 0, 0, 0, mu));
        books(-0.55, 0.59, 0, 0.3, 0, 55, 0.2, 0.17, mu); add(lathe([[0, 0], [0.05, 0], [0.09, 0.08], [0.07, 0.2], [0.03, 0.26], [0.035, 0.3], [0, 0.3]], 28), col('#d9cbb2', 0.5), 0.5, 0.59, 0, 0, 0, 0, mu);
        add(sph(0.09, 20), col('#c9a24e', 0.3, 0.7), -0.25, 0.68, 0.02, 0, 0, 0, mu); add(cyl(0.035, 0.04, 0.03, 16), walnut, -0.25, 0.605, 0.02, 0, 0, 0, mu);
        plant('snake', 0.75, 0.59, 0.02, 1.0, terracotta, 11, mu); }
      // armchair: cognac leather club chair, puffy seat, mustard cushion
      { const a = grp(4.4, 0, 3.55, Math.PI), lm = T(leatherTex('#9a5a32'), {}, 0.5), ld = T(leatherTex('#8a4e2a'), {}, 0.5);
        add(pillow(0.82, 0.3, 0.78, 0.25, 0.35, 22), lm, 0, 0.26, 0, 0, 0, 0, a); add(pillow(0.82, 0.62, 0.22, 0.25, 0.4, 22), lm, 0, 0.66, -0.31, -0.1, 0, 0, a);
        for (const s2 of [-1, 1]) add(pillow(0.18, 0.5, 0.8, 0.3, 0.4, 20), ld, s2 * 0.41, 0.4, 0.0, 0, 0, 0, a); add(pillow(0.62, 0.15, 0.62, 0.22, 0.45, 22, 0.15), ld, 0, 0.47, 0.06, 0, 0, 0, a);
        for (const b of [-1, 1]) for (const c2 of [-1, 1]) add(cyl(0.02, 0.014, 0.12, 10), walnut, b * 0.36, 0.06, c2 * 0.33, 0, 0, 0, a);
        add(pillow(0.38, 0.38, 0.13, 0.3, 0.85, 20), fab('#d9a441', 'velvet', 113), 0.0, 0.72, -0.12, -0.3, 0, 0.1, a); }
      // side table + lamp between sofa and armchair, tripod floor lamp behind the sofa
      { const st2 = grp(3.75, 0, 3.72, 0); add(cyl(0.18, 0.18, 0.025, 28), walnut, 0, 0.55, 0, 0, 0, 0, st2); for (let k = 0; k < 3; k++) { const an = k * 2.094; add(cyl(0.014, 0.01, 0.55, 8), walnut, Math.cos(an) * 0.11, 0.27, Math.sin(an) * 0.11, Math.sin(an) * 0.12, 0, -Math.cos(an) * 0.12, st2); }
        lamp(3.75, 0.565, 3.72, '#5d7690', '#f4ead8', 0.75); }
      { const fl3 = grp(2.35, 0, 3.7, 0); for (let k = 0; k < 3; k++) { const an = k * 2.094 + 0.4; add(cyl(0.012, 0.012, 1.3, 8), walnut, Math.cos(an) * 0.12, 0.64, Math.sin(an) * 0.12, Math.sin(an) * 0.1, 0, -Math.cos(an) * 0.1, fl3); }
        add(cyl(0.18, 0.24, 0.3, 32, ), std({map: fabricTex('#f2ead8', 'linen', 114), roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffd890', emissiveIntensity: night ? 1.2 : 0}), 0, 1.42, 0, 0, 0, 0, fl3); }
      // plants
      plant('tree', O.x1 - 0.38, 0, 3.6, 1.15, terracotta, 13); plant('bush', -1.55, 0, 3.55, 1.25, ceramic, 15); plant('tree', O.x1 - 0.4, 0, -2.5, 1.0, ceramic, 17);
      // sideboard on the right wall (seen behind the east seat) + art + lamp + bowl
      { const sb = grp(O.x1 - 0.23, 0, -0.95, -Math.PI / 2), sm3 = pm('#3f5871', 0.6, 115); add(rb(1.5, 0.62, 0.44, 0.012), sm3, 0, 0.47, 0, 0, 0, 0, sb); add(rb(1.54, 0.035, 0.47, 0.008), oak, 0, 0.795, 0.0, 0, 0, 0, sb);
        for (let k = 0; k < 3; k++) shaker(0.49, 0.58, -0.5 + k * 0.5, 0.47, 0.222, sm3, 1, 'knob', k === 1 ? 0 : (k === 0 ? 0.18 : -0.18), sb);
        for (const a of [-1, 1]) for (const b of [-1, 1]) add(cyl(0.02, 0.014, 0.16, 10), oak, a * 0.68, 0.08, b * 0.17, 0, 0, 0, sb);
        lamp(0, 0, 0, '#d9cbb2', '#f4ead8', 0.9).position.set(O.x1 - 0.23, 0.81, -1.5);
        add(lathe([[0, 0], [0.05, 0], [0.16, 0.05], [0.18, 0.07], [0.17, 0.07], [0.05, 0.015], [0, 0.015]], 32), col('#c0673f', 0.3), 0.15, 0.815, 0.02, 0, 0, 0, sb);
        books(-0.5, 0.815, 0.0, 0.26, 0.0, 57, 0.05, 0.22, sb); add(lathe([[0, 0], [0.04, 0], [0.055, 0.12], [0.03, 0.22], [0.035, 0.26], [0, 0.26]], 24), col('#f2efe6', 0.2), -0.5, 0.885, 0, 0, 0, 0, sb);
        picture(O.x1 - 0.012, 1.62, -0.95, -Math.PI / 2, 0.95, 0.68, frameArt(1), oak, 0.07); }
      // bookcase on the shared wall: walnut, books, baskets, vase, small frame, trailing plant
      { const bc = grp(-1.72, 0, 0.6, Math.PI / 2); for (const y of [0.05, 0.5, 0.95, 1.4, 1.85]) add(rb(1.2, 0.03, 0.32, 0.006), walnut, 0, y, 0, 0, 0, 0, bc); for (const x of [-0.6, 0.6]) add(rb(0.035, 1.88, 0.32, 0.006), walnut, x, 0.95, 0, 0, 0, 0, bc);
        flat(add(box(1.18, 1.84, 0.01), pm('#d9cbb2', 0.6, 116), 0, 0.95, -0.155, 0, 0, 0, bc));
        for (const s2 of [-1, 1]) add(pillow(0.52, 0.36, 0.28, 0.12, 0.35, 16), T(knitTex('#c9b48c', 'knit', '#fff', 117), {}, 0.25), s2 * 0.28, 0.245, 0.0, 0, 0, 0, bc);
        books(-0.12, 0.515, 0, 0.92, 0, 61, 0.3, 0.22, bc); books(0.2, 0.965, 0, 0.7, 0, 63, 0.28, 0.22, bc); books(-0.2, 1.415, 0, 0.6, 0, 67, 0.26, 0.22, bc);
        add(lathe([[0, 0], [0.04, 0], [0.07, 0.08], [0.05, 0.18], [0.025, 0.2], [0, 0.2]], 24), col('#7fa8c0', 0.15), -0.4, 0.965, 0, 0, 0, 0, bc); picture(-1.74, 1.555, 0.9, Math.PI / 2 - 0.2, 0.2, 0.25, frameArt(2), brass, 0.02);
        plant('trail', 0.35, 1.865, 0, 1.1, terracotta, 19, bc); }
      // gallery wall on the shared wall above the dining table side + art on the front wall
      picture(-1.9 + 0.012, 1.75, -1.25, Math.PI / 2, 0.55, 0.7, frameArt(0), oak, 0.06); picture(-1.9 + 0.012, 1.95, -0.6, Math.PI / 2, 0.35, 0.45, frameArt(3), black, 0.04); picture(-1.9 + 0.012, 1.4, -0.6, Math.PI / 2, 0.35, 0.28, frameArt(7), black, 0.03);
      picture(5.0, 1.75, O.z1 - 0.012, Math.PI, 0.5, 0.62, frameArt(8), walnut, 0.05);
      // ceiling light (living)
      add(lathe([[0, 0], [0.3, 0], [0.3, -0.02], [0.26, -0.08], [0.15, -0.13], [0, -0.14]], 32), std({color: '#fffaf0', emissive: '#fff1d0', emissiveIntensity: night ? 1.2 : 0.15, roughness: 0.4}), 4.2, H - 0.005, 2.2);
      add(new THREE.TorusGeometry(0.3, 0.012, 8, 40), brass, 4.2, H - 0.02, 2.2, Math.PI / 2, 0, 0); }

    // =================================================================== LIGHTS
    const day: THREE.Light[] = [], nite: THREE.Light[] = [];
    const sun = (x: number, y: number, z: number, tx2: number, tz2: number, i: number, shadow: boolean) => { const s = new THREE.SpotLight('#fff1dc', i, 14, 0.75, 0.8, 1.0); s.position.set(x, y, z); s.target.position.set(tx2, 0, tz2); g.add(s); g.add(s.target);
      if (shadow) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0004; s.shadow.radius = 6; } day.push(s); };
    sun(kw.x - 0.6, 3.4, K.z0 - 2.2, kw.x + 0.6, -0.8, 140, true); sun(K.x0 - 2.0, 3.0, 2.2, -4.5, 2.0, 60, false);   // kids: back window (shadows) + side window
    sun(1.1, 3.4, O.z0 - 2.2, 1.3, -0.6, 150, true); sun(3.5, 3.2, O.z1 + 2.2, 3.8, 2.0, 120, false); sun(O.x1 + 2.2, 3.0, 0.9, 3.5, 0.9, 50, false);   // open plan
    for (const [x, z, i] of [[-4.5, 0.5, 4.5], [2.0, 0.0, 5.5], [4.0, 2.6, 4.5]] as [number, number, number][]) { const f = new THREE.PointLight('#fff1e2', i, 7, 1.6); f.position.set(x, 1.1, z);   /* 2026-11-30 light fix: was 9/12/8 just under the ceiling -> blown white ceilings, flat rooms; now weak warm floor-height bounce */ g.add(f); day.push(f); }   // sky bounce fill
    for (const [x, z, i] of [[-4.5, 0, 9], [1.0, -0.4, 10], [4.2, 2.2, 7]] as [number, number, number][]) { const l = new THREE.PointLight('#ffcf90', i, 7, 1.4); l.position.set(x, H - 0.5, z); g.add(l); nite.push(l); }   // ceiling lamps
    { const m = new THREE.SpotLight('#8fa8ff', 40, 12, 0.7, 0.8, 1.2); m.position.set(kw.x - 0.3, 3.0, K.z0 - 1.6); m.target.position.set(kw.x + 0.3, 0.4, -1.5); g.add(m); g.add(m.target); nite.push(m); }   // moonlight
    // ---- perf: bake every static (non-instanced) mesh into one geometry per material + shadow flag (≈1300 draw calls -> ≈200)
    { g.updateMatrixWorld(true); const buckets = new Map<string, {m: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[]}>(), kill: THREE.Mesh[] = [];
      g.traverse((o: any) => { if (!o.isMesh || o.isInstancedMesh) return; const ge = (o.geometry as THREE.BufferGeometry), k = o.material.uuid + (o.castShadow ? 'c' : 'n');
        const c = (ge.index ? ge.toNonIndexed() : ge.clone()); for (const a of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(a)) c.deleteAttribute(a);
        if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2)); if (!c.attributes.normal) c.computeVertexNormals();
        c.applyMatrix4(o.matrixWorld); c.clearGroups(); if (!buckets.has(k)) buckets.set(k, {m: o.material, cast: o.castShadow, geos: []}); buckets.get(k)!.geos.push(c); kill.push(o); });
      for (const o of kill) o.parent!.remove(o);
      for (const {m, cast, geos} of buckets.values()) { const mg = mergeBufferGeometries(geos, false); if (!mg) continue; const o = new THREE.Mesh(mg, m); o.castShadow = cast; o.receiveShadow = true; g.add(o); } }
    return {g, day, nite, base: day.map((l) => l.intensity), nbase: nite.map((l) => l.intensity)};
  }, [night, !!h.noLeoQuilt]);
  const lamps = h.lamps ?? (night ? 1 : 0);
  rig.day.forEach((l, i) => { l.intensity = night ? 0 : rig.base[i]; l.visible = !night; });
  rig.nite.forEach((l, i) => { l.intensity = (i < 3 ? lamps : (night ? 1 : 0)) * rig.nbase[i]; l.visible = l.intensity > 0; });
  return <primitive object={rig.g} position={h.p} rotation={[0, h.ry ?? 0, 0]} />;
};
