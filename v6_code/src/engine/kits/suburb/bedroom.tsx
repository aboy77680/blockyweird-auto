// ENGINE kit suburb/bedroom (2026-11-29, ice-cream story): Roblox-style bedrooms.
// kind 'kids' = Leo's room (single bed under the window, nightstand + digital clock, lamp, rug, shelf with toys, rocket poster),
// kind 'parents' = parents' room (double bed, wardrobe, frames). Back wall (-z) has a sash window with curtains (wind), and a little
// brass bell hanging inside the window (swing). Outside: a tiny night street (lawn, fence, two houses with lit windows, lamp, trees).
// Room interior: x -2.6..2.6, z -2.2..2.2, h 2.9 (local). Place it with p (the whole room group).
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three-stdlib';
import {woodTex, wallTex, quiltTex, rugTex} from './interiors';
import {envTex} from './matlib';
import {kidsRoomProps, kitchenProps, outsideProps} from './roomprops';   // spaces agent: set dressing
import {Roblox, type RobloxP, type RWho, type RExpr} from '../../chars/roblox';

const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tex = (c: HTMLCanvasElement, rx = 1, ry = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
const R = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const FONT = '"Archivo Black", Impact, sans-serif';
const std = (o: THREE.MeshStandardMaterialParameters) => {   // material quality pass: picks up userData.pbr (normal/roughness) of the albedo map, env reflections on metal / gloss
  const m = new THREE.MeshStandardMaterial({roughness: 0.6, metalness: 0, ...o}); const p = (o.map as any)?.userData?.pbr;
  if (p) { m.normalMap = p.n; m.roughnessMap = p.r; m.roughness = 1; }
  if (!o.envMap) { if ((o.metalness ?? 0) >= 0.5) { m.envMap = envTex(true); m.envMapIntensity = 1.0; } else if ((m.roughness <= 0.4) && !p) { m.envMap = envTex(true); m.envMapIntensity = 0.45; } }
  return m; };

function posterTex() { const [c, g] = cv(256, 384); g.fillStyle = '#1d2a55'; g.fillRect(0, 0, 256, 384); g.fillStyle = '#fff'; for (let k = 0; k < 40; k++) g.fillRect(Math.random() * 256, Math.random() * 384, 2, 2);
  g.fillStyle = '#e8e8e8'; g.beginPath(); g.moveTo(128, 70); g.quadraticCurveTo(170, 140, 160, 250); g.lineTo(96, 250); g.quadraticCurveTo(86, 140, 128, 70); g.fill();
  g.fillStyle = '#e0453a'; g.beginPath(); g.moveTo(96, 210); g.lineTo(70, 270); g.lineTo(100, 250); g.fill(); g.beginPath(); g.moveTo(160, 210); g.lineTo(186, 270); g.lineTo(156, 250); g.fill();
  g.fillStyle = '#5ab4e8'; g.beginPath(); g.arc(128, 150, 16, 0, 7); g.fill(); g.fillStyle = '#ffb020'; g.beginPath(); g.moveTo(104, 252); g.lineTo(128, 320); g.lineTo(152, 252); g.fill();
  g.fillStyle = '#ffd34d'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.fillText('TO THE MOON', 128, 365); return tex(c); }
function clockTex(time: string) { const [c, g] = cv(256, 128); g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#ff3a2a'; g.shadowColor = '#ff3a2a'; g.shadowBlur = 14;
  g.font = `900 78px "DejaVu Sans Mono", monospace`; g.textAlign = 'center'; g.fillText(time, 128, 96); const t = tex(c); return t; }
function frameTex(seed: number) { const [c, g] = cv(128, 160), r = R(seed); g.fillStyle = '#9fc6e6'; g.fillRect(0, 0, 128, 160); g.fillStyle = '#7fb069'; g.fillRect(0, 100, 128, 60);
  for (let k = 0; k < 3; k++) { g.fillStyle = ['#e0453a', '#3a5fe0', '#f2c230'][k]; g.fillRect(20 + k * 32, 70 - r() * 20, 22, 40); g.fillStyle = '#f0c8a0'; g.fillRect(22 + k * 32, 50 - r() * 20, 18, 18); } return tex(c); }

export type RoomP = {kind: 'kids' | 'parents' | 'kitchen'; p: [number, number, number]; time?: string; lamp?: number; open?: number; wind?: number; windT?: number;
  bell?: number; bellT?: number; night?: boolean;
  /** judge v2 (2026-11-30) light overrides: fill colour/intensity, warm nightlight intensity, pendant/bedside lamp shadows off, cold window light scale */
  fillC?: string; fillI?: number; nightI?: number; lampShadow?: boolean; coldK?: number; noBell?: boolean;
  /** 2026-11-30 (10_midnight_day) opt-in FULL DAYLIGHT: every practical off (lamps, nightlight, fairy lights, cabinet light, ceiling disc,
   *  street lamp + lit windows outside), the window spot becomes soft sky light through the window, the room point fill a weak neutral bounce.
   *  The key (sun through the window) comes from the 'rbxdayin' look rig. Off = old behaviour (night / 'day' as before). */
  day?: boolean};

/** Room geometry constants (local) for staging / cameras */
export const ROOM = {W: 5.2, D: 4.4, ZF: 3.8, H: 2.9, win: {x: -0.9, y0: 0.95, y1: 2.35, w: 1.3}, bed: {x0: -2.5, x1: -0.45, z0: -2.12, z1: -1.02, top: 0.62},
  dbed: {x0: -1.3, x1: 1.3, z0: -2.12, z1: 0.1, top: 0.6},
  table: {x: 0, z: 0.9, top: 0.78}, seat: 0.46,
  seats: {back: [0, 0.18, 0], left: [-1.2, 0.9, Math.PI / 2], right: [1.2, 0.9, -Math.PI / 2], front: [0, 1.62, Math.PI]} as Record<string, [number, number, number]>, bellP: [-0.9, 2.12, -2.02] as [number, number, number], clockP: [-2.0, 0.78, -0.72] as [number, number, number]};

export const Bedroom: React.FC<{r: RoomP}> = ({r}) => {
  const rig = useMemo(() => {
    const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, par: THREE.Object3D = g) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
    const W = ROOM.W, D = ROOM.D, H = ROOM.H, w = ROOM.win, kids = r.kind === 'kids';
    const wall = std({map: wallTex(r.kind), roughness: 0.85}), white = std({color: '#f4f1ea', roughness: 0.5}), wood = std({map: woodTex(), roughness: 0.55});
    const ceil = std({color: '#eef0f3', roughness: 0.9}), pine = std({color: kids ? '#d8a46a' : '#7b5236', roughness: 0.5});
    // floor / ceiling / walls (0.2 thick boxes; the back wall is built around the window hole)
    // depth: back wall (window) at z = -D/2, front wall at z = ROOM.ZF (deep, so cameras fit inside)
    const ZF = ROOM.ZF, DD = ZF + D / 2, cz0 = (ZF - D / 2) / 2;
    add(new THREE.BoxGeometry(W + 0.4, 0.2, DD + 0.4), wood, 0, -0.1, cz0); add(new THREE.BoxGeometry(W + 0.4, 0.2, DD + 0.4), ceil, 0, H + 0.1, cz0);
    add(new THREE.BoxGeometry(0.2, H, DD), wall, -W / 2 - 0.1, H / 2, cz0); add(new THREE.BoxGeometry(0.2, H, DD), wall, W / 2 + 0.1, H / 2, cz0); add(new THREE.BoxGeometry(W, H, 0.2), wall, 0, H / 2, ZF + 0.1);
    const bz = -D / 2 - 0.1, wl = w.x - w.w / 2, wr = w.x + w.w / 2;
    add(new THREE.BoxGeometry(wl + W / 2, H, 0.2), wall, (-W / 2 + wl) / 2, H / 2, bz); add(new THREE.BoxGeometry(W / 2 - wr, H, 0.2), wall, (wr + W / 2) / 2, H / 2, bz);
    add(new THREE.BoxGeometry(w.w, w.y0, 0.2), wall, w.x, w.y0 / 2, bz); add(new THREE.BoxGeometry(w.w, H - w.y1, 0.2), wall, w.x, (H + w.y1) / 2, bz);
    // skirting + crown
    for (const [x, z, lx, lz] of [[0, ROOM.ZF - 0.02, W, 0.04], [-W / 2 + 0.02, (ROOM.ZF - D / 2) / 2, 0.04, ROOM.ZF + D / 2], [W / 2 - 0.02, (ROOM.ZF - D / 2) / 2, 0.04, ROOM.ZF + D / 2], [0, -D / 2 + 0.02, W, 0.04]] as number[][]) {
      add(new THREE.BoxGeometry(lx, 0.14, lz), white, x, 0.07, z); add(new THREE.BoxGeometry(lx, 0.08, lz), white, x, H - 0.04, z); }
    // window: frame, sill, sashes (lower one slides up with `open`), panes
    const glass = new THREE.MeshPhysicalMaterial({color: '#c9def0', roughness: 0.05, transmission: 0.0, transparent: true, opacity: 0.18, metalness: 0.1});
    const fr = new THREE.Group(); fr.position.set(w.x, 0, -D / 2); g.add(fr);
    add(new THREE.BoxGeometry(w.w + 0.24, 0.12, 0.12), white, 0, w.y1 + 0.06, 0.02, 0, 0, 0, fr); add(new THREE.BoxGeometry(w.w + 0.36, 0.08, 0.28), white, 0, w.y0 - 0.02, 0.1, 0, 0, 0, fr);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.12, w.y1 - w.y0 + 0.2, 0.12), white, s * (w.w / 2 + 0.06), (w.y0 + w.y1) / 2, 0.02, 0, 0, 0, fr);
    const hh = (w.y1 - w.y0) / 2, sash = (y: number, z: number) => { const s = new THREE.Group(); s.position.set(0, y, z); fr.add(s);
      add(new THREE.BoxGeometry(w.w, 0.06, 0.05), white, 0, hh / 2 - 0.03, 0, 0, 0, 0, s); add(new THREE.BoxGeometry(w.w, 0.06, 0.05), white, 0, -hh / 2 + 0.03, 0, 0, 0, 0, s);
      for (const x of [-w.w / 2 + 0.03, 0, w.w / 2 - 0.03]) add(new THREE.BoxGeometry(0.05, hh, 0.05), white, x, 0, 0, 0, 0, 0, s);
      const pn = add(new THREE.PlaneGeometry(w.w, hh), glass, 0, 0, 0, 0, 0, 0, s); pn.castShadow = false; return s; };
    sash(w.y1 - hh / 2, -0.04); const lower = sash(w.y0 + hh / 2, 0.02);
    // curtains (segmented planes, rippled per frame) + rod
    add(new THREE.CylinderGeometry(0.025, 0.025, w.w + 0.9, 10), std({color: '#c9a24e', metalness: 0.6, roughness: 0.3}), w.x, w.y1 + 0.22, -D / 2 + 0.14, 0, 0, Math.PI / 2);
    const curtM = std({color: kids ? '#f2c94c' : '#b5546a', roughness: 0.9, side: THREE.DoubleSide});
    const curtains: THREE.Mesh[] = [];
    for (const s of [-1, 1]) { const geo = new THREE.PlaneGeometry(0.62, w.y1 - w.y0 + 0.75, 12, 16); const m = add(geo, curtM, w.x + s * (w.w / 2 + 0.12), (w.y0 + w.y1) / 2 - 0.05 + 0.2, -D / 2 + 0.16);
      m.userData.base = (geo.attributes.position.array as Float32Array).slice(); m.userData.s = s; curtains.push(m); }
    // the bell (lathe) on a string, hung inside the top of the window
    const bell = new THREE.Group(); bell.position.set(...ROOM.bellP); g.add(bell);
    const brass = std({color: '#d9b04a', metalness: 0.85, roughness: 0.25, emissive: '#3a2a08', emissiveIntensity: 0.2});
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 4), std({color: '#d0342c'}), 0, -0.11, 0, 0, 0, 0, bell);
    const prof = [[0, 0], [0.012, 0], [0.02, -0.01], [0.028, -0.04], [0.036, -0.075], [0.05, -0.1], [0.052, -0.11], [0, -0.11]].map(([x, y]) => new THREE.Vector2(x, y));
    add(new THREE.LatheGeometry(prof, 24), brass, 0, -0.22, 0, 0, 0, 0, bell); add(new THREE.SphereGeometry(0.013, 10, 8), brass, 0, -0.335, 0, 0, 0, 0, bell);
    add(new THREE.TorusGeometry(0.03, 0.006, 6, 14), std({color: '#d0342c'}), 0, -0.2, 0, 0, 0, 0, bell);   // red ribbon
    // furniture
    let clockMesh: THREE.Mesh | null = null, lampShade: THREE.MeshStandardMaterial | null = null;
    if (kids) {
      const b = ROOM.bed, bw = b.x1 - b.x0, bd = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      add(new RoundedBoxGeometry(bw, 0.3, bd, 2, 0.04), pine, cx, 0.2, cz);   // frame
      for (const x of [b.x0 + 0.05, b.x1 - 0.05]) for (const z of [b.z0 + 0.05, b.z1 - 0.05]) add(new THREE.BoxGeometry(0.08, 0.2, 0.08), pine, x, 0.1, z);
      add(new RoundedBoxGeometry(0.1, 0.95, bd + 0.06, 2, 0.04), pine, b.x0 - 0.02, 0.6, cz);   // headboard
      add(new THREE.SphereGeometry(0.07, 12, 8), std({color: '#e0453a'}), b.x0 - 0.02, 1.1, b.z0 + 0.04); add(new THREE.SphereGeometry(0.07, 12, 8), std({color: '#3a5fe0'}), b.x0 - 0.02, 1.1, b.z1 - 0.04);
      add(new RoundedBoxGeometry(0.12, 0.6, bd + 0.06, 2, 0.04), pine, b.x1 + 0.02, 0.45, cz);   // footboard
      add(new RoundedBoxGeometry(bw - 0.1, 0.18, bd - 0.06, 3, 0.06), std({color: '#f6f6f2', roughness: 0.9}), cx, b.top - 0.1, cz);   // mattress
      add(new RoundedBoxGeometry(0.42, 0.13, bd - 0.25, 3, 0.06), std({color: '#ffffff', roughness: 0.95}), b.x0 + 0.3, b.top + 0.04, cz);   // pillow
      // nightstand + clock + lamp
      const ns = [ROOM.clockP[0] + 0.15, -0.62]; add(new RoundedBoxGeometry(0.5, 0.55, 0.45, 2, 0.03), pine, ns[0], 0.275, ns[1]);
      add(new THREE.BoxGeometry(0.4, 0.12, 0.02), std({color: '#b98a55'}), ns[0] + 0.25, 0.38, ns[1], 0, Math.PI / 2, 0);
      add(new RoundedBoxGeometry(0.22, 0.12, 0.09, 2, 0.02), std({color: '#2a2c33', roughness: 0.4}), ROOM.clockP[0], 0.61, ROOM.clockP[2], 0, Math.PI / 2 + 0.35, 0);
      clockMesh = add(new THREE.PlaneGeometry(0.18, 0.09), new THREE.MeshBasicMaterial({map: clockTex(r.time ?? '12:00'), toneMapped: false}), 0, 0, 0);
      clockMesh.castShadow = false; clockMesh.position.set(ROOM.clockP[0] + 0.0465 * Math.cos(0.35), 0.61, ROOM.clockP[2] - 0.0465 * Math.sin(0.35)); clockMesh.rotation.set(0, Math.PI / 2 + 0.35, 0);
      lampShade = std({color: '#fff1d0', emissive: '#ffcf80', emissiveIntensity: 0, roughness: 0.8, side: THREE.DoubleSide});
      add(new THREE.CylinderGeometry(0.05, 0.08, 0.06, 16), std({color: '#3a7bd5'}), ns[0] - 0.08, 0.58, ns[1] + 0.12); add(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 8), white, ns[0] - 0.08, 0.72, ns[1] + 0.12);
      add(new THREE.CylinderGeometry(0.08, 0.14, 0.17, 20, 1, true), lampShade, ns[0] - 0.08, 0.9, ns[1] + 0.12);
      // rug, shelf with toys, toy box, poster, ball
      const rug = add(new THREE.CircleGeometry(1, 40), std({map: rugTex(), roughness: 1}), 0.6, 0.012, 0.4, -Math.PI / 2); rug.scale.set(1.3, 0.85, 1); rug.castShadow = false;
      add(new THREE.BoxGeometry(1.2, 0.05, 0.28), pine, 1.6, 1.55, -D / 2 + 0.16); add(new THREE.BoxGeometry(1.2, 0.05, 0.28), pine, 1.6, 1.15, -D / 2 + 0.16);
      const cols = ['#e0453a', '#f2c230', '#3a5fe0', '#3aa592', '#c86ad8'], r2 = R(3);
      for (let k = 0; k < 5; k++) add(new RoundedBoxGeometry(0.16, 0.16, 0.16, 2, 0.03), std({color: cols[k], roughness: 0.4}), 1.15 + k * 0.22, 1.66 + (k % 2) * 0.0, -D / 2 + 0.17, 0, r2() * 0.6, 0);
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 12), std({color: '#3aa592'}), 1.3, 1.33, -D / 2 + 0.17); add(new THREE.ConeGeometry(0.08, 0.16, 12), std({color: '#e0453a'}), 1.3, 1.56, -D / 2 + 0.17);
      add(new THREE.SphereGeometry(0.12, 18, 12), std({color: '#a9c8f5', roughness: 0.6}), 1.95, 1.3, -D / 2 + 0.17);   // globe
      add(new RoundedBoxGeometry(0.9, 0.5, 0.55, 2, 0.04), std({color: '#e0453a', roughness: 0.5}), 1.9, 0.25, 1.6); add(new THREE.BoxGeometry(0.92, 0.05, 0.57), std({color: '#f2c230'}), 1.9, 0.52, 1.6);
      add(new THREE.SphereGeometry(0.16, 20, 14), std({color: '#f2c230', roughness: 0.4}), 0.9, 0.16, 1.2);
      const po = add(new THREE.PlaneGeometry(0.6, 0.9), std({map: posterTex(), roughness: 0.7}), -W / 2 + 0.005, 1.7, 0.6, 0, Math.PI / 2, 0); po.castShadow = false;
      // a second small bed for the narrator (big brother) along the right wall
      add(new RoundedBoxGeometry(2.0, 0.3, 1.0, 2, 0.04), pine, 1.5, 0.2, 0.9 + 0.0); add(new RoundedBoxGeometry(1.9, 0.18, 0.94, 3, 0.06), std({color: '#f6f6f2', roughness: 0.9}), 1.5, 0.52, 0.9);
      add(new RoundedBoxGeometry(1.5, 0.12, 1.0, 3, 0.05), std({map: quiltTex('#3a7bd5', '#6fa3e8'), roughness: 0.95}), 1.25, 0.65, 0.9); add(new RoundedBoxGeometry(0.1, 0.8, 1.06, 2, 0.04), pine, 2.55, 0.5, 0.9);
    } else if (r.kind === 'parents') {
      const b = ROOM.dbed, bw = b.x1 - b.x0, bd = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      add(new RoundedBoxGeometry(bw, 0.3, bd, 2, 0.04), pine, cx, 0.2, cz); add(new RoundedBoxGeometry(bw + 0.1, 1.1, 0.12, 2, 0.05), pine, cx, 0.65, b.z0 - 0.02);
      add(new RoundedBoxGeometry(bw - 0.1, 0.2, bd - 0.08, 3, 0.06), std({color: '#f6f6f2', roughness: 0.9}), cx, b.top - 0.1, cz);
      for (const s of [-1, 1]) add(new RoundedBoxGeometry(0.75, 0.14, 0.4, 3, 0.06), std({color: '#ffffff', roughness: 0.95}), cx + s * 0.6, b.top + 0.04, b.z0 + 0.3);
      for (const s of [-1, 1]) { add(new RoundedBoxGeometry(0.5, 0.55, 0.45, 2, 0.03), pine, cx + s * 1.65, 0.275, b.z0 + 0.25);
        add(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 12), std({color: '#d8d2c4'}), cx + s * 1.65, 0.7, b.z0 + 0.25); add(new THREE.CylinderGeometry(0.1, 0.15, 0.18, 18, 1, true), std({color: '#f4ecd8', side: THREE.DoubleSide}), cx + s * 1.65, 0.93, b.z0 + 0.25); }
      add(new RoundedBoxGeometry(1.3, 2.2, 0.6, 2, 0.04), pine, 2.0, 1.1, 1.7); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.2, 0.04), std({color: '#c9a24e', metalness: 0.6}), 2.0 + s * 0.08, 1.2, 1.39);
      for (let k = 0; k < 3; k++) { const fm = add(new THREE.PlaneGeometry(0.34, 0.42), std({map: frameTex(20 + k)}), -W / 2 + 0.01, 1.6 + (k % 2) * 0.25, -0.2 + k * 0.55, 0, Math.PI / 2, 0); fm.castShadow = false;
        add(new THREE.BoxGeometry(0.02, 0.48, 0.4), std({color: '#3a2a20'}), -W / 2 + 0.005, 1.6 + (k % 2) * 0.25, -0.2 + k * 0.55); }
      const rug = add(new THREE.PlaneGeometry(3.2, 1.2), std({color: '#8a4a5a', roughness: 1}), 0, 0.012, 1.0, -Math.PI / 2); rug.castShadow = false;
    } else {   // kitchen: counter + sink under the window, upper cabinets, fridge, table with 4 chairs, breakfast things, pendant lamp
      const cab = std({color: '#7fb3a8', roughness: 0.5}), cabD = std({color: '#6aa095', roughness: 0.5}), top = std({color: '#ece6da', roughness: 0.35}), steel = std({color: '#c9ced6', metalness: 0.6, roughness: 0.25});
      const bz = -D / 2;
      add(new THREE.BoxGeometry(4.6, 0.86, 0.62), cab, -0.25, 0.43, bz + 0.32); add(new THREE.BoxGeometry(4.7, 0.05, 0.68), top, -0.25, 0.885, bz + 0.34);
      for (let k = 0; k < 7; k++) { add(new THREE.BoxGeometry(0.6, 0.74, 0.02), cabD, -2.2 + k * 0.65, 0.43, bz + 0.64); add(new THREE.BoxGeometry(0.16, 0.03, 0.03), steel, -2.2 + k * 0.65, 0.72, bz + 0.66); }
      add(new THREE.BoxGeometry(0.8, 0.04, 0.45), steel, w.x, 0.9, bz + 0.34); add(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 8), steel, w.x, 1.06, bz + 0.12); add(new THREE.BoxGeometry(0.04, 0.03, 0.22), steel, w.x, 1.22, bz + 0.22);
      add(new THREE.BoxGeometry(2.0, 0.75, 0.36), cab, 1.25, 2.05, bz + 0.18); for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(0.62, 0.68, 0.02), cabD, 0.6 + k * 0.66, 2.05, bz + 0.37);
      add(new THREE.BoxGeometry(1.3, 0.75, 0.36), cab, -2.0, 2.05, bz + 0.18);
      add(new RoundedBoxGeometry(0.85, 1.95, 0.72, 2, 0.05), std({color: '#f4f4f2', roughness: 0.3}), 2.15, 0.975, bz + 0.42); add(new THREE.BoxGeometry(0.04, 0.5, 0.04), steel, 1.8, 1.3, bz + 0.8);
      add(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 16), std({color: '#d0342c', roughness: 0.4}), 0.6, 1.0, bz + 0.3);   // kettle
      add(new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std({color: '#f4f1ea'}), -1.6, 1.06, bz + 0.3); for (const [fx, fc] of [[-1.66, '#f2c230'], [-1.55, '#e0453a'], [-1.6, '#7bbf4a']] as [number, string][]) add(new THREE.SphereGeometry(0.07, 10, 8), std({color: fc}), fx, 1.0, bz + 0.3);
      const T = ROOM.table, wood = std({color: '#b98a55', roughness: 0.55});
      add(new RoundedBoxGeometry(1.75, 0.06, 1.1, 2, 0.02), wood, T.x, T.top - 0.03, T.z); for (const [lx, lz] of [[-0.78, -0.45], [0.78, -0.45], [-0.78, 0.45], [0.78, 0.45]]) add(new THREE.BoxGeometry(0.07, T.top - 0.06, 0.07), wood, T.x + lx, (T.top - 0.06) / 2, T.z + lz);
      add(new THREE.PlaneGeometry(1.4, 0.75), std({color: '#d9c7a8', roughness: 0.95}), T.x, T.top + 0.002, T.z, -Math.PI / 2);   // table runner
      for (const [, [sx, sz, sry]] of Object.entries(ROOM.seats)) {
        const ch = new THREE.Group(); ch.position.set(sx, 0, sz); ch.rotation.y = sry; g.add(ch);
        add(new RoundedBoxGeometry(0.46, 0.05, 0.44, 2, 0.02), wood, 0, ROOM.seat - 0.03, 0, 0, 0, 0, ch);
        for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) add(new THREE.BoxGeometry(0.04, ROOM.seat - 0.05, 0.04), wood, lx, (ROOM.seat - 0.05) / 2, lz, 0, 0, 0, ch);
        add(new RoundedBoxGeometry(0.46, 0.5, 0.05, 2, 0.02), wood, 0, ROOM.seat + 0.28, -0.21, 0, 0, 0, ch);
        // place setting towards the table
        const px = T.x + (sx - T.x) * 0.55, pz = T.z + (sz - T.z) * 0.55;
        add(new THREE.CylinderGeometry(0.15, 0.12, 0.015, 24), std({color: '#ffffff', roughness: 0.3}), px, T.top + 0.008, pz);
        add(new THREE.CylinderGeometry(0.09, 0.06, 0.07, 20, 1, true), std({color: '#4f8fd8', roughness: 0.3, side: THREE.DoubleSide}), px, T.top + 0.05, pz);
        add(new THREE.CylinderGeometry(0.085, 0.085, 0.01, 20), std({color: '#f2e3c0'}), px, T.top + 0.07, pz);
        add(new THREE.BoxGeometry(0.02, 0.01, 0.18), steel, px + 0.18, T.top + 0.01, pz); }
      add(new THREE.BoxGeometry(0.2, 0.32, 0.08), std({color: '#f2a32a', roughness: 0.5}), T.x - 0.62, T.top + 0.16, T.z + 0.1);   // cereal box
      add(new THREE.BoxGeometry(0.1, 0.22, 0.1), std({color: '#f4f6fa', roughness: 0.4}), T.x + 0.6, T.top + 0.11, T.z + 0.15); add(new THREE.ConeGeometry(0.075, 0.06, 4), std({color: '#4f8fd8'}), T.x + 0.6, T.top + 0.25, T.z + 0.15, 0, Math.PI / 4, 0);
      add(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 12), std({color: '#f2a030', roughness: 0.2}), T.x + 0.45, T.top + 0.06, T.z - 0.2);
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.4, 6), std({color: '#30343c'}), T.x, ROOM.H - 0.2, T.z);   // pendant cord
      const rug = add(new THREE.PlaneGeometry(2.6, 2.0), std({color: '#c9a46a', roughness: 1}), T.x, 0.012, T.z, -Math.PI / 2); rug.castShadow = false;
    }
    // ---- spaces agent: lived-in set dressing (roomprops.tsx)
    const RX = {add, std, g, W, D, H, win: w, seats: ROOM.seats, seat: ROOM.seat, table: ROOM.table};
    if (kids) kidsRoomProps(RX); else if (r.kind === 'kitchen') kitchenProps(RX);
    // outside: tiny night street behind the window (-z)
    const out = new THREE.Group(); out.position.set(0, 0, -D / 2 - 0.2); g.add(out);
    add(new THREE.PlaneGeometry(60, 30), std({color: '#2f4a2c', roughness: 1}), 0, -0.6, -15, -Math.PI / 2, 0, 0, out);
    add(new THREE.PlaneGeometry(60, 6), std({color: '#2b2d33', roughness: 0.9}), 0, -0.58, -11, -Math.PI / 2, 0, 0, out);
    const pick = std({color: '#d8d8d0'}); for (let x = -8; x <= 8; x += 0.4) add(new THREE.BoxGeometry(0.08, 0.8, 0.04), pick, x, -0.2, -4, 0, 0, 0, out);
    add(new THREE.BoxGeometry(16.2, 0.06, 0.03), pick, 0, 0.0, -4.03, 0, 0, 0, out);
    const r3 = R(9);
    for (const [hx, hw, col] of [[-6, 7, '#c86a5a'], [3.5, 8, '#7f9fc8'], [12, 6, '#d8c890']] as [number, number, string][]) {
      add(new THREE.BoxGeometry(hw, 3.2, 6), std({color: col, roughness: 0.8}), hx, 1.0, -18, 0, 0, 0, out);
      const roof = add(new THREE.ConeGeometry(hw * 0.75, 2.2, 4), std({color: '#4a3a40', roughness: 0.8}), hx, 3.7, -18, 0, Math.PI / 4, 0, out); roof.scale.set(1, 1, 0.6);
      for (let k = 0; k < 3; k++) { const lit = r3() > 0.35; add(new THREE.BoxGeometry(0.9, 0.9, 0.05), std({color: lit ? '#ffcf80' : '#1d2433', emissive: lit ? '#ffb050' : '#000000', emissiveIntensity: lit ? 1.4 : 0}), hx - hw / 3 + k * hw / 3, 1.2, -14.97, 0, 0, 0, out); }
    }
    for (const [tx, tz] of [[-2.5, -7], [7.5, -8]]) { add(new THREE.CylinderGeometry(0.15, 0.2, 2.2, 8), std({color: '#4a3324'}), tx, 0.5, tz, 0, 0, 0, out);
      add(new THREE.IcosahedronGeometry(1.4, 1), std({color: '#2f5a30', flatShading: true, roughness: 0.9}), tx, 2.4, tz, 0, 0, 0, out); }
    outsideProps(RX, out);   // spaces agent
    add(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 8), std({color: '#30343c'}), 1.2, 1.2, -9, 0, 0, 0, out);
    add(new THREE.SphereGeometry(0.22, 14, 10), std({color: '#fff1d0', emissive: '#ffd79a', emissiveIntensity: 3}), 1.2, 3.05, -9, 0, 0, 0, out);
    const streetLamp = new THREE.PointLight('#ffcf88', 14, 12, 1.6); streetLamp.position.set(1.2, 2.8, -9); out.add(streetLamp);
    // practicals: bedside lamp (warm) + window cold fill
    if (r.kind === 'kitchen') { lampShade = std({color: '#f4e3b8', emissive: '#ffcf80', emissiveIntensity: 0, roughness: 0.6, side: THREE.DoubleSide});
      add(new THREE.ConeGeometry(0.24, 0.2, 24, 1, true), lampShade, ROOM.table.x, ROOM.H - 0.45, ROOM.table.z); }
    const lampL = new THREE.PointLight('#ffc27a', 0, r.kind === 'kitchen' ? 7 : 6, 1.5);
    if (r.kind === 'kitchen') lampL.position.set(ROOM.table.x, ROOM.H - 0.6, ROOM.table.z); else lampL.position.set(ROOM.clockP[0] + 0.07, 1.0, -0.6); lampL.castShadow = true; lampL.shadow.bias = -0.002; g.add(lampL);
    const coldL = new THREE.SpotLight('#9dbcff', 90, 11, 0.7, 0.7, 1.2); coldL.position.set(w.x - 0.3, 2.9, -D / 2 - 1.2); coldL.target.position.set(w.x + 0.3, 0.4, 0.6); coldL.castShadow = true; coldL.shadow.bias = -0.002; coldL.shadow.mapSize.set(1024, 1024);
    const fillL = new THREE.PointLight('#8095d6', 16, 10, 1.1); fillL.position.set(0.6, 2.5, 1.4); g.add(fillL);
    const nightL = new THREE.PointLight('#ffb46a', 1.4, 3.5, 1.5); nightL.position.set(1.2, 0.35, -1.6); g.add(nightL);
    add(new THREE.SphereGeometry(0.06, 12, 8), std({color: '#fff0c8', emissive: '#ffb46a', emissiveIntensity: 2.5}), 1.2, 0.3, -2.17); g.add(coldL); g.add(coldL.target);
    bell.visible = r.kind === 'kids';
    const glows: THREE.MeshStandardMaterial[] = [];   // every emissive practical (for r.day)
    g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m && (m as any).isMeshStandardMaterial && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0 && !glows.includes(m)) {
      m.userData.ei = m.emissiveIntensity; m.userData.col = m.color.getHex(); glows.push(m); } });
    return {g, glows, lower, curtains, bell, lampL, lampShade, clockMesh, coldL, fillL, nightL, streetLamp};
  }, [r.kind]);
  // per-frame: clock time, lamp, window opening, curtains in the wind, bell swing
  const w = ROOM.win, hh = (w.y1 - w.y0) / 2;
  rig.lower.position.y = w.y0 + hh / 2 + (r.open ?? 0) * (hh - 0.02);
  if (rig.clockMesh && r.time) { const m = rig.clockMesh.material as THREE.MeshBasicMaterial; if (m.userData.t !== r.time) { m.map = clockTex(r.time); m.userData.t = r.time; m.needsUpdate = true; } }
  const night = r.night ?? true;
  rig.coldL.color.set(night ? '#9dbcff' : '#ffe6b8'); rig.coldL.intensity = night ? 90 : 140;
  rig.fillL.color.set(night ? '#8095d6' : '#fff3e4'); rig.fillL.intensity = night ? 16 : 26;
  rig.streetLamp.intensity = night ? 14 : 0; rig.nightL.intensity = night ? 1.4 : 0;
  if (r.fillC) rig.fillL.color.set(r.fillC); if (r.fillI !== undefined) rig.fillL.intensity = r.fillI;
  if (r.nightI !== undefined && night) { rig.nightL.intensity = r.nightI; rig.nightL.distance = 4.5; }
  if (r.coldK !== undefined) rig.coldL.intensity *= r.coldK;
  rig.lampL.castShadow = r.lampShadow ?? true; rig.bell.visible = r.kind === 'kids' && !r.noBell;
  rig.lampL.intensity = 14 * (r.lamp ?? 0); if (rig.lampShade) rig.lampShade.emissiveIntensity = 1.6 * (r.lamp ?? 0);
  if (r.day) {   // full daylight: practicals off, lit windows outside become sky-reflecting glass, sky light through the window
    for (const m of rig.glows) { m.emissiveIntensity = 0; if (m.userData.col === 0xffcf80) m.color.set('#a9c3dc'); }
    rig.streetLamp.intensity = 0; rig.nightL.intensity = 0; rig.lampL.intensity = 0; rig.lampL.castShadow = false;
    rig.coldL.color.set('#eef3ff'); rig.coldL.intensity = 45; rig.coldL.penumbra = 1; rig.coldL.angle = 0.9;
    rig.fillL.color.set('#fff6ec'); rig.fillL.intensity = 14;
    if (rig.lampShade) rig.lampShade.emissiveIntensity = 0;
  }
  const wind = r.wind ?? 0, t = r.windT ?? 0;
  for (const m of rig.curtains) { const pos = m.geometry.attributes.position as THREE.BufferAttribute, b = m.userData.base as Float32Array;
    for (let i = 0; i < pos.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], hang = (0.95 - (y / 1.2 + 0.5)) ;
      const billow = wind * Math.max(0, 1 - (y + 1.0) / 2.2) * (0.35 + 0.18 * Math.sin(t * 2.3 + y * 2.2 + x * 4));
      pos.setXYZ(i, x - m.userData.s * wind * 0.12 * Math.max(0, -y), y, 0.04 * Math.sin(x * 14 + t * 0.8) + billow + hang * 0); }
    pos.needsUpdate = true; m.geometry.computeVertexNormals(); }
  const bs = r.bell ?? 0, bt = r.bellT ?? 0; rig.bell.rotation.set(bs * 0.45 * Math.sin(bt * 9.5), 0, bs * 0.6 * Math.sin(bt * 11 + 0.6));
  return <primitive object={rig.g} position={r.p} />;
};

