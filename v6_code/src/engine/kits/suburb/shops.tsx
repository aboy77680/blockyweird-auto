// ENGINE kit suburb/shops (2026-11-30): shop fronts for the suburb street, seen from OUTSIDE only (opt-in: <Suburb shops />).
// Two far-side house lots (SHOP_LOTS in suburb.tsx) become: SUNNY MART (corner grocery) and SWEET BEAN (bakery-café).
// Each: flat-roof brick/stucco box with parapet + cornice, big shop windows with a painted interior behind the glass, glass door
// with OPEN sign, striped awning, lit sign board, paved forecourt; dressing: fruit stand + crates, carts, bench, newspaper box,
// planters, bike rack, chalkboard, bistro tables + umbrella, posters, roof AC units. Facades face -z (towards the street).
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three-stdlib';
import {houseLot, SHOP_LOTS} from './suburb';
import {envTex} from './matlib';
import {woodGrain, paintTex, fabricTex, boxUV} from './houseMats';

const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tx = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const rnd = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const FONT = '"Archivo Black", Impact, sans-serif';
const std = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({roughness: 0.6, ...o}); const p = (o.map as any)?.userData?.pbr; if (p) { m.normalMap = p.n; m.roughnessMap = p.r; m.roughness = 1; }
  if ((o.metalness ?? 0) >= 0.5) { m.envMap = envTex(false); m.envMapIntensity = 1; } return m; };

function signTex(text: string, sub: string, bg: string, fg: string, accent: string) { const [c, g] = cv(1024, 256);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 256); g.strokeStyle = accent; g.lineWidth = 14; g.strokeRect(14, 14, 996, 228);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.font = `900 120px ${FONT}`; g.textAlign = 'center'; g.fillText(text, 518, 150); g.fillStyle = fg; g.fillText(text, 512, 144);
  g.fillStyle = accent; g.font = `900 40px ${FONT}`; g.fillText(sub, 512, 215); return tx(c); }
function interiorTex(kind: 'grocery' | 'cafe') { const [c, g] = cv(1024, 512), r = rnd(kind === 'grocery' ? 3 : 9);
  g.fillStyle = kind === 'grocery' ? '#f3efe4' : '#f6e8dc'; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = 'rgba(255,248,220,0.6)'; for (let x = 60; x < 1024; x += 200) g.fillRect(x, 0, 90, 18);   // ceiling lights
  if (kind === 'grocery') for (let s = 0; s < 5; s++) { const x0 = 20 + s * 205; g.fillStyle = '#c9ced6'; g.fillRect(x0, 90, 180, 420);
    for (let y = 120; y < 480; y += 72) { g.fillStyle = '#9aa1ab'; g.fillRect(x0, y + 50, 180, 8); for (let x = x0 + 4; x < x0 + 176; x += 14 + r() * 8) { g.fillStyle = ['#e0453a', '#f2c230', '#3a7bd5', '#3aa592', '#f4f1ea', '#f28c28', '#c86ad8'][Math.floor(r() * 7)]; const h = 26 + r() * 22; g.fillRect(x, y + 50 - h, 11, h); } } }
  else { g.fillStyle = '#8a5a3a'; g.fillRect(0, 330, 1024, 182); g.fillStyle = '#f4f1ea'; g.fillRect(0, 300, 1024, 34);   // counter + display
    for (let x = 30; x < 1024; x += 90) { g.fillStyle = ['#f0b8c8', '#d9a066', '#fbe7b0', '#a0603a', '#f6d7e0'][Math.floor(r() * 5)]; g.beginPath(); g.ellipse(x + 30, 290, 32, 18, 0, 0, 7); g.fill(); }
    g.fillStyle = '#2a2c33'; g.fillRect(380, 60, 260, 150); g.fillStyle = '#f4f1ea'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.fillText('MENU', 510, 100); g.font = '22px sans-serif'; for (let k = 0; k < 4; k++) g.fillText(['LATTE  3.50', 'CROISSANT  2.80', 'CUPCAKE  2.20', 'COCOA  3.00'][k], 510, 135 + k * 22);
    for (let k = 0; k < 6; k++) { g.fillStyle = '#7a4a30'; g.fillRect(60 + k * 160, 400, 70, 10); } }
  return tx(c); }
