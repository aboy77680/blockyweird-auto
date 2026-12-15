// Blocky R6-style avatar builder: classic rounded-cylinder head (or block head) with a face decal, 2x2x1 torso,
// 1x2x1 arms and legs, patterned clothing (plaid, hoodie, jacket, stripes, jeans...), layered hair meshes,
// hats and accessories, and a soft contact shadow under the feet.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, mesh, canvasTex, rng, pick, hash, fabric, shade, blob } from './util.js';
import { faceMaterial, faceParts, FW, FH } from './faces.js';

const HEAD_R = .62, HEAD_H = 1.2;
function roundedCylinder(r, h, cr, seg = 40) {
  const pts = []; const hh = h / 2;
  pts.push(new THREE.Vector2(0, -hh));
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(r - cr + Math.cos(a) * cr, -hh + cr + Math.sin(a) * cr)); }
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(r - cr + Math.cos(a) * cr, hh - cr + Math.sin(a) * cr)); }
  pts.push(new THREE.Vector2(0, hh));
  const g = new THREE.LatheGeometry(pts, seg); g.computeVertexNormals(); return g;
}
const GEO = {
  head: roundedCylinder(HEAD_R, HEAD_H, .27),
  headBlock: new RoundedBoxGeometry(1.3, 1.24, 1.3, 4, .26),
  face: new THREE.CylinderGeometry(HEAD_R + .006, HEAD_R + .006, .72, 32, 1, true, -0.9, 1.8),
  faceBlock: new THREE.PlaneGeometry(1.14, .72),
  torso: new RoundedBoxGeometry(2, 2, 1, 3, .1),
  decal: new THREE.PlaneGeometry(1.94, 1.94),
  limb: new RoundedBoxGeometry(1, 2, 1, 3, .11),
  sleeveShort: new RoundedBoxGeometry(1.04, .8, 1.04, 2, .11),
  shoe: new RoundedBoxGeometry(1.04, .36, 1.16, 2, .12),
  sole: new RoundedBoxGeometry(1.06, .14, 1.2, 2, .06),
  hand: new RoundedBoxGeometry(1.02, .5, 1.02, 2, .14),
};
const rb = (w, h, d, r, mat, seg = 2) => mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)), mat);