/** a Roblox character lying on its back, head towards -x. feet = world position of the soles, lift = height of the back above the mattress */
export const Lying: React.FC<{who: RWho; feet: [number, number, number]; expr?: RExpr; look?: number}> = ({who, feet, expr = 'sleep', look = 0}) => {
  const c: RobloxP = {who, p: [0, 0, 0], ry: 0, expr, look};
  return <group position={feet} rotation={[0, 0, Math.PI / 2]}><group rotation={[0, Math.PI / 2, 0]}><Roblox c={c} /></group></group>;
};

/** blanket: a soft quilted slab over a lying character (from x0 to x1 along x, centred on z) */
export const Blanket: React.FC<{x0: number; x1: number; z: number; w: number; y: number; a: string; b: string}> = ({x0, x1, z, w, y, a, b}) => {
  const m = useMemo(() => { const o = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, 0.22, w, 4, 0.1), std({map: quiltTex(a, b), roughness: 0.95})); o.castShadow = o.receiveShadow = true; return o; }, [x0, x1, w, a, b]);
  return <primitive object={m} position={[(x0 + x1) / 2, y, z]} />;
};


/** little music notes floating up from a humming character (sprites, always face the camera). on 0..1, t = seconds */
export const Notes: React.FC<{p: [number, number, number]; t: number; on: number}> = ({p, t, on}) => {
  const mats = useMemo(() => ['\u266A', '\u266B', '\u266A', '\u266B'].map((ch, i) => { const [c, g] = cv(128, 128);
    g.font = '900 104px "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.strokeStyle = '#2a2140'; g.strokeText(ch, 64, 66);
    g.fillStyle = ['#ffd34d', '#ff8fb8', '#8fd8ff', '#b6f08f'][i]; g.fillText(ch, 64, 66);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({map: tx, transparent: true, depthWrite: false}); }), []);
  if (on <= 0.001) return null;
  return <>{mats.map((m, i) => { const life = (t * 0.55 + i / 4) % 1; m.opacity = on * Math.sin(Math.PI * life);
    return <sprite key={i} material={m} position={[p[0] + Math.sin(life * 6 + i * 2) * 0.16 + (i - 1.5) * 0.08, p[1] + life * 0.75, p[2]]} scale={[0.24, 0.24, 0.24]} />; })}</>;
};

