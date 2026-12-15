// ENGINE kit suburb / ROOM PROPS (spaces agent, 2026-11-29): set dressing for the Bedroom kit. Called from bedroom.tsx (one line per room kind).
// Local room coordinates: x -2.6..2.6, z -2.2 (back wall, window) .. 3.8 (front wall), h 2.9. Keeps the existing furniture/colours untouched.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three-stdlib';

export type RoomCtx = {add: (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number, par?: THREE.Object3D) => THREE.Mesh;
  std: (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial; g: THREE.Group; W: number; D: number; H: number;
  win: {x: number; y0: number; y1: number; w: number}; seats: Record<string, [number, number, number]>; seat: number; table: {x: number; z: number; top: number}};

const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tx = (c: HTMLCanvasElement, rx = 1, ry = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const rbox = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, r);
const cyl = (rt: number, rb: number, h: number, s = 14) => new THREE.CylinderGeometry(rt, rb, h, s);
const sph = (r: number) => new THREE.SphereGeometry(r, 14, 10);

function tileTex() {   // white subway tiles with a teal accent row
  const [c, g] = cv(256, 256); g.fillStyle = '#e9ece6'; g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) for (let k = -1; k < 3; k++) { const x = k * 128 + (row % 2) * 64, y = row * 32; g.fillStyle = row === 7 ? '#8cc7bb' : '#f7f8f4'; g.fillRect(x + 3, y + 3, 122, 26); g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x + 3, y + 25, 122, 4); }
  return tx(c, 2.7 * 1.2, 0.74 * 1.2 * 1);
}
function checkerTex() { const [c, g] = cv(256, 256); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#e9dfc6' : '#6aa095'; g.fillRect(x * 64, y * 64, 64, 64); } return tx(c, 5.2 / 0.5 / 2, 6.0 / 0.5 / 2); }
function drawing(seed: number) {   // a kid's crayon drawing
  const [c, g] = cv(128, 160), r = rnd(seed); g.fillStyle = '#fbf6e6'; g.fillRect(0, 0, 128, 160);
  g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(24 + r() * 20, 30, 14, 0, 7); g.fill(); g.fillStyle = '#7fb069'; g.fillRect(0, 118, 128, 42);
  g.fillStyle = ['#e0453a', '#3a7bd5', '#c86ad8'][seed % 3]; g.fillRect(40, 72, 48, 46); g.fillStyle = '#7a3b2e'; g.beginPath(); g.moveTo(34, 72); g.lineTo(64, 44); g.lineTo(94, 72); g.fill();
  g.strokeStyle = '#2a2a2a'; g.lineWidth = 3; g.beginPath(); g.arc(104, 100, 8, 0, 7); g.moveTo(104, 108); g.lineTo(104, 130); g.moveTo(94, 116); g.lineTo(114, 116); g.stroke();
  return tx(c);
}
function planetPoster() {
  const [c, g] = cv(256, 384), r = rnd(4); g.fillStyle = '#26124d'; g.fillRect(0, 0, 256, 384); g.fillStyle = '#fff'; for (let k = 0; k < 50; k++) g.fillRect(r() * 256, r() * 384, 2, 2);
  const pl: [number, number, number, string][] = [[80, 90, 40, '#e8872a'], [176, 170, 28, '#5ab4e8'], [90, 260, 50, '#d86ab8'], [190, 320, 20, '#7bd36a']];
  for (const [x, y, rr, col] of pl) { g.fillStyle = col; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(x - rr * 0.3, y - rr * 0.3, rr * 0.35, 0, 7); g.fill(); }
  g.strokeStyle = '#f4e4c1'; g.lineWidth = 5; g.beginPath(); g.ellipse(90, 260, 74, 14, -0.3, 0, 7); g.stroke();
  return tx(c);
}

/** a door in the left wall (hinge side towards +z) */
function doorLeft(X: RoomCtx, z: number, col: string) {
  const {add, std} = X, wh = std({color: '#f4f1ea', roughness: 0.5}), slab = std({color: col, roughness: 0.55});
  add(box(0.07, 2.14, 0.08), wh, -X.W / 2 + 0.035, 1.07, z - 0.5); add(box(0.07, 2.14, 0.08), wh, -X.W / 2 + 0.035, 1.07, z + 0.5); add(box(0.07, 0.08, 1.08), wh, -X.W / 2 + 0.035, 2.14, z);
  add(box(0.04, 2.06, 0.92), slab, -X.W / 2 + 0.02, 1.03, z);
  for (const yy of [0.6, 1.5]) add(rbox(0.05, 0.62, 0.34, 0.01), std({color: col, roughness: 0.4}), -X.W / 2 + 0.05, yy, z);
  add(sph(0.04), std({color: '#d9b04a', metalness: 0.7, roughness: 0.3}), -X.W / 2 + 0.07, 1.0, z - 0.38);
}

export function kidsRoomProps(X: RoomCtx) {
  const {add, std, W, D, H} = X, bz = -D / 2, shelfW = std({color: '#c99a5e', roughness: 0.55}), r = rnd(77);
  const cols = ['#e0453a', '#f2c230', '#3a5fe0', '#3aa592', '#c86ad8', '#f2f2ee', '#e8872a'];
  // --- bookshelf on the right wall, back corner
  { const x = W / 2 - 0.18, z = -1.2, sh = 1.8; add(box(0.03, sh, 0.92), shelfW, W / 2 - 0.015, sh / 2, z); for (const sz of [-0.45, 0.45]) add(box(0.36, sh, 0.04), shelfW, x, sh / 2, z + sz);
    for (let k = 0; k <= 4; k++) { const y = 0.02 + k * 0.44; add(box(0.35, 0.04, 0.88), shelfW, x, y, z);
      if (k === 4) { add(sph(0.1), std({color: '#a9c8f5'}), x, y + 0.14, z - 0.2); add(rbox(0.12, 0.16, 0.12, 0.03), std({color: '#f2c230'}), x, y + 0.1, z + 0.2); continue; }
      let zz = z - 0.4; while (zz < z + 0.3) { const bw = 0.04 + r() * 0.035, bh = 0.2 + r() * 0.15; if (r() < 0.12) { zz += 0.12; continue; }
        add(box(0.22, bh, bw), std({color: cols[Math.floor(r() * cols.length)], roughness: 0.7}), x, y + 0.02 + bh / 2, zz + bw / 2, 0, 0, 0); zz += bw + 0.004; }
      if (k === 1) add(rbox(0.2, 0.18, 0.2, 0.04), std({color: '#e0453a'}), x, y + 0.13, z + 0.32); } }
  // --- desk, chair, lamp on the left wall
  { const x = -W / 2 + 0.32, z = 0.75, wood = std({color: '#d8a46a', roughness: 0.5});
    add(rbox(0.62, 0.05, 1.25, 0.015), wood, x, 0.75, z); for (const sz of [-0.58, 0.58]) add(box(0.05, 0.74, 0.05), wood, x - 0.25, 0.37, z + sz), add(box(0.05, 0.74, 0.05), wood, x + 0.25, 0.37, z + sz);
    add(rbox(0.5, 0.5, 0.4, 0.02), wood, x, 0.5, z + 0.38); for (const yy of [0.62, 0.4]) add(box(0.02, 0.2, 0.36), std({color: '#b98a55'}), x + 0.26, yy, z + 0.38); add(sph(0.025), std({color: '#d9b04a', metalness: 0.7}), x + 0.28, 0.62, z + 0.38);
    add(cyl(0.07, 0.08, 0.03, 16), std({color: '#2f63a8'}), x - 0.1, 0.795, z - 0.4); add(cyl(0.012, 0.012, 0.32, 6), std({color: '#2f63a8'}), x - 0.1, 0.95, z - 0.4); add(cyl(0.04, 0.12, 0.14, 16), std({color: '#fff1d0', emissive: '#ffcf80', emissiveIntensity: 0.15}), x - 0.1, 1.12, z - 0.4);
    for (let k = 0; k < 4; k++) add(box(0.22 - k * 0.012, 0.035, 0.3), std({color: cols[k], roughness: 0.7}), x + 0.1, 0.795 + k * 0.035, z + 0.05, 0, (k - 1.5) * 0.18, 0);
    add(cyl(0.04, 0.035, 0.09, 10), std({color: '#3aa592'}), x + 0.15, 0.82, z - 0.3); for (let k = 0; k < 3; k++) add(cyl(0.006, 0.006, 0.12, 4), std({color: cols[k]}), x + 0.14 + k * 0.015, 0.92, z - 0.3, 0.1 * k - 0.1, 0, 0.1 * k - 0.1);
    add(rbox(0.28, 0.36, 0.02, 0.01), std({color: '#2a2c33'}), x + 0.12, 0.98, z - 0.05, 0, 0.0, -0.1);   // a closed laptop standing as a frame
    // chair, pushed half under the desk
    const cx = x + 0.7, cz = z + 0.1, ch = std({color: '#3a7bd5', roughness: 0.6});
    add(rbox(0.44, 0.06, 0.44, 0.02), ch, cx, 0.46, cz); add(rbox(0.05, 0.42, 0.42, 0.02), ch, cx + 0.22, 0.7, cz); for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) add(box(0.04, 0.44, 0.04), std({color: '#3b4048', metalness: 0.4}), cx + lx, 0.22, cz + lz);
    add(rbox(0.07, 0.5, 0.4, 0.03), std({color: '#f2c230', roughness: 0.9}), cx + 0.2, 0.86, cz, 0, 0, 0.18);   // hoodie over the back
    add(rbox(0.06, 0.36, 0.14, 0.03), std({color: '#f2c230', roughness: 0.9}), cx + 0.12, 0.62, cz + 0.28, 0.15, 0, 0);   // sleeve hanging
    add(rbox(0.3, 0.42, 0.2, 0.06), std({color: '#d0342c', roughness: 0.7}), x + 0.55, 0.22, z + 0.95, 0, 0.5, 0); add(rbox(0.22, 0.2, 0.08, 0.03), std({color: '#f2c230'}), x + 0.6, 0.16, z + 1.05, 0, 0.5, 0);   // backpack
    add(rbox(0.16, 0.06, 0.07, 0.03), std({color: '#8a5fa8', roughness: 0.95}), x + 1.5, 0.04, z - 1.35, 0, 0.3, 0); add(rbox(0.16, 0.06, 0.07, 0.03), std({color: '#8a5fa8', roughness: 0.95}), x + 1.45, 0.04, z - 1.2, 0, 0.1, 0);   // slippers
  }
  // --- a second poster, pictures, wall shelf over the little bed, pennants, string lights
  { const p = add(new THREE.PlaneGeometry(0.55, 0.82), std({map: planetPoster(), roughness: 0.7}), -W / 2 + 0.005, 1.65, 1.55, 0, Math.PI / 2, 0); p.castShadow = false; }
  for (const [px, py, s] of [[-2.28, 1.62, 1], [-2.12, 1.28, 0.8]] as [number, number, number][]) { add(box(0.3 * s + 0.04, 0.38 * s + 0.04, 0.03), std({color: '#f4f1ea', roughness: 0.5}), px, py, bz + 0.02);
    const q = add(new THREE.PlaneGeometry(0.3 * s, 0.38 * s), std({map: drawing(Math.floor(px * 7)), roughness: 0.9}), px, py, bz + 0.037); q.castShadow = false; }
  { const x = -W / 2 + 0.14, z = -1.0; add(box(0.26, 0.04, 1.2), shelfW, x, 1.95, z); add(box(0.06, 0.12, 0.04), shelfW, x, 1.88, z - 0.5); add(box(0.06, 0.12, 0.04), shelfW, x, 1.88, z + 0.5);
    for (let k = 0; k < 5; k++) { const bh = 0.2 + r() * 0.08; add(box(0.18, bh, 0.05), std({color: cols[(k + 2) % cols.length], roughness: 0.7}), x, 1.97 + bh / 2, z - 0.45 + k * 0.055, 0, 0, 0); }
    add(cyl(0.06, 0.04, 0.03, 12), std({color: '#d9b04a', metalness: 0.7, roughness: 0.3}), x, 1.99, z + 0.1); add(cyl(0.012, 0.012, 0.14, 6), std({color: '#d9b04a', metalness: 0.7}), x, 2.08, z + 0.1); add(sph(0.06), std({color: '#d9b04a', metalness: 0.7, roughness: 0.3}), x, 2.2, z + 0.1);
    add(cyl(0.05, 0.04, 0.1, 10), std({color: '#c0643a'}), x, 2.02, z + 0.38); add(sph(0.08), std({color: '#4f7f40', roughness: 0.9}), x, 2.14, z + 0.38); }
  { const pen = ['#e0453a', '#f2c230', '#3a7bd5', '#3aa592', '#c86ad8'];   // pennant garland across the back wall (right of the window)
    for (let k = 0; k < 9; k++) { const t = k / 8, x = 0.4 + t * 2.1, y = 2.62 - Math.sin(t * Math.PI) * 0.26; const tri = new THREE.ConeGeometry(0.1, 0.22, 3); const m = add(tri, std({color: pen[k % 5], roughness: 0.9, side: THREE.DoubleSide}), x, y - 0.1, bz + 0.03, 0, 0, Math.PI); m.scale.set(1, 1, 0.15); }
    const bulbM = [std({color: '#fff0c8', emissive: '#ffcf70', emissiveIntensity: 2.2}), std({color: '#ffd0e0', emissive: '#ff8fb8', emissiveIntensity: 2.0}), std({color: '#d0e8ff', emissive: '#8fc8ff', emissiveIntensity: 2.0})];
    for (const [x0, x1, y0] of [[-2.5, -1.75, 2.75], [0.4, 2.55, 2.8]] as number[][]) { const n = Math.round((x1 - x0) / 0.14); for (let k = 0; k <= n; k++) { const t = k / n, y = y0 - Math.sin(t * Math.PI) * 0.1 - 0.02;
      add(sph(0.022), bulbM[k % 3], x0 + t * (x1 - x0), y, bz + 0.03).castShadow = false; if (k < n) add(box(0.14, 0.006, 0.006), std({color: '#2a2c33'}), x0 + (t + 0.5 / n) * (x1 - x0), y + 0.02, bz + 0.03).castShadow = false; } } }
  // --- planet mobile from the ceiling, ceiling light, door, bean bag, toys on the floor, bear, sill plant
  { const mx = 0.95, mz = -1.0, mat = (c: string) => std({color: c, roughness: 0.5}); add(cyl(0.012, 0.012, 0.06, 6), std({color: '#2a2c33'}), mx, H - 0.03, mz); add(cyl(0.004, 0.004, 0.7, 4), std({color: '#2a2c33'}), mx, H - 0.35, mz, 0, 0, Math.PI / 2).scale.set(1, 1, 1);
    for (const [dx, dy, rr, c] of [[-0.3, 0.45, 0.09, '#e8872a'], [0.0, 0.7, 0.13, '#5ab4e8'], [0.32, 0.38, 0.07, '#d86ab8']] as [number, number, number, string][]) { add(cyl(0.003, 0.003, dy - 0.05, 4), std({color: '#cfd2d6'}), mx + dx, H - 0.05 - (dy - 0.05) / 2 + 0.0, mz); add(sph(rr), mat(c), mx + dx, H - dy, mz); }
    add(new THREE.TorusGeometry(0.2, 0.012, 5, 24), mat('#f4e4c1'), mx, H - 0.7, mz, Math.PI / 2 + 0.3, 0, 0); add(cyl(0.2, 0.22, 0.05, 20), std({color: '#f4f1ea', emissive: '#fff4d6', emissiveIntensity: 0.25}), 0, H - 0.03, 0.4); }
  doorLeft(X, 2.85, '#d8a46a');
  { const bb = add(sph(0.5), std({color: '#e0705a', roughness: 0.95}), -1.55, 0.3, 2.2); bb.scale.set(1, 0.62, 1); add(rbox(0.5, 0.18, 0.5, 0.08), std({color: '#e0705a', roughness: 0.95}), -1.55, 0.5, 2.05, 0.3, 0.4, 0); }
  for (let k = 0; k < 4; k++) add(rbox(0.14, 0.14, 0.14, 0.02), std({color: cols[k], roughness: 0.5}), -0.4 + (k % 2) * 0.15 + (k === 3 ? 0.07 : 0), 0.07 + (k > 1 ? 0.14 : 0), 1.45, 0, 0.2 * k, 0);
  { const cx = 0.35, cz = -0.15, c = std({color: '#e0453a', roughness: 0.4}); add(rbox(0.3, 0.09, 0.14, 0.03), c, cx, 0.08, cz, 0, 0.5, 0); add(rbox(0.15, 0.08, 0.12, 0.03), c, cx - 0.02, 0.15, cz, 0, 0.5, 0); for (const [lx, lz] of [[-0.1, -0.07], [0.1, -0.07], [-0.1, 0.07], [0.1, 0.07]]) add(cyl(0.035, 0.035, 0.03, 10), std({color: '#1b1b1e'}), cx + lx * Math.cos(0.5) + lz * Math.sin(0.5), 0.04, cz - lx * Math.sin(0.5) + lz * Math.cos(0.5), Math.PI / 2, 0.5, 0); }
  { const bx = 2.3, by = 0.72, bzz = 0.55, br = std({color: '#a9733f', roughness: 1}); add(sph(0.13), br, bx, by + 0.12, bzz); add(sph(0.09), br, bx, by + 0.31, bzz); for (const s of [-1, 1]) { add(sph(0.035), br, bx, by + 0.38, bzz + s * 0.07); add(sph(0.05), br, bx - 0.05, by + 0.12, bzz + s * 0.13); } add(sph(0.025), std({color: '#2a2a2e'}), bx - 0.07, by + 0.32, bzz); }
  { const w = X.win, px = w.x + 0.5; add(cyl(0.05, 0.04, 0.09, 10), std({color: '#c0643a'}), px, 0.99, bz + 0.15); add(cyl(0.025, 0.03, 0.12, 8), std({color: '#4f7f40', roughness: 0.9}), px, 1.1, bz + 0.15); add(sph(0.025), std({color: '#e0453a'}), px, 1.17, bz + 0.15); }
}

