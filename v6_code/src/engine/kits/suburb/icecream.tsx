// ENGINE kit suburb/icecream (2026-11-29): the ice-cream truck for "The Ice Cream Truck" story (Teaching video 4).
// Roblox-style step van: rounded cab, white box with pastel stripes, serving window + awning, giant cone on the roof, horn speaker,
// big round headlights that read like eyes, rear freezer doors that open (doors 0..1), frosty interior with blue light and ice blocks,
// faceless driver. Truck faces +x (front at +x). Length ~6.4 m, height ~3.6 m.
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three-stdlib';

const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const FONT = '"Archivo Black", Impact, sans-serif';

function sideTex() {   // side panel art: stripes + name + menu pictures (2048 x 1024 = 4.4 m x 2.2 m)
  const [c, g] = cv(2048, 1024);
  g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, 2048, 1024);
  const stripes = ['#f4a6c0', '#ffffff', '#9fe0d0', '#ffffff', '#f4a6c0'];
  stripes.forEach((s, i) => { g.fillStyle = s; g.fillRect(0, 780 + i * 34, 2048, 34); });
  g.fillStyle = '#e0607e'; g.fillRect(0, 0, 2048, 70);
  for (let x = 0; x < 2048; x += 90) { g.fillStyle = '#f7f4ee'; g.beginPath(); g.arc(x + 45, 70, 45, 0, Math.PI); g.fill(); }   // scalloped trim
  g.fillStyle = '#e0607e'; g.font = `900 150px ${FONT}`; g.textAlign = 'center'; g.fillText('MR. FROSTY', 1024, 300);
  g.fillStyle = '#3aa592'; g.font = `900 70px ${FONT}`; g.fillText('ICE CREAM  ·  SINCE 1966', 1024, 400);
  // menu tiles
  const items = [['#f4a6c0', 'CONE'], ['#8fd1f0', 'POP'], ['#f2c64c', 'SUNDAE'], ['#a6e08f', 'MINT']];
  items.forEach(([col, name], i) => { const x = 280 + i * 380, y = 470;
    g.fillStyle = '#ffffff'; g.fillRect(x - 150, y, 300, 260); g.strokeStyle = '#e0607e'; g.lineWidth = 10; g.strokeRect(x - 150, y, 300, 260);
    g.fillStyle = col; g.beginPath(); g.arc(x, y + 100, 60, 0, 7); g.fill(); g.fillStyle = '#d9a45b'; g.beginPath(); g.moveTo(x - 55, y + 120); g.lineTo(x + 55, y + 120); g.lineTo(x, y + 220); g.fill();
    g.fillStyle = '#3a2a2a'; g.font = `900 38px ${FONT}`; g.fillText(name, x, y + 250); });
  return tex(c);
}
function frostTex() {
  const [c, g] = cv(256, 256);
  g.fillStyle = '#cfe8f6'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.6})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 1 + Math.random() * 2); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function rearTex() {   // rear doors: 'CAUTION CHILDREN' + cone decal + stripes (1024 x 1024 = both doors)
  const [c, g] = cv(1024, 1024);
  g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, 1024, 1024);
  ['#f4a6c0', '#ffffff', '#9fe0d0', '#ffffff', '#f4a6c0'].forEach((col, i) => { g.fillStyle = col; g.fillRect(0, 760 + i * 32, 1024, 32); });
  g.fillStyle = '#f2c230'; g.fillRect(70, 70, 884, 170); g.strokeStyle = '#1d1d1d'; g.lineWidth = 14; g.strokeRect(70, 70, 884, 170);
  g.fillStyle = '#1d1d1d'; g.font = `900 92px ${FONT}`; g.textAlign = 'center'; g.fillText('CAUTION', 512, 150); g.font = `900 56px ${FONT}`; g.fillText('WATCH FOR CHILDREN', 512, 218);
  g.fillStyle = '#f4a6c0'; g.beginPath(); g.arc(512, 420, 110, 0, 7); g.fill(); g.fillStyle = '#9fe0d0'; g.beginPath(); g.arc(440, 470, 70, 0, 7); g.fill(); g.beginPath(); g.arc(584, 470, 70, 0, 7); g.fill();
  g.fillStyle = '#d9a45b'; g.beginPath(); g.moveTo(400, 500); g.lineTo(624, 500); g.lineTo(512, 720); g.fill();
  g.strokeStyle = '#b07f3c'; g.lineWidth = 6; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(512 + k * 32, 500); g.lineTo(512 + k * 32 + (k > 0 ? -60 : 60), 640); g.stroke(); }
  g.fillStyle = '#3a2a2a'; g.font = `900 40px ${FONT}`; g.fillText('MR. FROSTY', 512, 990);
  g.fillStyle = '#c8c8c2'; g.fillRect(508, 0, 8, 1024);   // seam between the doors
  return tex(c);
}
function plateTex() { const [c, g] = cv(256, 128); g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#2a4a8a'; g.lineWidth = 8; g.strokeRect(4, 4, 248, 120);
  g.fillStyle = '#2a4a8a'; g.font = `900 22px ${FONT}`; g.textAlign = 'center'; g.fillText('SUNNY HILLS', 128, 34); g.fillStyle = '#1d1d1d'; g.font = `900 52px ${FONT}`; g.fillText('FRZ 666', 128, 98); return tex(c); }