// ---------- front decals (details printed on the shirt front)
const decalCache = {};
function decalMaterial(design, main, accent, extra = '#ffffff') {
  const key = [design, main, accent, extra].join('|'); if (decalCache[key]) return decalCache[key];
  const [kind, arg] = String(design).split(':');
  const t = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.lineCap = 'round'; const A = accent || '#ffffff';
    switch (kind) {
      case 'stripe': g.fillStyle = A; g.fillRect(0, 96, w, 44); break;
      case 'number': g.fillStyle = A; g.font = "900 150px 'BS Black'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(arg || '7', w / 2, h / 2 + 8); break;
      case 'letter': g.fillStyle = A; g.beginPath(); g.arc(w / 2, h / 2 - 10, 62, 0, 7); g.fill(); g.fillStyle = main; g.font = "900 84px 'BS Black'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((arg || 'A').slice(0, 2), w / 2, h / 2 - 4); break;
      case 'logo': g.fillStyle = A; g.font = "900 54px 'BS Black'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((arg || 'COOL').slice(0, 6), w / 2, 92); break;
      case 'star': g.fillStyle = A; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 30 : 70, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 - 6 + Math.sin(a) * r); } g.fill(); break;
      case 'heart': { g.fillStyle = A; const x = w / 2, y = h / 2; g.beginPath(); g.moveTo(x, y + 60); g.bezierCurveTo(x - 110, y - 10, x - 50, y - 90, x, y - 30); g.bezierCurveTo(x + 50, y - 90, x + 110, y - 10, x, y + 60); g.fill(); break; }
      case 'suit': g.fillStyle = extra; g.beginPath(); g.moveTo(w / 2 - 54, 0); g.lineTo(w / 2, 150); g.lineTo(w / 2 + 54, 0); g.fill(); g.fillStyle = A; g.beginPath(); g.moveTo(w / 2 - 14, 14); g.lineTo(w / 2 + 14, 14); g.lineTo(w / 2 + 20, 120); g.lineTo(w / 2, 150); g.lineTo(w / 2 - 20, 120); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2 - 54, 0); g.lineTo(w / 2 - 6, 150); g.moveTo(w / 2 + 54, 0); g.lineTo(w / 2 + 6, 150); g.stroke(); g.fillStyle = 'rgba(0,0,0,.4)'; for (const yy of [180, 220]) { g.beginPath(); g.arc(w / 2, yy, 7, 0, 7); g.fill(); } break;
      case 'hoodie': g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.roundRect(52, 150, 152, 78, 22); g.fill(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 4; g.stroke(); g.strokeStyle = A; g.lineWidth = 7; g.beginPath(); g.moveTo(106, 0); g.lineTo(100, 86); g.moveTo(150, 0); g.lineTo(156, 86); g.stroke(); g.fillStyle = A; for (const xx of [100, 156]) { g.beginPath(); g.arc(xx, 90, 7, 0, 7); g.fill(); } break;
      case 'jacket': g.fillStyle = A; g.fillRect(w / 2 - 44, 0, 88, h); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(w / 2 - 48, 0, 6, h); g.fillRect(w / 2 + 42, 0, 6, h); g.fillStyle = shade(main, -.12); g.beginPath(); g.moveTo(w / 2 - 44, 0); g.lineTo(w / 2 - 80, 0); g.lineTo(w / 2 - 44, 90); g.fill(); g.beginPath(); g.moveTo(w / 2 + 44, 0); g.lineTo(w / 2 + 80, 0); g.lineTo(w / 2 + 44, 90); g.fill(); if (arg) { g.fillStyle = extra; g.font = "900 40px 'BS Black'"; g.textAlign = 'center'; g.fillText(arg.slice(0, 4), w / 2, 120); } break;
      case 'varsity': g.fillStyle = A; g.font = "900 110px 'BS Black'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(arg || 'S', 70, 100); g.fillStyle = 'rgba(0,0,0,.35)'; for (const yy of [60, 110, 160, 210]) { g.beginPath(); g.arc(w / 2, yy, 6, 0, 7); g.fill(); } g.fillStyle = A; g.fillRect(0, h - 22, w, 22); break;
      case 'overalls': g.fillStyle = A; g.fillRect(56, 110, 144, 146); g.fillRect(56, 0, 26, 120); g.fillRect(174, 0, 26, 120); g.fillStyle = '#f4d35e'; for (const xx of [69, 187]) { g.beginPath(); g.arc(xx, 116, 9, 0, 7); g.fill(); } break;
      case 'coat': g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(124, 0, 8, h); g.fillStyle = A; g.beginPath(); g.moveTo(w / 2 - 50, 0); g.lineTo(w / 2, 90); g.lineTo(w / 2 + 50, 0); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; for (const yy of [120, 165, 210]) { g.beginPath(); g.arc(w / 2 + 18, yy, 7, 0, 7); g.fill(); } g.fillStyle = '#2a6fd6'; g.fillRect(150, 130, 50, 8); break;
      case 'police': g.fillStyle = '#f2c230'; g.beginPath(); for (let i = 0; i < 12; i++) { const r = i % 2 ? 16 : 30, a = -Math.PI / 2 + i * Math.PI / 6; g.lineTo(170 + Math.cos(a) * r, 80 + Math.sin(a) * r); } g.fill(); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(124, 0, 8, h); g.fillStyle = '#111'; g.fillRect(0, 210, w, 30); break;
      case 'guard': g.fillStyle = '#111'; g.fillRect(0, 200, w, 34); g.fillStyle = A; g.font = "900 46px 'BS Black'"; g.textAlign = 'center'; g.fillText(arg || 'GUARD', w / 2, 120); break;
      case 'chef': g.fillStyle = 'rgba(0,0,0,.35)'; for (const yy of [60, 120, 180]) for (const xx of [96, 160]) { g.beginPath(); g.arc(xx, yy, 8, 0, 7); g.fill(); } break;
      case 'tie': g.fillStyle = A; g.beginPath(); g.moveTo(w / 2 - 14, 0); g.lineTo(w / 2 + 14, 0); g.lineTo(w / 2 + 22, 150); g.lineTo(w / 2, 180); g.lineTo(w / 2 - 22, 150); g.fill(); break;
      case 'skull': g.fillStyle = A; g.beginPath(); g.arc(w / 2, 110, 56, 0, 7); g.fill(); g.fillRect(w / 2 - 34, 140, 68, 50); g.fillStyle = main; for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 24, 110, 15, 0, 7); g.fill(); } break;
      case 'collar': g.fillStyle = A; g.beginPath(); g.moveTo(w / 2 - 60, 0); g.lineTo(w / 2, 40); g.lineTo(w / 2 + 60, 0); g.lineTo(w / 2 + 40, 0); g.lineTo(w / 2, 22); g.lineTo(w / 2 - 40, 0); g.fill(); break;
      case 'belt': g.fillStyle = '#2a1a10'; g.fillRect(0, 222, w, 26); g.fillStyle = '#d4a017'; g.fillRect(w / 2 - 16, 220, 32, 30); break;
      case 'armor': g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(30, 20, w - 60, 8); g.fillStyle = A; g.beginPath(); g.arc(w / 2, 110, 40, 0, 7); g.fill(); break;
      default: break;
    }
  });
  decalCache[key] = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .05, roughness: .65, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  return decalCache[key];
}
// hair material with soft strand lines
const hairCache = {};
function hairMat(color) {
  if (hairCache[color]) return hairCache[color];
  const t = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const r = rng(hash(color)); for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(0,0,0,${.05 + r() * .12})`; g.lineWidth = 1 + r() * 2; const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - .5) * 18, h); g.stroke(); } }, { repeat: 1 });
  hairCache[color] = new THREE.MeshStandardMaterial({ color, map: t, roughness: .55, metalness: 0 }); return hairCache[color];
}

// ---------- presets (story roles). Any key can be overridden in story.json cast.
export const PRESETS = {
  hero: { skin: '#f5cd30', top: 'hoodie', shirt: '#3a7bd5', accent: '#ffffff', pants: '#2b3a55', legs: 'jeans', hair: 'messy', hairColor: '#5a3a1e', shoes: '#f2f2f2', sole: '#ffffff' },
  kid: { skin: '#f5cd30', top: 'tee', shirt: '#1fbf6a', shirtDesign: 'stripe', accent: '#ffffff', pants: '#2b4fb8', legs: 'jeans', hair: 'messy', hairColor: '#3b2716', shoes: '#e8352e' },
  sister: { skin: '#f5cd30', top: 'tee', shirt: '#ff7eb6', shirtDesign: 'heart', accent: '#ffffff', pants: '#6fa8ff', legs: 'jeans', hair: 'pigtails', hairColor: '#6b3a1e', extras: ['blush'], shoes: '#ffffff' },
  girl: { skin: '#f1c9a5', top: 'tee', shirt: '#ff5fa2', shirtDesign: 'heart', accent: '#ffffff', pants: '#6fa8ff', sleeves: 'short', hair: 'pony', hairColor: '#5a3a1e', extras: ['blush'] },
  boy: { skin: '#c58c5c', top: 'tee', shirt: '#2b7bf0', shirtDesign: 'number:7', accent: '#ffffff', pants: '#1f1f24', sleeves: 'short', hair: 'short', hairColor: '#1b120c' },
  bestfriend: { skin: '#e9b98f', top: 'plaid', shirt: '#c0392b', third: '#1b1b22', accent: '#f2f2f2', pants: '#2b3a55', legs: 'jeans', hair: 'spiky', hairColor: '#f2c94c' },
  bully: { skin: '#f5cd30', top: 'jacket', shirt: '#1f1f24', accent: '#e8352e', pants: '#3a3d44', legs: 'jeans', hair: 'swept', hairColor: '#1b120c', expr: 'smirk' },
  dad: { skin: '#e9b98f', top: 'polo', shirt: '#4a7fbf', pants: '#5b4a3a', hair: 'short', hairColor: '#3b2716', beard: '#3b2716' },
  mom: { skin: '#f1c9a5', top: 'sweater', shirt: '#9b59d0', pants: '#2a2a35', hair: 'bob', hairColor: '#6b3a1e' },
  grandma: { skin: '#f1c9a5', top: 'sweater', shirt: '#c97fb5', pants: '#7d5a8a', bottom: 'skirt', hair: 'bun', hairColor: '#d9d9d9', extras: ['glasses'] },
  grandpa: { skin: '#e9b98f', top: 'sweater', shirt: '#8a7a5a', pants: '#4a4a52', hair: 'bald', extras: ['glasses', 'stache'] },
  teacher: { skin: '#e2b48a', top: 'shirt', shirt: '#f4f4f4', shirtDesign: 'tie', accent: '#1f2b5a', pants: '#2c2c34', hair: 'short', hairColor: '#2e1e12', extras: ['glasses'] },
  principal: { skin: '#e9b98f', top: 'suit', shirt: '#2a2d36', accent: '#7a1414', pants: '#2a2d36', hair: 'bald', extras: ['glasses', 'stache'], shoes: '#111111' },
  mayor: { skin: '#f5cd30', top: 'suit', shirt: '#e2ad1e', accent: '#7a1414', pants: '#1d1d22', hat: 'top', hatColor: '#141418', extras: ['stache'], shoes: '#111111' },
  scientist: { skin: '#f1c9a5', top: 'labcoat', shirt: '#ffffff', accent: '#2a6fd6', pants: '#3a4a6a', hair: 'wild', hairColor: '#e0e0e0', goggles: '#3fd0ff' },
  boss: { skin: '#e9b98f', top: 'suit', shirt: '#2a2d36', accent: '#c0392b', pants: '#2a2d36', hair: 'swept', hairColor: '#222', shoes: '#111111' },
  villain: { skin: '#e9b98f', top: 'suit', shirt: '#f4f4f4', accent: '#151518', extra: '#151518', pants: '#f4f4f4', hair: 'swept', hairColor: '#151518', expr: 'evil' },
  guard: { skin: '#8a5a36', top: 'uniform', shirt: '#1f2328', shirtDesign: 'guard:GUARD', accent: '#ffd23f', pants: '#1f2328', hat: 'helmet', hatColor: '#1f2328', extras: ['shades'], shoes: '#111111' },
  worker: { skin: '#c58c5c', top: 'tee', shirt: '#f28c1c', shirtDesign: 'overalls', accent: '#2b4fb8', pants: '#2b4fb8', sleeves: 'none', hat: 'hard', hatColor: '#f4c20d' },
  chef: { skin: '#f1c9a5', shirt: '#ffffff', shirtDesign: 'chef', pants: '#2c2c34', hat: 'chef', hatColor: '#ffffff', extras: ['stache'] },
  doctor: { skin: '#e9b98f', top: 'labcoat', shirt: '#ffffff', accent: '#9fb3c8', pants: '#3a4a6a', hair: 'short', hairColor: '#3b2716', extras: ['glasses'] },
  nurse: { skin: '#f1c9a5', top: 'tee', shirt: '#5ec2b7', pants: '#5ec2b7', sleeves: 'short', hair: 'pony', hairColor: '#2e1e12' },
  cop: { skin: '#8a5a36', top: 'uniform', shirt: '#24407a', shirtDesign: 'police', pants: '#1c2c52', hat: 'police', hatColor: '#1c2c52', extras: ['shades'] },
  farmer: { skin: '#e9b98f', shirt: '#c0392b', top: 'plaid', third: '#3a1010', shirtDesign: 'overalls', accent: '#3a5fa8', pants: '#3a5fa8', hat: 'cowboy', hatColor: '#c8a04a', beard: '#8a5a2b' },
  gamer: { skin: '#f5cd30', top: 'hoodie', shirt: '#222428', accent: '#ffffff', pants: '#3a3d44', hat: 'beanie', hatColor: '#8e44d6', headphones: '#e8352e' },
  noob: { skin: '#f5cd30', top: 'tee', shirt: '#2a7bd8', pants: '#3cba54', sleeves: 'none', hair: 'bald', legs: 'plain' },
  king: { skin: '#f5cd30', shirt: '#8e1c2a', pants: '#3a1a40', hat: 'crown', hatColor: '#f2c230', cape: '#b3132e', beard: '#d9d9d9' },
  queen: { skin: '#f1c9a5', top: 'dress', shirt: '#5ab3e8', accent: '#f2f6ff', pants: '#5ab3e8', bottom: 'skirt', hair: 'long', hairColor: '#e8e0f0', hat: 'tiara', hatColor: '#d4f4ff' },
  robot: { skin: '#b9c2cc', top: 'tee', shirt: '#8a96a3', shirtDesign: 'armor', accent: '#3fd0ff', pants: '#6b7682', hair: 'bald', antenna: true, expr: 'robot', legs: 'plain' },
  alien: { skin: '#7ddc5a', top: 'tee', shirt: '#5a2a8a', shirtDesign: 'armor', accent: '#ff3bf0', pants: '#3a1a5a', hair: 'bald', antenna: true, expr: 'blank', legs: 'plain' },
  ghost: { skin: '#eef4ff', top: 'tee', shirt: '#eef4ff', pants: '#eef4ff', hair: 'bald', ghost: true, expr: 'blank', legs: 'plain' },
  zombie: { skin: '#8fb56a', top: 'tee', shirt: '#5a6b7a', shirtDesign: 'stripe', accent: '#4a5560', pants: '#3a3d44', legs: 'jeans', hair: 'messy', hairColor: '#2a2a20', expr: 'empty', extras: ['scar'] },
  pirate: { skin: '#e9b98f', top: 'shirt', shirt: '#f4ead2', shirtDesign: 'belt', pants: '#3a2a1a', hat: 'pirate', hatColor: '#151518', beard: '#2a1a0e' },
  knight: { skin: '#f5cd30', top: 'tee', shirt: '#9aa4b0', shirtDesign: 'armor', accent: '#c0392b', pants: '#6b7682', hat: 'helmet', hatColor: '#9aa4b0', legs: 'plain' },
  wizard: { skin: '#e9b98f', top: 'robe', shirt: '#3a2a8a', accent: '#f2c230', pants: '#3a2a8a', bottom: 'skirt', hat: 'wizard', hatColor: '#3a2a8a', beard: '#e8e8e8' },
  astronaut: { skin: '#f5cd30', top: 'tee', shirt: '#f2f4f8', shirtDesign: 'armor', accent: '#e8352e', pants: '#f2f4f8', hat: 'space', hatColor: '#f2f4f8', backpack: '#d8dce4', legs: 'plain' },
};
export const SKINS = ['#f5cd30', '#f5cd30', '#e9b98f', '#c58c5c', '#8a5a36', '#f1c9a5', '#5e3b24', '#ffd9b8'];
export const SHIRTS = ['#e8352e', '#2b7bf0', '#f28c1c', '#8e44d6', '#ff5fa2', '#16a3a3', '#f2f2f2', '#222428', '#f4c542', '#3cba54', '#1fbf6a', '#c0392b', '#5ab3e8', '#7a5af8'];
export const PANTS = ['#2b4fb8', '#1f1f24', '#4a7f2a', '#6b4a2b', '#2a6fd6', '#7d7f86', '#3a3d44', '#2b3a55'];
const HAIRC = ['#1b120c', '#3b2716', '#5a3a1e', '#8a5a2b', '#c8a04a', '#f2c94c', '#2a2a30', '#b8412a'];

export function randomSpec(seed, flavor = 'mixed') {
  const r = rng(seed);
  const o = { skin: pick(r, SKINS), shirt: pick(r, SHIRTS), pants: pick(r, PANTS), legs: r() < .6 ? 'jeans' : 'plain', accent: '#ffffff', shoes: pick(r, ['#f2f2f2', '#222222', '#e8352e', '#2b7bf0', '#f2f2f2']) };
  o.top = pick(r, ['tee', 'tee', 'hoodie', 'plaid', 'jacket', 'stripes', 'polo', 'sweater']);
  if (o.top === 'tee') { o.shirtDesign = pick(r, ['plain', 'stripe', 'number:' + (1 + (r() * 9 | 0)), 'star', 'logo:' + pick(r, ['COOL', 'GG', 'LOL', 'PRO', 'OK']), 'plain']); o.sleeves = pick(r, ['short', 'short', 'long']); }
  if (o.top === 'plaid') { o.third = shade(o.shirt, -.25); o.accent = '#f2f2f2'; }
  if (o.top === 'jacket') o.accent = pick(r, ['#f2f2f2', '#222428', '#f4c542']);
  if (o.top === 'stripes') o.accent = pick(r, ['#ffffff', '#222428', '#f4c542']);
  const hk = r();
  if (hk < .1) Object.assign(o, { hat: 'hard', hatColor: '#f4c20d' });
  else if (hk < .24) Object.assign(o, { hat: pick(r, ['cap', 'cap_back', 'beanie']), hatColor: pick(r, SHIRTS) });
  else if (hk < .5) Object.assign(o, { hair: pick(r, ['pony', 'bob', 'long', 'buns', 'pigtails']), hairColor: pick(r, HAIRC) });
  else Object.assign(o, { hair: pick(r, ['messy', 'messy', 'spiky', 'short', 'swept', 'curly', 'afro', 'buzz']), hairColor: pick(r, HAIRC) });
  if (r() < .1) o.extras = ['glasses'];
  if (r() < .12) o.backpack = pick(r, SHIRTS);
  void flavor;
  return o;
}

// ---------- builder
export function makeCharacter(specIn = {}, name = 'npc') {
  const spec = { ...(PRESETS[specIn.preset] || {}), ...specIn };
  const o = { skin: '#f5cd30', shirt: '#2b7bf0', pants: '#2b4fb8', shoes: '#f2f2f2', sole: '#ffffff', sleeves: 'long', shirtDesign: 'plain', accent: '#ffffff', expr: 'smile', top: 'tee', legs: 'plain', faceStyle: 'classic', head: 'classic', ...spec };
  if (!o.faceStyle) o.faceStyle = 'classic'; if (!o.head) o.head = 'classic';
  const c = { name, spec: o, extras: [...(o.extras || [])] };
  const root = c.root = new THREE.Group(); root.name = name;
  const body = c.body = new THREE.Group(); root.add(body);
  const hips = c.hips = new THREE.Group(); hips.position.y = 2; body.add(hips);
  const upper = c.upper = new THREE.Group(); hips.add(upper);
  // clothing materials
  const pattern = { plaid: 'plaid', stripes: 'stripes', sweater: 'knit', camo: 'camo', dots: 'dots' }[o.top] || o.pattern || 'cloth';
  const shirtM = new THREE.MeshStandardMaterial({ color: '#ffffff', map: fabric(pattern, o.shirt, o.accent, o.third || shade(o.shirt, -.22)), roughness: .78 });
  const skinM = new THREE.MeshStandardMaterial({ color: o.skin, roughness: .45, transparent: !!o.ghost, opacity: o.ghost ? .7 : 1 });
  if (o.ghost) shirtM.transparent = true, shirtM.opacity = .7;
  c.skinMat = skinM;
  const torso = mesh(GEO.torso, shirtM); torso.position.y = 1; upper.add(torso);
  const topDecal = { hoodie: 'hoodie', jacket: 'jacket', varsity: 'varsity', suit: 'suit', labcoat: 'coat', polo: 'collar', shirt: 'collar', robe: 'collar', dress: 'collar' }[o.top];
  const designs = [topDecal, o.shirtDesign && o.shirtDesign !== 'plain' ? o.shirtDesign : null].filter(Boolean);
  designs.forEach((d, k) => { const dm = new THREE.Mesh(GEO.decal, decalMaterial(d, o.shirt, d === topDecal && o.top === 'jacket' ? (o.inner || o.accent) : o.accent, o.extra || '#ffffff')); dm.position.set(0, 1, .503 + k * .002); upper.add(dm); });
  if (o.top === 'hoodie' || o.hood) { const hood = rb(1.7, .7, .55, .25, shirtM); hood.position.set(0, 1.92, -.42); hood.rotation.x = -.25; upper.add(hood); }
  if (o.top === 'labcoat' || o.top === 'robe') { const tail = rb(2.06, 1.1, 1.06, .08, shirtM); tail.position.set(0, -.45, 0); upper.add(tail); }
  if (o.bowtie) for (const s of [-1, 1]) { const b = mesh(new THREE.BoxGeometry(.32, .26, .1), M(o.bowtie)); b.position.set(s * .19, 1.86, .54); b.rotation.z = s * .35; upper.add(b); }
  if (o.backpack) { const b = rb(1.5, 1.6, .6, .18, M(o.backpack, { roughness: .7 })); b.position.set(0, 1.05, -.8); upper.add(b); for (const s of [-.5, .5]) { const st = mesh(new THREE.BoxGeometry(.16, 2.02, 1.04), M(shade(o.backpack, -.15))); st.position.set(s, 1, 0); upper.add(st); } }
  if (o.satchel) { const st = mesh(new THREE.BoxGeometry(.16, 2.6, 1.04), M('#6b4425')); st.position.set(0, 1, 0); st.rotation.z = .8; upper.add(st); const b = rb(.8, .7, .35, .08, M('#8a5a2b')); b.position.set(-.85, .1, .45); upper.add(b); }
  if (o.necklace) { const n = mesh(new THREE.TorusGeometry(.42, .04, 6, 20, Math.PI), M('#e8e0d0')); n.position.set(0, 2.0, .3); n.rotation.set(Math.PI / 2 + .6, 0, Math.PI); upper.add(n); const p = mesh(new THREE.ConeGeometry(.16, .3, 6), M(o.necklace, { roughness: .3 })); p.position.set(0, 1.62, .52); p.rotation.x = Math.PI; upper.add(p); }
  if (o.cape) { const cp = mesh(new THREE.BoxGeometry(2.1, 3.2, .08), M(o.cape, { side: THREE.DoubleSide })); cp.position.set(0, .45, -.56); cp.rotation.x = .08; upper.add(cp); c.cape = cp; }
  const neck = c.neck = new THREE.Group(); neck.position.y = 2.02; upper.add(neck);
  const block = o.head === 'block';
  const head = mesh(block ? GEO.headBlock : GEO.head, skinM); head.position.y = block ? .62 : .6; neck.add(head); c.head = head;
  c.face = new THREE.Mesh(block ? GEO.faceBlock : GEO.face, faceMaterial(faceParts(o.expr, c.extras, { style: o.faceStyle }))); c.face.position.set(0, .6, block ? .652 : 0); neck.add(c.face);
  if (o.beard) { const b = rb(block ? 1.32 : 1.18, .5, .5, .2, M(o.beard)); b.position.set(0, .18, .42); neck.add(b); }
  if (o.mask) { const mk = mesh(new THREE.CylinderGeometry(HEAD_R + .02, HEAD_R + .02, .34, 24, 1, true, -1.0, 2.0), M('#cfe9f2', { side: THREE.DoubleSide })); mk.position.y = .36; neck.add(mk); }
  if (o.antenna) { const a = mesh(new THREE.CylinderGeometry(.04, .04, .6, 8), M('#555')); a.position.y = 1.5; neck.add(a); const b = mesh(new THREE.SphereGeometry(.12, 12, 8), new THREE.MeshStandardMaterial({ color: '#ff4040', emissive: '#ff2020', emissiveIntensity: 1.5 })); b.position.y = 1.82; neck.add(b); }
  if (o.headphones) { const hm = M(o.headphones); const band = mesh(new THREE.TorusGeometry(.7, .07, 8, 24, Math.PI), hm); band.position.y = .72; neck.add(band); for (const s of [-1, 1]) { const cup = mesh(new THREE.CylinderGeometry(.24, .24, .2, 16), hm); cup.rotation.z = Math.PI / 2; cup.position.set(s * .7, .62, 0); neck.add(cup); } }
  if (o.goggles) { const band = mesh(new THREE.CylinderGeometry(HEAD_R + .05, HEAD_R + .05, .16, 24, 1, true), M('#2a2a2a', { side: THREE.DoubleSide })); band.position.y = 1.0; neck.add(band); for (const s of [-1, 1]) { const l = mesh(new THREE.CylinderGeometry(.2, .2, .14, 16), M(o.goggles, { roughness: .1, metalness: .5 })); l.rotation.x = Math.PI / 2; l.position.set(s * .24, 1.02, .62); neck.add(l); } }
  if (o.headband) { const band = mesh(new THREE.CylinderGeometry(HEAD_R + .04, HEAD_R + .04, .16, 24, 1, true), M(o.headband, { side: THREE.DoubleSide })); band.position.y = .98; neck.add(band); }
  addHeadwear(neck, o, block);
  const mkArm = (sx) => {
    const p = new THREE.Group(); p.position.set(sx * 1.5, 1.85, 0); p.rotation.order = 'YXZ'; upper.add(p);
    const sleeve = o.sleeves === 'none' ? skinM : shirtM;
    const a = mesh(GEO.limb, o.sleeves === 'long' ? sleeve : skinM); a.position.y = -.85; p.add(a);
    if (o.sleeves === 'short') { const s = mesh(GEO.sleeveShort, shirtM); s.position.y = -.25; p.add(s); }
    if (o.sleeves === 'long') { const h = mesh(GEO.hand, skinM); h.position.y = -1.62; p.add(h); if (o.top === 'jacket' || o.top === 'varsity') { const cuff = mesh(new RoundedBoxGeometry(1.05, .16, 1.05, 2, .06), M(o.accent)); cuff.position.y = -1.33; p.add(cuff); } }
    const hand = new THREE.Group(); hand.position.set(0, -1.9, 0); p.add(hand); p.userData.hand = hand;
    return p;
  };
  c.armL = mkArm(1); c.armR = mkArm(-1);
  const legPat = o.legs === 'jeans' ? 'denim' : o.legs === 'track' ? 'cloth' : 'cloth';
  const pantsM = new THREE.MeshStandardMaterial({ color: '#ffffff', map: fabric(legPat, o.pants, '#ffffff'), roughness: .8, transparent: !!o.ghost, opacity: o.ghost ? .7 : 1 });
  const shoeM = M(o.shoes, { roughness: .5 }), soleM = M(o.sole || '#ffffff', { roughness: .6 });
  const mkLeg = (sx) => {
    const p = new THREE.Group(); p.position.set(sx * .5, 0, 0); hips.add(p);
    if (o.bottom === 'shorts') { const l = mesh(GEO.limb, skinM); l.position.y = -1; p.add(l); const s = mesh(new RoundedBoxGeometry(1.03, .9, 1.03, 2, .12), pantsM); s.position.y = -.42; p.add(s); }
    else { const l = mesh(GEO.limb, pantsM); l.position.y = -1; p.add(l); if (o.legs === 'track') { const st = mesh(new THREE.BoxGeometry(.08, 1.9, .3), M('#ffffff')); st.position.set(sx * .51, -1, 0); p.add(st); } }
    if (!o.ghost) { const s = mesh(GEO.shoe, shoeM); s.position.set(0, -1.78, .07); p.add(s); const so = mesh(GEO.sole, soleM); so.position.set(0, -1.95, .07); p.add(so); }
    return p;
  };
  c.legL = mkLeg(1); c.legR = mkLeg(-1);
  if (o.bottom === 'skirt') { const sk = mesh(new THREE.CylinderGeometry(1.05, 1.45, 1.3, 24), pantsM); sk.position.y = -.5; hips.add(sk); }
  root.traverse(m => { if (m.isMesh && m !== c.face) m.castShadow = true; });
  c.shadow = blob(3.2, 2.2, root, 0, 0, .035, .85);
  c.held = {};
  return c;
}

function addHeadwear(neck, o, block) {
  const top = 1.22; const hc = o.hatColor || '#333'; const w = block ? 1.06 : 1;
  const H = (geo, mat, y, x = 0, z = 0) => { const m = mesh(geo, mat); m.position.set(x, y, z); neck.add(m); return m; };
  switch (o.hat) {
    case 'cap': case 'cap_back': { H(new THREE.SphereGeometry(.69 * w, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(hc), top - .08).scale.y = .74; H(new THREE.CylinderGeometry(.69 * w, .69 * w, .14, 24), M(hc), top - .1); const br = H(new THREE.BoxGeometry(1.0, .07, .8), M(o.brimColor || hc), top - .1, 0, o.hat === 'cap' ? .9 : -.9); br.rotation.x = o.hat === 'cap' ? .12 : -.12; H(new THREE.SphereGeometry(.07, 8, 6), M(hc), top + .42); break; }
    case 'beanie': { H(new THREE.SphereGeometry(.7 * w, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), M(hc, { roughness: .95, map: fabric('knit', '#ffffff') }), top - .14).scale.y = 1.0; H(new THREE.CylinderGeometry(.72 * w, .72 * w, .3, 24), M(shade(hc, -.06), { roughness: .95 }), top - .1); H(new THREE.SphereGeometry(.17, 12, 8), M('#ffffff', { roughness: 1 }), top + .58); break; }
    case 'top': { H(new THREE.CylinderGeometry(.56, .56, 1.25, 28), M(hc, { roughness: .35 }), top + .58); H(new THREE.CylinderGeometry(.96, .96, .08, 28), M(hc, { roughness: .35 }), top - .03); H(new THREE.CylinderGeometry(.575, .575, .24, 28), M(o.bandColor || '#d4a017', { metalness: .6, roughness: .3 }), top + .14); break; }
    case 'fedora': { H(new THREE.CylinderGeometry(.55, .63, .6, 24), M(hc, { roughness: .6 }), top + .27); const b = H(new THREE.CylinderGeometry(1.06, 1.06, .07, 28), M(hc, { roughness: .6 }), top); b.rotation.x = .08; H(new THREE.CylinderGeometry(.635, .635, .14, 24), M('#111'), top + .05); break; }
    case 'hard': { H(new THREE.SphereGeometry(.74 * w, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(hc, { roughness: .3 }), top - .08).scale.y = .82; H(new THREE.CylinderGeometry(.9, .9, .07, 26), M(hc, { roughness: .3 }), top - .06); break; }
    case 'helmet': { H(new THREE.SphereGeometry(.76 * w, 24, 14, 0, Math.PI * 2, 0, Math.PI / 1.7), M(hc, { roughness: .35, metalness: .3 }), top - .25).scale.y = 1.0; break; }
    case 'space': { const b = H(new THREE.SphereGeometry(1.0, 28, 18), new THREE.MeshStandardMaterial({ color: '#cfe8ff', roughness: .05, metalness: .2, transparent: true, opacity: .35 }), .62); b.castShadow = false; H(new THREE.TorusGeometry(.8, .12, 10, 28), M(hc), -.05).rotation.x = Math.PI / 2; break; }
    case 'crown': case 'tiara': { const g = new THREE.CylinderGeometry(.62, .62, o.hat === 'tiara' ? .25 : .5, 10, 1, true); H(g, M(hc, { metalness: .8, roughness: .25, side: THREE.DoubleSide }), top + .15); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; H(new THREE.ConeGeometry(.14, .34, 4), M(hc, { metalness: .8, roughness: .25 }), top + (o.hat === 'tiara' ? .38 : .58), Math.sin(a) * .58, Math.cos(a) * .58); } H(new THREE.SphereGeometry(.11, 10, 8), M('#e8352e', { roughness: .2 }), top + .2, 0, .63); break; }
    case 'chef': { H(new THREE.CylinderGeometry(.66, .6, .7, 24), M('#ffffff'), top + .3); H(new THREE.SphereGeometry(.82, 20, 12), M('#ffffff'), top + .82).scale.y = .6; break; }
    case 'police': { H(new THREE.CylinderGeometry(.74, .64, .42, 24), M(hc), top + .16); const v = H(new THREE.BoxGeometry(1.0, .06, .5), M('#111'), top - .02, 0, .7); v.rotation.x = .2; H(new THREE.CylinderGeometry(.12, .12, .04, 12), M('#f2c230', { metalness: .7 }), top + .2, 0, .66).rotation.x = Math.PI / 2; break; }
    case 'cowboy': { H(new THREE.CylinderGeometry(.5, .62, .6, 22), M(hc), top + .27); const b = H(new THREE.TorusGeometry(.95, .14, 8, 28), M(hc), top); b.rotation.x = Math.PI / 2; b.scale.set(1, 1.2, .5); H(new THREE.CylinderGeometry(.96, .96, .05, 28), M(hc), top - .02); break; }
    case 'pirate': { const b = H(new THREE.CylinderGeometry(.7, .7, .5, 3), M(hc), top + .2); b.rotation.set(Math.PI / 2, 0, 0); b.scale.set(1.6, 1, 1); H(new THREE.SphereGeometry(.13, 8, 6), M('#ffffff'), top + .3, 0, .4); break; }
    case 'wizard': { const cone = H(new THREE.ConeGeometry(.75, 2.0, 20), M(hc), top + .9); cone.rotation.z = .12; H(new THREE.CylinderGeometry(1.1, 1.1, .08, 28), M(hc), top); break; }
    case 'party': { const cone = H(new THREE.ConeGeometry(.45, 1.1, 20), M(hc), top + .5); cone.rotation.z = .15; H(new THREE.SphereGeometry(.12, 10, 8), M('#ffffff'), top + 1.06, -.08); break; }
    case 'bunny': { for (const s of [-1, 1]) { const e = H(new RoundedBoxGeometry(.28, 1.0, .14, 2, .07), M(hc || '#fff'), top + .55, s * .3); e.rotation.z = -s * .15; } break; }
  }
  if (o.hat && !['tiara', 'bunny', 'party'].includes(o.hat)) return;
  const hm = hairMat(o.hairColor || '#2a1a0e'); const capW = (block ? 1.42 : 1.36), cap = (h = .42, y = top - .04, d = capW) => { const m = H(new RoundedBoxGeometry(capW, h, d, 3, Math.min(.2, h / 2 - .01)), hm, y); return m; };
  const wedge = (x, y, z, sx, sy, sz, rx, rz = 0, ry = 0) => { const m = H(new RoundedBoxGeometry(sx, sy, sz, 2, Math.min(.08, sx / 2 - .01, sy / 2 - .01, sz / 2 - .01)), hm, y, x, z); m.rotation.set(rx, ry, rz); return m; };
  const spike = (x, y, z, r, h, rx, rz) => { const m = H(new THREE.ConeGeometry(r, h, 5), hm, y, x, z); m.rotation.set(rx, 0, rz); return m; };
  const back = (h = .9, y = .8) => H(new RoundedBoxGeometry(capW, h, .36, 2, .12), hm, y, 0, -.56);
  switch (o.hair) {
    case 'messy': { cap(.48, top - .02); back(.95, .78); const fr = [[-.46, -.32], [-.16, -.12], [.16, .14], [.46, .3]]; for (const [x, rz] of fr) wedge(x, top - .2, .55, .38, .5, .3, .5, rz); for (const s of [-1, 1]) wedge(s * .66, .86, .05, .22, .7, 1.1, 0, 0); wedge(.1, top + .28, -.1, .55, .3, .6, -.3, .3); wedge(-.3, top + .24, .1, .5, .28, .55, .2, -.25); break; }
    case 'spiky': { cap(.42, top - .02); back(.95, .78); const sp = [[0, .55, .2, -.4, 0], [-.42, .5, .1, -.3, .45], [.42, .5, .1, -.3, -.45], [-.2, .62, -.3, -.75, .2], [.22, .62, -.3, -.75, -.2], [0, .6, -.5, -1.1, 0], [-.55, .35, -.3, -.6, .9], [.55, .35, -.3, -.6, -.9]]; for (const [x, y, z, rx, rz] of sp) spike(x, top + y * .6, z, .26, .95, rx, rz); for (const [x, rz] of [[-.4, -.35], [-.08, .1], [.3, .35]]) spike(x, top - .22, .62, .17, .55, 2.6, rz); for (const s of [-1, 1]) wedge(s * .66, .86, .05, .2, .7, 1.0, 0, 0); break; }
    case 'swept': { cap(.5, top); back(.9, .8); wedge(.08, top + .14, .32, 1.3, .36, .7, -.25, -.12); for (const s of [-1, 1]) wedge(s * .66, .9, .05, .2, .5, 1.0, 0, 0); break; }
    case 'wild': { cap(.4, top); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; spike(Math.cos(a) * .55, top + .1, Math.sin(a) * .55 - .1, .22, .7, Math.sin(a) * 1.2, -Math.cos(a) * 1.2); } break; }
    case 'short': cap(.38, top - .02); H(new RoundedBoxGeometry(capW, .7, .3, 2, .1), hm, .82, 0, -.55); break;
    case 'buzz': cap(.18, top - .1); break;
    case 'curly': { cap(.4, top - .04); const r = rng(7); for (let i = 0; i < 16; i++) { const a = r() * Math.PI * 2, d = r() * .55; H(new THREE.SphereGeometry(.24, 10, 8), hm, top + .12 + r() * .12, Math.cos(a) * d, Math.sin(a) * d); } for (let i = 0; i < 5; i++) H(new THREE.SphereGeometry(.2, 10, 8), hm, top - .12, -.5 + i * .25, .5); back(.8, .8); break; }
    case 'bob': cap(.5, top - .02); H(new RoundedBoxGeometry(capW + .06, 1.05, .34, 2, .12), hm, .62, 0, -.58); for (const s of [-1, 1]) H(new RoundedBoxGeometry(.24, 1.0, 1.2, 2, .1), hm, .65, s * .7, -.05); for (const [x, rz] of [[-.35, -.1], [0, 0], [.35, .1]]) wedge(x, top - .2, .56, .42, .36, .26, .4, rz); break;
    case 'pony': cap(.5, top); H(new RoundedBoxGeometry(capW, 1.2, .34, 2, .12), hm, .66, 0, -.56); { const p = H(new THREE.CylinderGeometry(.26, .1, 1.7, 10), hm, .3, 0, -.9); p.rotation.x = .25; } for (const [x, rz] of [[-.3, -.2], [.1, .15]]) wedge(x, top - .18, .56, .5, .36, .26, .45, rz); break;
    case 'long': cap(.5, top); H(new RoundedBoxGeometry(1.5, 2.3, .4, 2, .14), hm, .1, 0, -.56); for (const s of [-1, 1]) H(new RoundedBoxGeometry(.26, 1.7, .9, 2, .1), hm, .25, s * .7, -.2); for (const [x, rz] of [[-.3, -.15], [.25, .12]]) wedge(x, top - .18, .56, .5, .36, .26, .45, rz); break;
    case 'pigtails': cap(.5, top); back(.9, .8); for (const s of [-1, 1]) { const p = H(new THREE.CylinderGeometry(.24, .12, 1.3, 10), hm, .4, s * .9, -.25); p.rotation.z = s * .35; H(new THREE.SphereGeometry(.12, 8, 6), M('#ff5fa2'), 1.0, s * .78, -.25); } for (const [x, rz] of [[-.3, -.2], [.1, .15], [.42, .3]]) wedge(x, top - .18, .56, .4, .36, .26, .45, rz); break;
    case 'buns': cap(.45, top); for (const s of [-1, 1]) H(new THREE.SphereGeometry(.36, 14, 10), hm, top + .3, s * .55, -.1); break;
    case 'bun': cap(.45, top); H(new THREE.SphereGeometry(.42, 14, 10), hm, top + .38, 0, -.2); break;
    case 'afro': H(new THREE.SphereGeometry(.98, 20, 14), new THREE.MeshStandardMaterial({ color: o.hairColor || '#1b120c', roughness: 1 }), top + .05).scale.set(1, .86, 1); break;
    case 'mohawk': for (let i = 0; i < 5; i++) H(new THREE.BoxGeometry(.18, .55, .3), hm, top + .2, 0, .5 - i * .26); break;
    case 'bald': default: break;
  }
}

export function applyFace(c, expr, { blink = false, mouthOpen = false, look = null } = {}) {
  const parts = faceParts(expr, c.extras, { blink, mouthOpen, look, style: c.spec.faceStyle });
  const mat = faceMaterial(parts); if (c.face.material !== mat) c.face.material = mat;
}
export function setTint(c, color, amt) {
  c.skinMat.color.set(c.spec.skin); if (color && amt > 0) c.skinMat.color.lerp(new THREE.Color(color), amt);
}
export const _faceSize = { FW, FH };