/** 2026-11-30 (house light v4): a real DUVET draped over the mattress (replaces the floating quilted slab).
 *  Mattress footprint x0..x1 (head at x0), centre z, width w, mattress top y. The duvet starts at xa (chest), lies on the mattress,
 *  bulges over a lying body (body 0..1, body ends at feetX), hangs down over both sides + the foot end with soft folds,
 *  and has a turned-down white sheet cuff at the top edge. */
export const Duvet: React.FC<{x0: number; x1: number; xa: number; z: number; w: number; top: number; body?: number; feetX?: number; a: string; b: string; seed?: number}> =
  ({x0, x1, xa, z, w, top, body = 0, feetX = x1, a, b, seed = 3}) => {
  const ms = useMemo(() => {
    const hang = 0.34, B = 0.24 * body, W2 = w / 2;
    const surf = (x: number, zl: number) => {   // height of the duvet top over the mattress (no overhang)
      const along = x < feetX ? 1 : Math.max(0, 1 - (x - feetX) / 0.22), s = along * along * (3 - 2 * along);
      const bump = B * Math.exp(-Math.pow(zl / 0.25, 4)) * s * (x < xa + 0.12 ? 0.75 + 0.25 * (x - xa) / 0.12 : 1);
      const wr = 0.012 * Math.sin(x * 11.3 + zl * 6.1 + seed) * Math.sin(zl * 12.7 - x * 3.1) + 0.008 * Math.sin(x * 23 + seed);
      return top + 0.055 + bump + wr; };
    const build = (u0: number, u1: number, lift: number, extraFoot: number, nu: number, nv: number) => {
      const g = new THREE.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
      const L = (u1 - u0) + extraFoot * hang, Wt = w + 2 * hang;
      for (let i = 0; i < P.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        let x = u0 + u * L, zl = (v - 0.5) * Wt;
        const dx = Math.max(0, x - x1), dz = Math.max(0, Math.abs(zl) - W2), d = Math.hypot(dx, dz);
        let y: number;
        if (d <= 1e-6) y = surf(x, zl) + lift;
        else {   // over the edge: roll over the mattress edge (r 0.06) then hang down with folds
          const ex = Math.min(x, x1), ez = Math.sign(zl) * Math.min(Math.abs(zl), W2), y0 = surf(ex, ez) + lift, r = 0.06;
          const fold = 0.025 * Math.sin((ex * 9 + ez * 9) + seed) + 0.012 * Math.sin(ex * 21);
          const k = Math.min(d, r * Math.PI / 2), out = r * Math.sin(k / r), down = r * (1 - Math.cos(k / r)) + Math.max(0, d - r * Math.PI / 2);
          const nx = dx / d, nz = (dz / d) * Math.sign(zl), o2 = out + (d > r ? fold * Math.min(1, (d - r) / 0.12) : 0) + 0.015 * Math.min(1, d / 0.3);
          x = ex + nx * o2; zl = ez + nz * o2; y = y0 - down; }
        P.setXYZ(i, x, y, z + zl); uv.setXY(i, u * L * 1.2, v * Wt * 1.2); }
      g.computeVertexNormals(); return g; };
    const qt = quiltTex(a, b); qt.wrapS = qt.wrapT = THREE.RepeatWrapping;
    const duvet = new THREE.Mesh(build(xa, x1, 0, 1, 70, 48), new THREE.MeshStandardMaterial({map: qt, roughness: 0.93, side: THREE.DoubleSide}));
    const cuff = new THREE.Mesh(build(xa - 0.02, xa + 0.2, 0.022, 0, 10, 48), new THREE.MeshStandardMaterial({color: '#f6f3ec', roughness: 0.9, side: THREE.DoubleSide}));
    for (const m of [duvet, cuff]) { m.castShadow = true; m.receiveShadow = true; }
    return [duvet, cuff];
  }, [x0, x1, xa, z, w, top, body, feetX, a, b, seed]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
};