export function kitchenProps(X: RoomCtx) {
  const {add, std, W, D, H, seats, seat} = X, bz = -D / 2, steel = std({color: '#c9ced6', metalness: 0.6, roughness: 0.25}), white = std({color: '#f4f4f2', roughness: 0.3});
  // --- tiled floor + backsplash
  { const fl = add(new THREE.PlaneGeometry(W, 6.0), std({map: checkerTex(), roughness: 0.4}), 0, 0.006, 0.8, -Math.PI / 2, 0, 0); fl.castShadow = false;
    const tm = std({map: tileTex(), roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
    for (const [x0, x1] of [[-W / 2, X.win.x - X.win.w / 2 - 0.2], [X.win.x + X.win.w / 2 + 0.2, W / 2]]) { const q = add(new THREE.PlaneGeometry(x1 - x0, 0.74), tm, (x0 + x1) / 2, 1.28, bz + 0.004); q.castShadow = false; } }
  // --- stove with burners, knobs, oven window, pot; hood
  { const sx = 1.25, sz = bz + 0.34; add(rbox(0.86, 0.92, 0.66, 0.02), white, sx, 0.46, sz); add(box(0.86, 0.03, 0.66), std({color: '#26282d', roughness: 0.25}), sx, 0.935, sz);
    for (const [bx, bzz, rr] of [[-0.2, -0.14, 0.11], [0.2, -0.14, 0.09], [-0.2, 0.14, 0.09], [0.2, 0.14, 0.11]]) { add(cyl(rr, rr, 0.012, 16), std({color: '#4a4d55', roughness: 0.5}), sx + bx, 0.955, sz + bzz); add(cyl(rr * 0.55, rr * 0.55, 0.016, 12), std({color: '#16171b'}), sx + bx, 0.957, sz + bzz); }
    add(box(0.86, 0.16, 0.02), steel, sx, 0.87, sz + 0.33); for (let k = 0; k < 4; k++) add(cyl(0.03, 0.03, 0.04, 10), std({color: '#26282d'}), sx - 0.3 + k * 0.2, 0.87, sz + 0.355, Math.PI / 2, 0, 0);
    add(rbox(0.76, 0.58, 0.03, 0.015), steel, sx, 0.42, sz + 0.335); add(box(0.5, 0.3, 0.02), std({color: '#16171b', roughness: 0.1, metalness: 0.3}), sx, 0.42, sz + 0.355); add(box(0.64, 0.03, 0.05), steel, sx, 0.74, sz + 0.37);
    add(cyl(0.13, 0.12, 0.16, 16), std({color: '#8a8f99', metalness: 0.6, roughness: 0.3}), sx - 0.2, 1.03, sz - 0.14); add(cyl(0.135, 0.135, 0.02, 16), steel, sx - 0.2, 1.12, sz - 0.14); add(sph(0.02), std({color: '#26282d'}), sx - 0.2, 1.15, sz - 0.14);
    add(rbox(0.82, 0.1, 0.5, 0.02), steel, sx, 1.62, bz + 0.3); add(box(0.5, 0.012, 0.25), std({color: '#fff4d6', emissive: '#ffe0a0', emissiveIntensity: 1.2}), sx, 1.565, bz + 0.3); }
  // --- counter: microwave, toaster, jars, herbs, dish rack
  { const cy = 0.91, z = bz + 0.4, ice = std({color: '#d0342c', roughness: 0.35});
    add(rbox(0.5, 0.3, 0.4, 0.03), std({color: '#e8e8e4', roughness: 0.3}), -2.22, cy + 0.15, z); add(box(0.32, 0.2, 0.02), std({color: '#16171b', roughness: 0.15, metalness: 0.2}), -2.28, cy + 0.15, z + 0.205); add(box(0.08, 0.22, 0.02), std({color: '#2a2c33'}), -2.02, cy + 0.15, z + 0.205);
    add(rbox(0.26, 0.17, 0.17, 0.04), ice, -1.86, cy + 0.085, z - 0.05); add(box(0.2, 0.012, 0.03), std({color: '#16171b'}), -1.86, cy + 0.175, z - 0.05); add(box(0.04, 0.03, 0.04), std({color: '#26282d'}), -1.77, cy + 0.12, z + 0.04);
    for (const [x, c, hh] of [[0.1, '#f4f1ea', 0.2], [0.3, '#f2c230', 0.16]] as [number, string, number][]) { add(cyl(0.07, 0.07, hh, 14), std({color: c, roughness: 0.4}), x, cy + hh / 2, bz + 0.28); add(cyl(0.075, 0.075, 0.03, 14), std({color: '#c0643a'}), x, cy + hh + 0.01, bz + 0.28); }
    for (const x of [-1.45, -1.27]) { add(cyl(0.055, 0.04, 0.09, 10), std({color: '#c0643a'}), x, cy + 0.045, bz + 0.22); add(sph(0.06), std({color: x < -1.4 ? '#4f9f40' : '#6fb050', roughness: 0.9}), x, cy + 0.14, bz + 0.22); }
    add(box(0.46, 0.02, 0.32), std({color: '#8a8f99', metalness: 0.5}), -0.18, cy + 0.01, z - 0.05); for (let k = 0; k < 5; k++) add(cyl(0.1, 0.1, 0.012, 14), std({color: k % 2 ? '#f4f4f2' : '#9fc6e6', roughness: 0.3}), -0.34 + k * 0.08, cy + 0.12, z - 0.05, 0, 0, Math.PI / 2);
    add(cyl(0.04, 0.035, 0.08, 10), std({color: '#e0453a'}), -0.02, cy + 0.06, z + 0.06); }
  // --- hanging pans on a rail (left of the window) + clock + fridge drawings
  { const y = 1.5; add(cyl(0.01, 0.01, 0.8, 6), steel, -2.15, y, bz + 0.07, 0, 0, Math.PI / 2); for (const sx of [-2.5, -1.8]) add(box(0.02, 0.02, 0.07), steel, sx, y, bz + 0.035);
    for (const [x, rr, c] of [[-2.4, 0.14, '#2a2c33'], [-2.12, 0.1, '#c0643a'], [-1.9, 0.12, '#8a8f99']] as [number, number, string][]) { add(cyl(0.012, 0.012, 0.06, 5), steel, x, y - 0.03, bz + 0.07); const pan = add(cyl(rr, rr * 0.9, 0.035, 18), std({color: c, metalness: 0.4, roughness: 0.4}), x, y - 0.1 - rr, bz + 0.09, Math.PI / 2, 0, 0); void pan; }
    add(cyl(0.018, 0.012, 0.3, 6), steel, -1.68, y - 0.15, bz + 0.07); add(cyl(0.04, 0.04, 0.03, 10), steel, -1.68, y - 0.32, bz + 0.07, Math.PI / 2, 0, 0); }
  { const cx = 2.15, cyy = 2.55, cz = bz + 0.02; add(cyl(0.21, 0.21, 0.04, 24), std({color: '#d0342c', roughness: 0.4}), cx, cyy, cz + 0.01, Math.PI / 2, 0, 0); add(cyl(0.17, 0.17, 0.045, 24), std({color: '#fbfaf5', roughness: 0.4}), cx, cyy, cz + 0.012, Math.PI / 2, 0, 0);
    add(box(0.014, 0.12, 0.01), std({color: '#16171b'}), cx, cyy + 0.05, cz + 0.04); add(box(0.1, 0.014, 0.01), std({color: '#16171b'}), cx + 0.045, cyy, cz + 0.042); }
  { const fz = bz + 0.42 + 0.36 + 0.007; add(box(0.85, 0.012, 0.012), std({color: '#8a8f99'}), 2.15, 1.45, fz - 0.002);
    for (const [dx, dy, s, w, h] of [[-0.18, 1.7, 0, 0.22, 0.28], [0.06, 1.78, 1, 0.2, 0.26], [0.22, 1.58, 2, 0.18, 0.22], [-0.05, 1.5, 4, 0.16, 0.2]] as number[][]) {
      const q = add(new THREE.PlaneGeometry(w, h), std({map: drawing(s + 3), roughness: 0.9}), 2.15 + dx, dy, fz + 0.001, 0, 0, (s - 1) * 0.05); q.castShadow = false;
      add(cyl(0.018, 0.018, 0.012, 8), std({color: ['#e0453a', '#3a7bd5', '#f2c230', '#3aa592'][s % 4]}), 2.15 + dx, dy + h / 2 - 0.02, fz + 0.01, Math.PI / 2, 0, 0); }
    add(cyl(0.07, 0.065, 0.2, 12), std({color: '#a9c8f5', roughness: 0.2}), 2.3, 2.05, bz + 0.5); for (const [dx, dy, c] of [[-0.03, 0.15, '#e0453a'], [0.03, 0.18, '#f2c230'], [0, 0.21, '#c86ad8']] as [number, number, string][]) { add(cyl(0.004, 0.004, 0.18, 4), std({color: '#4f7f40'}), 2.3 + dx * 0.5, 2.15 + dy * 0.4, bz + 0.5); add(sph(0.04), std({color: c}), 2.3 + dx, 2.05 + dy + 0.1, bz + 0.5); }
    add(rbox(0.3, 0.14, 0.22, 0.03), std({color: '#c0643a', roughness: 0.6}), 1.9, 2.02, bz + 0.5); }
  // --- chair cushions, fruit bowl, hall door, calendar
  for (const [name, [sx, sz]] of Object.entries(seats)) { if (name === 'back') continue; add(rbox(0.4, 0.045, 0.4, 0.02), std({color: '#d94f6a', roughness: 0.9}), sx, seat + 0.01, sz); }
  { const T = X.table; add(cyl(0.15, 0.1, 0.07, 18), std({color: '#d9c7a8', roughness: 0.5}), T.x + 0.05, T.top + 0.035, T.z + 0.38); for (const [dx, dz, c] of [[-0.05, 0, '#e0453a'], [0.06, 0.03, '#f2c230'], [0.0, -0.06, '#7bbf4a']] as [number, number, string][]) add(sph(0.06), std({color: c, roughness: 0.4}), T.x + 0.05 + dx, T.top + 0.1, T.z + 0.38 + dz); }
  doorLeft(X, 2.85, '#f4f1ea');
  { const [c, g] = cv(128, 160); g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, 128, 160); g.fillStyle = '#d0342c'; g.fillRect(0, 0, 128, 34); g.strokeStyle = '#999'; g.lineWidth = 1; for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) g.strokeRect(6 + i * 19, 44 + j * 16, 19, 16);
    g.fillStyle = '#d0342c'; g.beginPath(); g.arc(44, 76, 7, 0, 7); g.fill(); const q = add(new THREE.PlaneGeometry(0.3, 0.38), std({map: tx(c), roughness: 0.9}), -W / 2 + 0.006, 1.55, 1.7, 0, Math.PI / 2, 0); q.castShadow = false; }
}