function signTex() { const [c, g] = cv(1024, 256); g.fillStyle = '#e0607e'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#fff6f8'; g.fillRect(14, 14, 996, 228);
  g.fillStyle = '#e0607e'; g.font = `900 150px ${FONT}`; g.textAlign = 'center'; g.fillText('ICE CREAM', 512, 185); return tex(c); }
function ventTex() { const [c, g] = cv(128, 128); g.fillStyle = '#b8bcc2'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#3a3e44'; for (let y = 10; y < 128; y += 16) g.fillRect(10, y, 108, 7); const t = tex(c); return t; }

export type TruckP = {p: [number, number, number]; ry: number; doors?: number; lights?: number; wheelRot?: number; driver?: boolean; inner?: number};

export const IceCreamTruck: React.FC<{t: TruckP}> = ({t}) => {
  const rig = useMemo(() => {
    const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, parent: THREE.Object3D = g) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({roughness: 0.45, metalness: 0.05, ...o});
    const white = std({color: '#f7f4ee'}), pink = std({color: '#e0607e'}), mint = std({color: '#3aa592'}), chrome = std({color: '#d8dce2', roughness: 0.2, metalness: 0.85});
    const dark = std({color: '#22252b', roughness: 0.6}), glass = std({color: '#1c2a38', roughness: 0.05, metalness: 0.3}), tyre = std({color: '#18181b', roughness: 0.85});
    const art = std({map: sideTex(), roughness: 0.4});
    // box body (rear) x -3.2..1.2, cab x 1.2..3.2
    // hollow box so the open rear doors show the freezer: roof, floor, front wall, side walls, rear posts
    add(new RoundedBoxGeometry(4.4, 0.16, 2.3, 3, 0.07), white, -1.0, 3.02, 0);
    add(new THREE.BoxGeometry(4.4, 0.16, 2.3), white, -1.0, 0.88, 0);
    add(new THREE.BoxGeometry(0.14, 2.3, 2.3), white, 1.13, 1.95, 0);
    for (const s of [-1, 1]) { add(new RoundedBoxGeometry(4.4, 2.3, 0.1, 3, 0.04), white, -1.0, 1.95, s * 1.1); add(new THREE.BoxGeometry(0.12, 2.3, 0.12), white, -3.16, 1.95, s * 1.1); }
    for (const s of [-1, 1]) { const panel = add(new THREE.PlaneGeometry(4.36, 2.18), art, -1.0, 1.95, s * 1.152, 0, s < 0 ? Math.PI : 0); panel.castShadow = false; }
    add(new RoundedBoxGeometry(2.1, 1.5, 2.2, 4, 0.35), white, 2.15, 1.55, 0);   // cab lower
    add(new RoundedBoxGeometry(1.5, 1.0, 2.1, 4, 0.3), white, 1.85, 2.6, 0);    // cab upper
    add(new THREE.BoxGeometry(0.06, 0.8, 1.8), glass, 2.62, 2.6, 0, 0, 0, -0.25);   // windscreen
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.1, 0.7, 0.04), glass, 1.85, 2.62, s * 1.06);   // side windows
    add(new RoundedBoxGeometry(0.3, 0.5, 2.3, 3, 0.1), chrome, 3.22, 0.95, 0);   // bumper
    add(new RoundedBoxGeometry(0.25, 0.45, 2.36, 3, 0.1), chrome, -3.28, 0.95, 0);
    add(new THREE.BoxGeometry(0.06, 0.55, 1.2), std({color: '#9aa0a8', roughness: 0.3, metalness: 0.7}), 3.21, 1.55, 0);   // grille
    // headlights = eyes (lights 0..1 emissive)
    const eyeMat = new THREE.MeshStandardMaterial({color: '#fff6d6', emissive: '#fff1b8', emissiveIntensity: 0, roughness: 0.15});
    for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 28), chrome, 3.2, 1.7, s * 0.78, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 28), eyeMat, 3.24, 1.7, s * 0.78, 0, 0, Math.PI / 2); }
    // wheels
    const wheels: THREE.Object3D[] = [];
    for (const x of [-2.2, 2.2]) for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(x, 0.5, s * 1.05); g.add(w); wheels.push(w);
      add(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 24), tyre, 0, 0, 0, Math.PI / 2, 0, 0, w); add(new THREE.CylinderGeometry(0.26, 0.26, 0.38, 16), chrome, 0, 0, 0, Math.PI / 2, 0, 0, w);
      add(new THREE.BoxGeometry(0.2, 0.06, 0.4), dark, 0.0, 0.0, 0.0, 0, 0, 0, w); }
    for (const x of [-2.2, 2.2]) add(new RoundedBoxGeometry(1.3, 0.25, 2.36, 3, 0.1), pink, x, 1.05, 0);   // fenders
    // serving window + awning on the kerb side (-z)
    add(new THREE.BoxGeometry(1.8, 0.9, 0.05), dark, -1.0, 2.15, -1.16);
    add(new THREE.BoxGeometry(2.1, 0.08, 0.7), pink, -1.0, 2.75, -1.45, -0.35);
    add(new THREE.BoxGeometry(1.9, 0.1, 0.35), chrome, -1.0, 1.66, -1.3);
    // roof: giant cone + horn speaker
    add(new THREE.ConeGeometry(0.42, 1.3, 20), std({color: '#d9a45b', roughness: 0.6}), -1.6, 3.9, 0, Math.PI);
    add(new THREE.SphereGeometry(0.5, 24, 16), std({color: '#f4a6c0', roughness: 0.5}), -1.6, 4.5, 0);
    add(new THREE.SphereGeometry(0.12, 12, 8), std({color: '#d0342c'}), -1.6, 5.0, 0);
    add(new THREE.CylinderGeometry(0.22, 0.06, 0.55, 16), chrome, 0.3, 3.35, 0.5, 0, 0, -Math.PI / 2);
    add(new THREE.CylinderGeometry(0.22, 0.06, 0.55, 16), chrome, 0.3, 3.35, -0.5, 0, 0, -Math.PI / 2);
    add(new THREE.BoxGeometry(0.2, 0.3, 0.2), dark, 0.0, 3.2, 0);
    // rear freezer doors (hinged at the sides of the back face x = -3.2)
    const doors: THREE.Group[] = [];
    for (const s of [-1, 1]) { const h = new THREE.Group(); h.position.set(-3.21, 1.95, s * 1.1); g.add(h); doors.push(h);
      add(new RoundedBoxGeometry(0.08, 2.1, 1.08, 2, 0.03), white, 0, 0, -s * 0.55, 0, 0, 0, h);
      add(new THREE.BoxGeometry(0.1, 0.12, 0.5), chrome, -0.05, 0, -s * 0.85, 0, 0, 0, h); }
    // interior (visible when doors open): frosty walls, cold light, ice blocks on shelves
    const frost = std({map: frostTex(), roughness: 0.3, color: '#d6ecfa', emissive: '#4a7fb0', emissiveIntensity: 0.25});
    const inner = new THREE.Group(); g.add(inner);
    add(new THREE.BoxGeometry(4.2, 0.04, 2.1), frost, -1.0, 0.98, 0, 0, 0, 0, inner);
    add(new THREE.BoxGeometry(4.2, 0.04, 2.1), frost, -1.0, 2.92, 0, 0, 0, 0, inner);
    add(new THREE.BoxGeometry(0.04, 1.95, 2.1), frost, 1.04, 1.95, 0, 0, 0, 0, inner);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(4.2, 1.95, 0.04), frost, -1.0, 1.95, s * 1.03, 0, 0, 0, inner);
    const ice = new THREE.MeshPhysicalMaterial({color: '#bfe6ff', roughness: 0.15, transmission: 0.55, thickness: 0.6, transparent: true, opacity: 0.75, emissive: '#3a76b0', emissiveIntensity: 0.18});
    for (let i = 0; i < 6; i++) { const x = -2.6 + (i % 3) * 1.2, z = i < 3 ? -0.55 : 0.55; add(new RoundedBoxGeometry(0.7, 1.55, 0.6, 3, 0.08), ice, x, 1.78, z, 0, (i - 2.5) * 0.04, 0, inner); }
    const coldLight = new THREE.PointLight('#8fc8ff', 0, 6, 1.6); coldLight.position.set(-1.6, 2.7, 0); inner.add(coldLight);
    // faceless driver: blocky body + blank head + white cap
    const drv = new THREE.Group(); drv.position.set(1.9, 1.45, 0.45); g.add(drv);
    const skin = std({color: '#d9b8a0', roughness: 0.55});
    add(new RoundedBoxGeometry(0.75, 0.75, 0.42, 3, 0.06), std({color: '#f2f2ee'}), 0, 0.4, 0, 0, 0, 0, drv);
    add(new RoundedBoxGeometry(0.46, 0.5, 0.44, 4, 0.14), skin, 0, 1.05, 0, 0, 0, 0, drv);
    add(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 20), std({color: '#ffffff'}), 0, 1.37, 0, 0, 0, 0, drv);
    add(new THREE.BoxGeometry(0.3, 0.04, 0.2), std({color: '#ffffff'}), 0.18, 1.3, 0, 0, 0, 0, drv);
    add(new THREE.BoxGeometry(0.55, 0.08, 0.06), std({color: '#e0607e'}), 0, 0.62, 0.22, 0, 0, 0, drv);   // bow tie stripe
    // ---- v1.1 details (2026-11-29, Mahdi: 'too simple'): decals, chrome, mirrors, lights, sign, hubs, vent, exhaust, stop arm
    const red = std({color: '#c8282c', emissive: '#ff2a2a', emissiveIntensity: 0.15, roughness: 0.25}), amber = std({color: '#f29a2a', emissive: '#ff9a2a', emissiveIntensity: 0.2, roughness: 0.25});
    // rear door art goes on the door panels (each door shows half the texture)
    const rt = rearTex();
    doors.forEach((h, i) => { const sgn = i === 0 ? -1 : 1, t2 = rt.clone(); t2.needsUpdate = true; t2.repeat.set(0.5, 1); t2.offset.set(sgn < 0 ? 0 : 0.5, 0);
      const pl = add(new THREE.PlaneGeometry(1.06, 2.06), std({map: t2, roughness: 0.4}), -0.045, 0, -sgn * 0.55, 0, -Math.PI / 2, 0, h); pl.castShadow = false;
      add(new THREE.BoxGeometry(0.06, 0.16, 0.16), chrome, -0.06, 0.95, -sgn * 0.95, 0, 0, 0, h); add(new THREE.BoxGeometry(0.06, 0.16, 0.16), chrome, -0.06, -0.95, -sgn * 0.95, 0, 0, 0, h); });   // hinges
    // tail lights, reflectors, licence plate, step
    for (const s of [-1, 1]) { add(new RoundedBoxGeometry(0.08, 0.32, 0.22, 2, 0.04), red, -3.4, 1.15, s * 0.98); add(new RoundedBoxGeometry(0.08, 0.16, 0.22, 2, 0.04), amber, -3.4, 1.4, s * 0.98); }
    const plate = add(new THREE.PlaneGeometry(0.52, 0.26), std({map: plateTex(), roughness: 0.4}), -3.415, 0.95, 0, 0, -Math.PI / 2, 0); plate.castShadow = false;
    add(new THREE.BoxGeometry(0.45, 0.06, 1.4), std({color: '#9aa0a8', roughness: 0.35, metalness: 0.7}), -3.55, 0.62, 0);   // rear step plate
    // roof sign board + marker lights along the roof edge
    const sign = new THREE.Group(); sign.position.set(-0.3, 3.38, 0); g.add(sign);
    add(new THREE.BoxGeometry(1.9, 0.48, 0.08), white, 0, 0, 0, 0, 0, 0, sign);
    for (const s of [-1, 1]) { const f = add(new THREE.PlaneGeometry(1.86, 0.44), std({map: signTex(), roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.05}), 0, 0, s * 0.045, 0, s < 0 ? Math.PI : 0, 0, sign); f.castShadow = false; }
    for (const x of [-1.4, 0, 1.4] as number[]) for (const zz of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.24, 0.06), chrome, x * 0.6, -0.28, zz * 0.02, 0, 0, 0, sign);
    for (const x of [-3.0, -2.0, -1.0, 0.0, 1.0]) for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.06, 10, 8), amber, x, 3.1, s * 1.13);
    // chrome trim strips along the box bottom + top edge
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(4.42, 0.07, 0.03), chrome, -1.0, 0.98, s * 1.17); add(new THREE.BoxGeometry(4.42, 0.05, 0.03), chrome, -1.0, 3.0, s * 1.17); }
    // cab: door seams, handles, stripe, mirrors on arms, roof beacon, hood vents
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.03, 1.9, 0.02), dark, 1.33, 2.0, s * 1.1); add(new THREE.BoxGeometry(0.03, 1.9, 0.02), dark, 2.55, 1.95, s * 1.11);
      add(new THREE.BoxGeometry(0.24, 0.06, 0.06), chrome, 2.3, 1.95, s * 1.13);
      add(new THREE.BoxGeometry(2.1, 0.14, 0.02), pink, 2.15, 1.25, s * 1.11); add(new THREE.BoxGeometry(2.1, 0.06, 0.02), std({color: '#9fe0d0'}), 2.15, 1.12, s * 1.11);
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), chrome, 2.65, 2.45, s * 1.3, Math.PI / 2, 0, 0);
      add(new RoundedBoxGeometry(0.1, 0.42, 0.22, 2, 0.04), dark, 2.65, 2.45, s * 1.58);
      add(new THREE.BoxGeometry(0.02, 0.36, 0.17), std({color: '#a9c4dc', roughness: 0.05, metalness: 0.9}), 2.71, 2.45, s * 1.58);
    }
    add(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 16), amber, 1.85, 3.18, 0);
    for (const k of [0, 1, 2]) add(new THREE.BoxGeometry(0.02, 0.03, 0.5), dark, 2.9 + k * 0.08, 2.31, 0);
    // big friendly chrome bumper overriders + fog lights
    for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 12), chrome, 3.38, 0.95, s * 0.75); add(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), amber, 3.37, 1.12, s * 0.45, 0, 0, Math.PI / 2); }
    // hubcaps with lug nuts + mud flaps
    const hub = std({color: '#f4a6c0', roughness: 0.3, metalness: 0.2});
    for (const w of wheels) { const side = w.position.z > 0 ? 1 : -1;
      add(new THREE.CylinderGeometry(0.16, 0.16, 0.42, 16), hub, 0, 0, 0, Math.PI / 2, 0, 0, w);
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; add(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 6), chrome, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0, Math.PI / 2, 0, 0, w); }
      if (w.position.x < 0) add(new THREE.BoxGeometry(0.04, 0.45, 0.36), dark, -0.62, -0.18, side * 0.02); }
    // freezer vent + compressor box under the box, exhaust pipe
    for (const s of [-1, 1]) { const v = add(new THREE.PlaneGeometry(0.6, 0.45), std({map: ventTex(), roughness: 0.4, metalness: 0.5}), 0.55, 1.35, s * 1.162, 0, s < 0 ? Math.PI : 0, 0); v.castShadow = false; }
    add(new THREE.BoxGeometry(1.2, 0.35, 1.4), std({color: '#5a5e66', roughness: 0.6}), -1.0, 0.62, 0);
    add(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 10), chrome, -3.2, 0.55, 0.85, 0, 0, Math.PI / 2);
    // fold-out STOP arm on the driver side (+z), folded flat by default
    const stop = new THREE.Group(); stop.position.set(1.0, 2.1, 1.17); g.add(stop);
    const octo = new THREE.CircleGeometry(0.32, 8); const sm = add(octo, std({color: '#c8282c', roughness: 0.4}), -0.34, 0, 0.03, 0, 0, Math.PI / 8, stop); sm.castShadow = false;
    add(new THREE.BoxGeometry(0.3, 0.08, 0.02), std({color: '#ffffff'}), -0.34, 0, 0.045, 0, 0, 0, stop);
    // serving window: sliding glass, counter with cone holder + napkin box, menu card
    const gl = add(new THREE.BoxGeometry(0.9, 0.85, 0.02), std({color: '#bcd8ea', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.45}), -0.55, 2.15, -1.2); gl.castShadow = false;
    add(new THREE.BoxGeometry(0.12, 0.12, 0.2), std({color: '#ffffff'}), -1.6, 1.78, -1.32);
    for (const k of [0, 1, 2]) add(new THREE.ConeGeometry(0.05, 0.18, 10), std({color: '#d9a45b', roughness: 0.6}), -1.2 + k * 0.13, 1.82, -1.33, Math.PI);
    // headlight beams (spot lights aimed forward), only when lights > 0
    const beams: THREE.SpotLight[] = [];
    for (const s of [-1, 1]) { const sp = new THREE.SpotLight('#fff1c8', 0, 30, 0.42, 0.6, 1.2); sp.position.set(3.3, 1.7, s * 0.78); sp.target.position.set(12, 0.2, s * 0.9); g.add(sp); g.add(sp.target); beams.push(sp); }
    return {g, doors, wheels, eyeMat, beams, coldLight, inner, drv};
  }, []);
  const d = t.doors ?? 0, L = t.lights ?? 0;
  rig.doors[0].rotation.y = d * 1.9; rig.doors[1].rotation.y = -d * 1.9;
  for (const w of rig.wheels) w.rotation.z = -(t.wheelRot ?? 0);
  rig.eyeMat.emissiveIntensity = 2.2 * L; for (const b of rig.beams) b.intensity = 60 * L;
  rig.coldLight.intensity = 6 * (t.inner ?? d); rig.drv.visible = t.driver ?? true;
  return <primitive object={rig.g} position={t.p} rotation={[0, t.ry, 0]} />;
};

/** gate solid for a truck facing +x (ry 0) or -x (ry PI) */
export const truckSolid = (p: [number, number, number], name = 'ice cream truck'): [number, number, number, number, number, number, string] =>
  [p[0] - 3.35, p[0] + 3.35, 0, 3.3, p[2] - 1.2, p[2] + 1.2, name];