function posterTex(kind: number) { const [c, g] = cv(256, 340); const P = [['#e0453a', '#fff', 'SALE', '50% OFF'], ['#3aa592', '#fff', 'FRESH', 'FRUIT DAILY'], ['#f2c230', '#2a2c33', 'NEW!', 'HOT COCOA'], ['#f0b8c8', '#7a3a4a', 'CAKES', 'BAKED TODAY']][kind];
  g.fillStyle = P[0]; g.fillRect(0, 0, 256, 340); g.fillStyle = P[1]; g.font = `900 70px ${FONT}`; g.textAlign = 'center'; g.fillText(P[2], 128, 140); g.font = `900 30px ${FONT}`; g.fillText(P[3], 128, 220);
  g.strokeStyle = P[1]; g.lineWidth = 8; g.strokeRect(12, 12, 232, 316); return tx(c); }
function openTex() { const [c, g] = cv(256, 96); g.fillStyle = '#151515'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#ff3b5c'; g.shadowColor = '#ff3b5c'; g.shadowBlur = 16; g.font = `900 64px ${FONT}`; g.textAlign = 'center'; g.fillText('OPEN', 128, 72); return tx(c); }
function chalkTex() { const [c, g] = cv(256, 360); g.fillStyle = '#26302a'; g.fillRect(0, 0, 256, 360); g.fillStyle = '#f4f1ea'; g.textAlign = 'center'; g.font = `900 40px ${FONT}`; g.fillText('TODAY', 128, 60);
  g.font = '28px sans-serif'; ['Hot Cocoa', 'Cupcakes', 'Fresh Bread', 'Iced Tea'].forEach((t, k) => g.fillText(t, 128, 120 + k * 50)); g.fillStyle = '#f0b8c8'; g.beginPath(); g.arc(200, 320, 22, 0, 7); g.fill(); return tx(c); }
function stripeTex(a: string, b: string) { const [c, g] = cv(256, 64); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? a : b; g.fillRect(k * 32, 0, 32, 64); } return tx(c); }
function brickTex(base: string) { const [c, g] = cv(512, 512), r = rnd(17); g.fillStyle = '#d8d0c4'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < 512; x += 64) { const k = (r() - 0.5) * 0.12, cc = new THREE.Color(base); cc.offsetHSL(0, 0, k); g.fillStyle = '#' + cc.getHexString(); g.fillRect(x + 2, y + 2, 60, 28); }
  const t = tx(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

type ShopKind = 'grocery' | 'cafe';
const SHOPS: {kind: ShopKind; name: string; sub: string; wall: string; trim: string; sign: [string, string, string]; awn: [string, string]}[] = [
  {kind: 'cafe', name: 'SWEET BEAN', sub: 'BAKERY  ·  CAFE', wall: '#f3d9df', trim: '#3f7d74', sign: ['#3f7d74', '#fbf3e6', '#f0b8c8'], awn: ['#f0b8c8', '#fbf3e6']},
  {kind: 'grocery', name: 'SUNNY MART', sub: 'FRESH GROCERIES', wall: '#b8553f', trim: '#2f6b46', sign: ['#2f6b46', '#fff6d6', '#f2c230'], awn: ['#d0342c', '#fbf3e6']},
];

export const Shops: React.FC<{night?: boolean}> = ({night = false}) => {
  const g = useMemo(() => {
    const root = new THREE.Group();
    SHOP_LOTS.forEach((idx, si) => {
      const L = houseLot(idx), S = SHOPS[si % SHOPS.length], grp = new THREE.Group(); grp.position.set(L.x, 0, L.front); grp.rotation.y = L.side > 0 ? 0 : Math.PI; root.add(grp);
      // local frame: facade plane z = 0, building extends to -z, street is +z (forecourt z 0 .. +5.2)
      const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, par: THREE.Object3D = grp) => {
        if ((m as any).userData?.uv && geo.attributes.normal) boxUV(geo, (m as any).userData.uv); const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
      const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), rb = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
      const cyl = (a: number, b: number, h: number, s = 16) => new THREE.CylinderGeometry(a, b, h, s), sph = (a: number, s = 14) => new THREE.SphereGeometry(a, s, Math.max(8, Math.round(s * 0.7)));
      const col = (c: string, r = 0.55, m = 0) => std({color: c, roughness: r, metalness: m}), W = Math.min(L.w, 9.2), D = 7.0, H = 4.6;
      const wallM = S.kind === 'grocery' ? std({map: (() => { const t = brickTex(S.wall); t.repeat.set(W / 2.5, H / 2.5); return t; })(), roughness: 0.9}) : (() => { const m = std({map: paintTex(S.wall), roughness: 1}); m.userData.uv = 1.2; return m; })();
      const trim = col(S.trim, 0.45), white = col('#f6f3ec', 0.5), dark = col('#26282d', 0.4), steel = col('#c9ced6', 0.3, 0.75);
      const glass = new THREE.MeshPhysicalMaterial({color: '#bcd6e8', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, envMap: envTex(false), envMapIntensity: 1.2});
      // body + parapet + cornice + roof stuff
      // body: back block + an open 1 m deep shop front (piers, header, side walls) so the windows and door show the shop inside
      const winW = (W - 1.8) / 2 - 0.25, wy0 = 0.55, wy1 = 2.9, FD = 1.1;
      add(box(W, H, D - FD), wallM, 0, H / 2, -FD - (D - FD) / 2); add(box(W + 0.3, 0.5, D + 0.3), trim, 0, H + 0.25, -D / 2);
      const pier = (x0: number, x1: number) => add(box(x1 - x0, H, 0.25), wallM, (x0 + x1) / 2, H / 2, -0.125);
      pier(-W / 2, -(1.15 + winW)); pier(-1.15, -0.78); pier(0.78, 1.15); pier(1.15 + winW, W / 2);
      add(box(W, H - wy1, 0.25), wallM, 0, (H + wy1) / 2, -0.125); for (const sx of [-1, 1]) add(box(0.25, H, FD), wallM, sx * (W / 2 - 0.125), H / 2, -FD / 2);
      add(box(W - 0.5, 0.1, FD), col('#f4f1ea', 0.8), 0, wy1 + 0.05, -FD / 2); add(box(W - 0.5, 0.05, FD), col('#bdb5a8', 0.7), 0, 0.37, -FD / 2); add(box(W + 0.5, 0.14, 0.5), white, 0, H + 0.55, 0.05);
      add(box(W + 0.2, 0.35, D + 0.2), col('#8a8f96', 0.8), 0, 0.17, -D / 2);   // plinth
      for (const x of [-W / 3, W / 4]) { add(rb(1.1, 0.7, 0.8, 0.05), col('#c9ced4', 0.5, 0.3), x, H + 0.85, -D / 2); add(cyl(0.3, 0.3, 0.05, 20), dark, x, H + 1.22, -D / 2); }
      // shop windows (two big panes) with painted interior behind + mullions + sill + posters
      const inside = new THREE.MeshBasicMaterial({map: interiorTex(S.kind), toneMapped: true, color: night ? '#fff0d0' : '#d8d8d8'});
      for (const sx of [-1, 1]) { const cx = sx * (0.9 + 0.25 + winW / 2);
        add(new THREE.PlaneGeometry(winW + 0.3, wy1 - wy0 + 0.2), inside, cx, (wy0 + wy1) / 2, -FD + 0.02).castShadow = false;
        add(box(winW, wy1 - wy0, 0.02), glass, cx, (wy0 + wy1) / 2, -0.06).castShadow = false;
        for (const x of [-winW / 2, 0, winW / 2]) add(box(0.09, wy1 - wy0 + 0.1, 0.12), trim, cx + x, (wy0 + wy1) / 2, -0.03);
        add(box(winW + 0.1, 0.1, 0.12), trim, cx, wy1, -0.03); add(box(winW + 0.2, 0.08, 0.28), white, cx, wy0 - 0.04, 0.02);
        add(box(winW, wy0 - 0.08, 0.06), trim, cx, (wy0 - 0.08) / 2 + 0.04, -0.02);   // stall riser
        add(new THREE.PlaneGeometry(0.55, 0.73), std({map: posterTex(S.kind === 'grocery' ? (sx < 0 ? 0 : 1) : (sx < 0 ? 2 : 3)), roughness: 0.7}), cx + sx * (winW / 2 - 0.45), 1.35, -0.04).castShadow = false; }
      // door: glass door in a frame + push bar + OPEN sign + step
      add(new THREE.PlaneGeometry(1.6, 2.5), inside, 0, 1.25, -FD + 0.02).castShadow = false; add(box(1.5, 2.45, 0.02), glass, 0, 1.25, -0.2).castShadow = false;
      for (const x of [-0.78, 0, 0.78]) add(box(0.08, 2.5, 0.12), trim, x, 1.25, -0.18); add(box(1.64, 0.12, 0.14), trim, 0, 2.5, -0.18);
      for (const x of [-0.38, 0.38]) add(box(0.5, 0.04, 0.05), steel, x, 1.05, -0.1);
      add(new THREE.PlaneGeometry(0.42, 0.16), new THREE.MeshBasicMaterial({map: openTex(), toneMapped: false}), 0.38, 1.7, -0.16).castShadow = false;
      add(box(2.0, 0.12, 0.6), col('#9aa0a6', 0.8), 0, 0.06, 0.25);
      // awning (striped, sloped) + valance + brackets
      const awM = new THREE.MeshStandardMaterial({map: (() => { const t = stripeTex(S.awn[0], S.awn[1]); t.wrapS = THREE.RepeatWrapping; t.repeat.set(W / 1.0, 1); return t; })(), roughness: 0.85, side: THREE.DoubleSide});
      add(new THREE.PlaneGeometry(W - 0.2, 1.5), awM, 0, 3.12, 0.62, -Math.PI / 2 + 0.55);
      const val = add(new THREE.PlaneGeometry(W - 0.2, 0.28), awM, 0, 2.62, 1.27); val.castShadow = false;
      for (const x of [-W / 2 + 0.2, W / 2 - 0.2]) add(cyl(0.02, 0.02, 1.4, 6), dark, x, 3.0, 0.6, -0.95, 0, 0);
      // sign board on the parapet face + gooseneck lamps
      add(box(W - 1.0, 0.95, 0.12), trim, 0, 3.75, 0.06); add(new THREE.PlaneGeometry(W - 1.2, 0.8), std({map: signTex(S.name, S.sub, ...S.sign), roughness: 0.5, emissive: '#ffffff', emissiveMap: signTex(S.name, S.sub, ...S.sign), emissiveIntensity: night ? 0.6 : 0.08}), 0, 3.75, 0.125).castShadow = false;
      for (const x of [-W / 3, 0, W / 3]) { add(cyl(0.015, 0.015, 0.5, 6), dark, x, 4.35, 0.2, Math.PI / 2 - 0.5, 0, 0); add(cyl(0.05, 0.12, 0.1, 12), dark, x, 4.32, 0.42); }
      // forecourt paving
      add(box(W + 1.0, 0.1, 5.2), std({map: (() => { const t = paintTex('#d7d2c8', 3); return t; })(), color: '#e6e1d8', roughness: 0.9}), 0, 0.05, 2.6);
      for (let k = -4; k <= 4; k++) add(box(0.03, 0.005, 5.2), col('#b9b3a8', 0.9), k * (W + 1) / 9, 0.102, 2.6).castShadow = false;
      const r = rnd(5 + si);
      // planters with flowers either side of the door
      for (const sx of [-1, 1]) { add(rb(0.6, 0.55, 0.6, 0.04), col(S.kind === 'grocery' ? '#2f6b46' : '#3f7d74', 0.5), sx * 1.35, 0.375, 0.45);
        for (let k = 0; k < 6; k++) { add(sph(0.12, 10), col('#3f8a3a', 0.8), sx * 1.35 + (r() - 0.5) * 0.35, 0.72 + r() * 0.12, 0.45 + (r() - 0.5) * 0.35); add(sph(0.05, 8), col(['#e0453a', '#f2c230', '#f0b8c8', '#ffffff'][k % 4], 0.6), sx * 1.35 + (r() - 0.5) * 0.4, 0.85 + r() * 0.1, 0.45 + (r() - 0.5) * 0.4); } }
      if (S.kind === 'grocery') {
        // fruit stand: tiered crates with fruit, price tags
        const wood = std({map: woodGrain('#c49a62', 'pine', 8), roughness: 1}); wood.userData.uv = 0.8;
        for (const [i, fc] of [['#e0453a', 0], ['#f28c28', 1], ['#f2d23a', 2], ['#7fbf4f', 3]].map((a, k) => [k, a[0]]) as [number, string][]) {
          const x = -W / 2 + 0.9 + (i % 2) * 0.75, z = 0.9 + (i < 2 ? 0 : 0.0), tier = i < 2 ? 0 : 1, y = 0.55 + tier * 0.28, zz = z + (tier ? -0.35 : 0.2);
          add(box(0.7, 0.28, 0.5), wood, x + (tier ? 0 : 0), y, zz, -0.25, 0, 0); for (let k = 0; k < 10; k++) add(sph(fc === '#f2d23a' ? 0.05 : 0.065, 10), col(fc, 0.45), x - 0.25 + (k % 5) * 0.12, y + 0.17, zz - 0.1 + Math.floor(k / 5) * 0.16);
          add(new THREE.PlaneGeometry(0.14, 0.09), col('#fbf8f0', 0.8), x + 0.25, y + 0.22, zz + 0.26).castShadow = false; }
        add(box(1.6, 0.5, 0.9), wood, -W / 2 + 1.27, 0.25, 0.85);
        // watermelons on the ground
        for (let k = 0; k < 3; k++) { const m = add(sph(0.2, 16), col('#3f8a3a', 0.5), -W / 2 + 2.4 + k * 0.32, 0.3, 1.3); m.scale.set(1.25, 1, 1); }
        // shopping carts (two, nested)
        for (let k = 0; k < 2; k++) { const c = new THREE.Group(); c.position.set(W / 2 - 1.2 + k * 0.2, 0, 1.0 + k * 0.25); c.rotation.y = 0.3; grp.add(c);
          add(box(0.55, 0.42, 0.8), new THREE.MeshStandardMaterial({color: '#c9ced6', metalness: 0.7, roughness: 0.3, wireframe: true}), 0, 0.75, 0, 0, 0, 0, c);
          add(box(0.55, 0.02, 0.8), steel, 0, 0.54, 0, 0, 0, 0, c); add(cyl(0.015, 0.015, 0.6, 6), col('#d0342c', 0.4), 0, 1.0, 0.42, 0, 0, Math.PI / 2, c);
          for (const [a, b] of [[-0.24, -0.35], [0.24, -0.35], [-0.24, 0.35], [0.24, 0.35]]) { add(cyl(0.01, 0.01, 0.5, 5), steel, a, 0.3, b, 0, 0, 0, c); add(cyl(0.05, 0.05, 0.03, 10), dark, a, 0.05, b, 0, 0, Math.PI / 2, c); } }
        // ice chest + newspaper box + trash bin
        add(rb(0.9, 0.9, 0.55, 0.04), col('#f6f6f2', 0.4), W / 2 - 2.6, 0.55, 0.35); add(new THREE.PlaneGeometry(0.7, 0.2), col('#3a7bd5', 0.6), W / 2 - 2.6, 0.75, 0.63).castShadow = false;
        add(rb(0.45, 0.9, 0.4, 0.03), col('#3a7bd5', 0.45), W / 2 - 0.35, 0.55, 2.8); add(rb(0.5, 0.85, 0.5, 0.05), col('#2f6b46', 0.6), -W / 2 + 0.4, 0.52, 3.2);
      } else {
        // cafe: two bistro tables with chairs + umbrella, chalkboard, bench, bike rack
        const iron = col('#2a2c33', 0.4, 0.6);
        for (const [tx2, tz] of [[-W / 2 + 1.4, 1.9], [W / 2 - 1.4, 1.9]]) { add(cyl(0.38, 0.38, 0.03, 24), col('#fbf8f0', 0.35), tx2, 0.85, tz); add(cyl(0.025, 0.025, 0.75, 8), iron, tx2, 0.47, tz); add(cyl(0.22, 0.22, 0.03, 16), iron, tx2, 0.12, tz);
          add(cyl(0.03, 0.025, 0.07, 10), col('#f0b8c8', 0.4), tx2 - 0.1, 0.9, tz); add(cyl(0.06, 0.06, 0.02, 14), col('#ffffff', 0.4), tx2 + 0.12, 0.87, tz + 0.05);
          for (const a of [0.4, Math.PI + 0.4]) { const ch = new THREE.Group(); ch.position.set(tx2 + Math.cos(a) * 0.62, 0, tz + Math.sin(a) * 0.62); ch.rotation.y = -a - Math.PI / 2; grp.add(ch);
            add(cyl(0.2, 0.2, 0.03, 18), iron, 0, 0.47, 0, 0, 0, 0, ch); for (let k = 0; k < 3; k++) add(cyl(0.012, 0.012, 0.47, 5), iron, Math.cos(k * 2.1) * 0.15, 0.235, Math.sin(k * 2.1) * 0.15, 0, 0, 0, ch);
            add(new THREE.TorusGeometry(0.18, 0.012, 6, 16, Math.PI), iron, 0, 0.75, -0.17, 0, 0, 0, ch); add(cyl(0.012, 0.012, 0.3, 5), iron, -0.18, 0.62, -0.17, 0, 0, 0, ch); add(cyl(0.012, 0.012, 0.3, 5), iron, 0.18, 0.62, -0.17, 0, 0, 0, ch); } }
        { const ux = -W / 2 + 1.4, uz = 1.9; add(cyl(0.02, 0.02, 2.4, 8), col('#f4f1ea', 0.4), ux, 1.2, uz); const um = new THREE.MeshStandardMaterial({map: stripeTex('#3f7d74', '#fbf3e6'), roughness: 0.8, side: THREE.DoubleSide});
          add(new THREE.ConeGeometry(1.2, 0.45, 8, 1, true), um, ux, 2.45, uz); }
        const ch = add(new THREE.PlaneGeometry(0.55, 0.78), std({map: chalkTex(), roughness: 0.9}), 1.7, 0.6, 0.9, -0.15, 0.2, 0); ch.castShadow = false;
        add(box(0.05, 0.85, 0.05), std({map: woodGrain('#8a5a3a', 'oak', 9), roughness: 1}), 1.45, 0.45, 0.82, -0.15, 0.2, 0); add(box(0.05, 0.85, 0.05), std({map: woodGrain('#8a5a3a', 'oak', 9), roughness: 1}), 1.97, 0.45, 0.9, -0.15, 0.2, 0);
        const bench = std({map: woodGrain('#a8743e', 'teak', 10), roughness: 1}); bench.userData.uv = 0.8; for (let k = 0; k < 3; k++) add(box(1.6, 0.04, 0.12), bench, W / 2 - 1.3, 0.45, 3.4 + k * 0.14); add(box(1.6, 0.12, 0.04), bench, W / 2 - 1.3, 0.75, 3.75);
        for (const x of [-0.7, 0.7]) add(box(0.06, 0.45, 0.45), iron, W / 2 - 1.3 + x, 0.22, 3.55);
        for (let k = 0; k < 4; k++) add(new THREE.TorusGeometry(0.3, 0.025, 6, 16, Math.PI), steel, -W / 2 + 0.6 + k * 0.35, 0.05, 3.7, 0, Math.PI / 2, 0);
        // hanging round sign (bracket) on the facade
        add(cyl(0.015, 0.015, 0.7, 6), iron, W / 2 - 0.3, 3.0, 0.35, Math.PI / 2, 0, 0); add(cyl(0.35, 0.35, 0.04, 24), col('#f0b8c8', 0.5), W / 2 - 0.3, 2.7, 0.7, 0, Math.PI / 2, Math.PI / 2);
        // flower window boxes under the shop windows
        for (const sx of [-1, 1]) { const cx = sx * (0.9 + 0.25 + winW / 2); add(box(winW * 0.9, 0.22, 0.25), col('#fbf3e6', 0.5), cx, 0.45, 0.2); for (let k = 0; k < 9; k++) add(sph(0.07, 8), col(['#f0b8c8', '#ffffff', '#e0453a', '#3f8a3a', '#3f8a3a'][k % 5], 0.6), cx - winW * 0.4 + k * winW * 0.1, 0.62, 0.2); }
      }
      // shop light at night: warm spill from the windows onto the forecourt
      if (night) { const l = new THREE.PointLight('#ffd9a0', 18, 9, 1.4); l.position.set(0, 2.2, 1.2); grp.add(l); }
    });
    return root;
  }, [night]);
  return <primitive object={g} />;
};