/** extra things seen through the window (outside group, local to z = -D/2 - 0.2): bushes, a parked car, a mailbox, glowing upstairs windows */
export function outsideProps(X: RoomCtx, out: THREE.Group) {
  const {add, std} = X, r = rnd(19);
  for (let x = -7; x <= 7; x += 1.6 + r()) add(new THREE.IcosahedronGeometry(0.4 + r() * 0.15, 1), std({color: r() > 0.5 ? '#2f5a30' : '#3a6a3a', flatShading: true, roughness: 0.9}), x, -0.25, -3.5, 0, 0, 0, out);
  add(rbox(3.6, 0.75, 1.6, 0.25), std({color: '#2e5f9a', roughness: 0.35, metalness: 0.15}), 3.4, -0.2, -9.6, 0, 0, 0, out); add(rbox(1.9, 0.6, 1.5, 0.2), std({color: '#2a4a70', roughness: 0.3}), 3.2, 0.4, -9.6, 0, 0, 0, out);
  for (const sx of [-1.1, 1.1]) for (const sz of [-0.8, 0.8]) add(cyl(0.36, 0.36, 0.25, 14), std({color: '#1b1b1e'}), 3.4 + sx, -0.25, -9.6 + sz, Math.PI / 2, 0, 0, out);
  add(new THREE.BoxGeometry(0.1, 0.9, 0.1), std({color: '#6b4a32'}), -3.8, 0.0, -4.6, 0, 0, 0, out); add(rbox(0.3, 0.28, 0.5, 0.1), std({color: '#2f5fa8'}), -3.8, 0.55, -4.6, 0, 0, 0, out);
  for (const [hx, w] of [[-6, 7], [3.5, 8], [12, 6]]) for (let k = 0; k < 2; k++) add(new THREE.BoxGeometry(0.9, 0.9, 0.05), std({color: r() > 0.4 ? '#ffcf80' : '#1d2433', emissive: '#ffb050', emissiveIntensity: r() > 0.5 ? 1.2 : 0}), hx - w / 3 + k * w / 2.2, 2.6, -14.97, 0, 0, 0, out);
}
