// ENGINE chars/roblox: "Roblox-style" 3D characters (v3, 2026-11-29) for Roblox story shorts.
// Pure Three.js (no Blender). v3 = R15-style rig: upper/lower torso, upper arm + forearm + hand, thigh + shin + shoe,
// hinge fillers at elbows/knees (no gaps when bending), flush shoulders, soft superellipse head with a planar face decal,
// sculpted shell hair (hairline mask + strand clumps + tufts), canvas fabric textures with bump (knit, rib, denim twill, tweed),
// seams/stitching decals, layered sneaker soles.
// Motion: IK walk (feet planted, heel-strike / toe-off, knee bend, body bob, hip sway, pelvis/chest counter-rotation,
// arm swing with elbow bend), friendly wave (upper arm out, forearm up, forearm + hand waggle), head look shared with the chest.
// Sizes in studs inside `body` (scaled by spec.stud to metres). Story usage: <Roblox c={{who: 'kid', p, ry, walk, wave, look}} />.
import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three-stdlib';

// v5 (2026-11-29): character DATABASE — 9 characters (leo, kid, maya, sam, nina, dad, ollie, mom, mrsgreen) + 5 base expressions for everyone
// (neutral, smile, scared, angry, sad). kid / dad / mom unchanged apart from the laugh/grin mouth outline fix.
export type RWho = 'kid' | 'dad' | 'mom' | 'leo' | 'maya' | 'sam' | 'nina' | 'ollie' | 'mrsgreen' | 'icecream';
export type RExpr = 'laugh' | 'smile' | 'grin' | 'wow' | 'neutral' | 'scared' | 'angry' | 'sad' | 'sleep' | 'blank' | 'worried' | 'trance';   // blank = no face (2026-11-29)   // sleep (2026-11-29): closed eyes
export const RWHO: RWho[] = ['leo', 'kid', 'maya', 'sam', 'nina', 'dad', 'ollie', 'mom', 'mrsgreen', 'icecream'];
export const REXPR_BASE: RExpr[] = ['neutral', 'smile', 'scared', 'angry', 'sad'];
export type RobloxP = {ikWalk?: boolean; who: RWho; p: [number, number, number]; ry: number;
  talk?: number;   // v7 (2026-11-30) lip sync: mouth opening 0..1 this frame (0 closed .. 1 wide); eyes + brows keep the expression
  walk?: number;   // walk phase in steps (0 = standing). Grows with distance walked: walk = distance / stepLen.
  stride?: number; // 0..1 how much of the gait is on (0 = standing pose, blends feet in); >= 1.3 also means "run" when `run` is not given
  wave?: number;   // 0..1 how much the right arm is up waving
  waveT?: number;  // seconds (drives the wave wiggle)
  look?: number;   // head yaw (rad) relative to the body (the chest takes a share of it)
  expr?: RExpr;
  stepLen?: number; // metres per step used to turn `walk` into foot travel (defaults to spec value; must match the story divisor)
  armBend?: number; // extra elbow bend (rad) added to both arms (e.g. carrying, gesturing)
  sit?: number;    // 0..1 sitting (2026-11-29)
  arms?: {flex: number; abd: number; elbow: number; twist?: number; k?: number};   // both arms to an FK pose (k = blend). Prefer `hands` for contacts.
  nod?: number;    // extra head pitch (rad, + = down)
  sway?: number;   // 0..2 multiplier on hip sway / torso counter-rotation (default 1)
  // ---- v6 motion (2026-11-29)
  run?: number;        // 0..1 run gait (forward lean, flight phase, high knees, pumping arms). Default: derived from stride (>= 1.3 = run)
  sleepwalk?: number;  // 0..1 sleepwalk gait: slow shuffle, arms floating forward, head tilted
  hands?: RHands;      // two-bone IK hand targets (see RHands)
  t?: number;          // seconds for idle life (breathing / weight shift / blink). Default: the Remotion frame / 30
  idle?: number;       // 0..1 idle life amount (default 1)
  blink?: boolean;     // occasional eye blinks (needs t or a Remotion frame)
  lean?: number;       // extra forward lean of the torso (rad)
  tilt?: number;       // head roll (rad, + = toward the character's left shoulder)
  legacyWalk?: boolean; // v4 straight-leg walk (feet skate) kept for old shots
  sitFix?: boolean;    // v6: metric-correct sitting drop (hip joint lands at sitHeight()). Off = v5 drop (studs used as metres: sits ~0.5 m too low)
};
type V3 = [number, number, number];
/** a hand target: a point (hand centre goes there), 'ear' (own ear on that side, palm on the head), or a point with options:
 *  palm = direction the palm faces, fingers = direction the fingers point, elbow = direction the elbow points (pole). Directions are in the same space as the point. */
export type HandTarget = V3 | 'ear' | {at: V3 | 'ear'; palm?: V3; fingers?: V3; elbow?: V3};
/** IK hands. space 'local' (default) = metres in the character's own frame (origin at c.p on the floor, +x = its left, +y up, +z forward);
 *  'world' = scene coordinates. k = blend from the FK arm pose (0..1); kl / kr per hand. */
export type RHands = {l?: HandTarget; r?: HandTarget; k?: number; kl?: number; kr?: number; space?: 'local' | 'world'};

// ---------------------------------------------------------------- textures (canvas, cached)
const TEX = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void, color = true) {
  if (TEX.has(key)) return TEX.get(key)!;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; paint(g, w, h);
  const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  TEX.set(key, t); return t;
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
type Weave = 'knit' | 'denim' | 'tweed' | 'cotton' | 'rib' | 'twill' | 'leather' | 'hair' | 'skin' | 'cable';
/** fabric colour map; the same pattern painted in grey is used as bump map */
function weave(base: string, kind: Weave, grey = false) {
  return canvasTex(base + kind + grey, 256, 256, (g, w, h) => {
    const col = (k: number) => grey ? `rgb(${Math.round(128 + k * 900)},${Math.round(128 + k * 900)},${Math.round(128 + k * 900)})` : shade(base, k);
    g.fillStyle = col(0); g.fillRect(0, 0, w, h); seed = 3 + kind.length;
    if (kind === 'rib') { for (let x = 0; x < w; x += 16) { g.fillStyle = col(-0.07); g.fillRect(x, 0, 4, h); g.fillStyle = col(0.05); g.fillRect(x + 7, 0, 5, h); } return; }
    if (kind === 'knit') { for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const k = (rnd() - 0.5) * 0.03;
      g.fillStyle = col(0.035 + k); g.beginPath(); g.ellipse(x + 2, y + 4, 2.2, 4, 0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + 6, y + 4, 2.2, 4, -0.5, 0, 7); g.fill(); } return; }
    if (kind === 'cable') { for (let x = 0; x < w; x += 64) { g.fillStyle = col(-0.06); g.fillRect(x, 0, 6, h);
      for (let y = 0; y < h; y += 32) { g.strokeStyle = col(0.06); g.lineWidth = 8; g.beginPath(); g.moveTo(x + 14, y); g.bezierCurveTo(x + 50, y + 10, x + 50, y + 22, x + 14, y + 32); g.stroke();
        g.strokeStyle = col(-0.04); g.beginPath(); g.moveTo(x + 50, y); g.bezierCurveTo(x + 14, y + 10, x + 14, y + 22, x + 50, y + 32); g.stroke(); } } return; }
    if (kind === 'denim' || kind === 'twill') { const step = kind === 'denim' ? 5 : 7;
      for (let i = -h; i < w + h; i += step) { g.strokeStyle = col(rnd() < 0.5 ? 0.022 : -0.018); g.lineWidth = 2; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h * 0.6, h); g.stroke(); }
      for (let i = 0; i < 900; i++) { g.fillStyle = col((rnd() - 0.5) * 0.1); g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1); } return; }
    if (kind === 'hair') { g.filter = 'blur(1.2px)'; for (let x = 0; x < w; x += 1.5) { g.fillStyle = col((rnd() - 0.5) * 0.07 + Math.sin(x * 0.1) * 0.03); g.fillRect(x, 0, 1.6, h); }
      g.filter = 'blur(5px)'; for (let i = 0; i < 9; i++) { g.fillStyle = col(rnd() < 0.5 ? -0.05 : 0.04); g.fillRect(rnd() * w, 0, 6 + rnd() * 10, h); } g.filter = 'none'; return; }
    if (kind === 'skin') { for (let i = 0; i < 2500; i++) { g.fillStyle = col((rnd() - 0.5) * 0.015); g.fillRect(rnd() * w, rnd() * h, 3, 3); } return; }
    if (kind === 'leather') { for (let i = 0; i < 1800; i++) { g.fillStyle = col((rnd() - 0.5) * 0.06); g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 2, 0, 7); g.fill(); } return; }
    const n = kind === 'cotton' ? 3000 : 7000;
    for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, k = (rnd() - 0.5) * (kind === 'tweed' ? 0.12 : 0.04);
      g.fillStyle = col(k); if (kind === 'tweed') g.fillRect(x, y, rnd() < 0.5 ? 4 : 1, rnd() < 0.5 ? 1 : 4); else g.fillRect(x, y, 2, 2); }
  }, !grey);
}
const mat = (color: string, rough = 0.6) => new THREE.MeshStandardMaterial({color, roughness: rough, metalness: 0});
const MATS = new Map<string, THREE.MeshStandardMaterial>();
function fab(base: string, kind: Weave, rep = 1, bump = 0.012, rough?: number) {
  const key = base + kind + rep; if (MATS.has(key)) return MATS.get(key)!;
  const map = weave(base, kind).clone(), bm = weave(base, kind, true).clone(); map.needsUpdate = bm.needsUpdate = true; map.repeat.set(rep, rep); bm.repeat.set(rep, rep);
  const m = new THREE.MeshStandardMaterial({map, bumpMap: bm, bumpScale: bump, roughness: rough ?? (kind === 'leather' ? 0.45 : kind === 'denim' ? 0.85 : 0.8), metalness: 0});
  MATS.set(key, m); return m;
}

// ---------------------------------------------------------------- faces
type FaceO = {lashes?: boolean; mustache?: string; blush?: boolean; freckles?: boolean; brow?: string; lip?: string; skin?: string;
  beard?: string; wrinkles?: boolean; browW?: number; eyeK?: number; closed?: boolean; mouth?: number};
/** canvas (pre-transform) point -> head-local position on the face decal (used to place glasses etc.) */
const FACE_T = (px: number, py: number) => [256 + (px - 256) * 1.22, 250 + (py - 262) * 1.22];
function faceTex(expr: RExpr, o: FaceO) {
  return canvasTex('face5' + expr + JSON.stringify(o), 512, 512, (g) => {
    const ink = '#1a1210'; g.lineCap = 'round'; g.lineJoin = 'round'; g.translate(256, 250); g.scale(1.22, 1.22); g.translate(-256, -262);
    const ex = [256 - 74, 256 + 74], ey = 236, my = 336, ek = o.eyeK ?? 1;
    if (expr === 'blank') return;
    const OLD = expr === 'laugh' || expr === 'grin' || expr === 'wow' || expr === 'smile';
    if (o.blush) { g.fillStyle = 'rgba(240,96,96,0.20)'; for (const x of [150, 362]) { g.beginPath(); g.ellipse(x, 300, 30, 15, 0, 0, 7); g.fill(); } }
    if (o.freckles) { g.fillStyle = 'rgba(105,52,28,0.45)'; for (const [x, y] of [[160, 286], [174, 298], [150, 300], [352, 286], [338, 298], [362, 300]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); } }
    if (o.wrinkles) { g.strokeStyle = 'rgba(110,50,30,0.32)'; g.lineWidth = 2.6;
      for (const x of ex) { const s = x < 256 ? -1 : 1; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(x + s * 26, ey + k * 9); g.lineTo(x + s * 38, ey + k * 13); g.stroke(); }
        g.beginPath(); g.moveTo(x - 14, ey + 30); g.quadraticCurveTo(x, ey + 36, x + 14, ey + 30); g.stroke(); }
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256 + s * 34, 296); g.quadraticCurveTo(256 + s * 52, 322, 256 + s * 46, 350); g.stroke(); }
      g.beginPath(); g.moveTo(226, 176); g.quadraticCurveTo(256, 170, 286, 176); g.stroke(); }
    if (o.beard) { const bd = o.beard; g.fillStyle = bd; g.beginPath(); g.moveTo(124, 226); g.bezierCurveTo(118, 330, 160, 420, 256, 432); g.bezierCurveTo(352, 420, 394, 330, 388, 226);
      g.lineTo(368, 226); g.bezierCurveTo(366, 290, 340, 312, 300, 306); g.quadraticCurveTo(256, 296, 212, 306); g.bezierCurveTo(172, 312, 146, 290, 144, 226); g.closePath(); g.fill();
      g.save(); g.clip(); g.strokeStyle = shade(bd, -0.12); g.lineWidth = 2; seed = 5;
      for (let i = 0; i < 260; i++) { const x = 120 + rnd() * 272, y = 220 + rnd() * 215; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x - 256) * 0.03, y + 8); g.stroke(); }
      g.strokeStyle = shade(bd, 0.08); for (let i = 0; i < 120; i++) { const x = 120 + rnd() * 272, y = 220 + rnd() * 215; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x - 256) * 0.03, y + 7); g.stroke(); } g.restore(); }
    // ---- eyes
    const lashes = (x: number, y: number) => { if (!o.lashes) return; g.strokeStyle = ink; g.lineWidth = 4; const s = x < 256 ? -1 : 1; g.beginPath(); g.moveTo(x + s * 10, y - 15); g.lineTo(x + s * 20, y - 23); g.stroke(); g.beginPath(); g.moveTo(x + s * 14, y - 6); g.lineTo(x + s * 24, y - 10); g.stroke(); };
    const dot = (x: number, y: number, rx: number, ry: number, hl = 1) => { g.fillStyle = ink; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + 4 * hl, y - 7 * hl, 4.5 * hl, 5.5 * hl, 0, 0, 7); g.fill(); };
    if (o.closed && expr !== 'grin') for (const x of ex) {   // v6 blink: closed lids (brows + mouth of the expression stay)
      g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 15 * ek, ey + 2); g.quadraticCurveTo(x, ey + 9, x + 15 * ek, ey + 2); g.stroke(); lashes(x, ey + 8);
    }
    else if (expr === 'grin') { g.strokeStyle = ink; g.lineWidth = 9; for (const x of ex) { g.beginPath(); g.arc(x, ey + 12, 17, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); } }
    else if (expr === 'trance') for (const x of ex) {   // judge v2 (2026-11-30): hypnotised = spiral eyes
      g.fillStyle = '#fbf8f2'; g.beginPath(); g.ellipse(x, ey, 22 * ek, 24 * ek, 0, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = 3; g.stroke();
      g.strokeStyle = '#5a2a8a'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 60; i++) { const a = i * 0.32 * (x < 256 ? 1 : -1), r = 1 + i * 0.32 * ek; const px = x + Math.cos(a) * r, py = ey + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke();
    }
    else if (OLD || expr === 'neutral' || expr === 'worried') for (const x of ex) {
      const rx = expr === 'wow' ? 15 : 13 * ek, ry = expr === 'wow' ? 20 : 19 * ek;
      if (expr === 'wow') { g.fillStyle = '#fbf8f2'; g.beginPath(); g.ellipse(x, ey, rx + 9, ry + 9, 0, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = 3; g.stroke(); }
      dot(x, ey, rx, ry); lashes(x, ey);
    }
    else if (expr === 'sleep') for (const x of ex) {   // closed eyes: soft downward arcs + lashes
      g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.arc(x, ey - 6, 15 * ek, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
    }
    else if (expr === 'scared') for (const x of ex) {   // wide whites, tiny pupils
      g.fillStyle = '#fbf8f2'; g.beginPath(); g.ellipse(x, ey - 2, 21 * ek, 27 * ek, 0, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke();
      g.fillStyle = ink; g.beginPath(); g.ellipse(x + (x < 256 ? 2 : -2), ey + 1, 7, 9, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 4, ey - 3, 2.4, 0, 7); g.fill(); lashes(x, ey - 6);
    }
    else for (const x of ex) {   // angry / sad: eye clipped by a slanted lid
      const s = x < 256 ? -1 : 1, ang = expr === 'angry';
      const yo = ang ? ey - 15 : ey - 3, yi = ang ? ey - 2 : ey - 15;   // lid height at the outer / inner corner
      const xo = x + s * 30, xi = x - s * 30, cy = ang ? ey + 1 : ey + 4;
      g.save(); g.beginPath(); g.moveTo(xo, yo); g.lineTo(xi, yi); g.lineTo(xi, ey + 60); g.lineTo(xo, ey + 60); g.closePath(); g.clip();
      dot(x, cy, 13.5 * ek, 19 * ek, ang ? 0.8 : 1.15); if (!ang) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(x - 4, cy + 8, 2.6, 0, 7); g.fill(); } g.restore();
      const t = (k: number) => [xo + (xi - xo) * k, yo + (yi - yo) * k];
      const [ax, ay] = t(0.22), [bx, by] = t(0.78); g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); lashes(x, cy);
    }
    // ---- brows: short, tapered; tilt per expression (+ = inner end up)
    g.fillStyle = o.brow || ink;
    for (const x of ex) { const s = x < 256 ? -1 : 1;
      if (OLD) { const lift = expr === 'wow' ? -10 : 0; g.save(); g.translate(x + s * 2, ey - 44 + lift); g.rotate(s * -0.12);
        g.beginPath(); g.moveTo(-20, 4); g.quadraticCurveTo(0, -9, 20, 2); g.quadraticCurveTo(0, -2, -20, 4); g.lineWidth = 6.5 * (o.browW ?? 1); g.strokeStyle = o.brow || ink; g.stroke(); g.restore(); continue; }
      const P: Record<string, [number, number, number]> = {worried: [-10, 0.36, 6.5], trance: [-6, 0.1, 5.5], sleep: [4, 0.02, 6], neutral: [0, -0.05, 6.5], scared: [-14, 0.34, 6.5], angry: [8, -0.5, 9], sad: [-4, 0.4, 6.5]};
      const [lift, tilt, lw] = P[expr]; g.save(); g.translate(x + s * (expr === 'angry' ? -2 : 2), ey - 44 + lift); g.rotate(s * tilt);
      g.beginPath(); if (expr === 'angry') { g.moveTo(-22, 2); g.quadraticCurveTo(0, -5, 22, 2); } else { g.moveTo(-20, 4); g.quadraticCurveTo(0, -7, 20, 3); }
      g.lineWidth = lw * (o.browW ?? 1); g.strokeStyle = o.brow || ink; g.stroke(); g.restore(); }
    // nose hint (very subtle, like the refs' soft shading)
    g.fillStyle = 'rgba(80,30,10,0.10)'; g.beginPath(); g.ellipse(256, 290, 12, 7, 0, 0, 7); g.fill();
    // ---- mouth
    if (o.mouth) {   // v7 talking mouth: 1 = half open, 2 = open (top teeth + tongue)
      const w = o.mouth === 1 ? 20 : 25, hh = o.mouth === 1 ? 11 : 21, cy = my + 6;
      g.save(); g.beginPath(); g.ellipse(256, cy, w, hh, 0, 0, 7); g.fillStyle = '#4a1414'; g.fill(); g.clip();
      g.fillStyle = '#fbfbf6'; g.fillRect(256 - w, cy - hh, w * 2, hh * 0.45); g.fillStyle = '#d8606a'; g.beginPath(); g.ellipse(256, cy + hh, w * 0.7, hh * 0.55, 0, 0, 7); g.fill(); g.restore();
      g.beginPath(); g.ellipse(256, cy, w, hh, 0, 0, 7); g.strokeStyle = ink; g.lineWidth = 3; g.stroke(); }
    else if (expr === 'laugh' || expr === 'grin') {
      const w = expr === 'grin' ? 46 : 40, hgt = expr === 'laugh' ? 40 : 26;
      const path = () => { g.beginPath(); g.moveTo(256 - w, my - 4); g.quadraticCurveTo(256, my + 4, 256 + w, my - 4); g.bezierCurveTo(256 + w * 0.8, my + hgt * 1.25, 256 - w * 0.8, my + hgt * 1.25, 256 - w, my - 4); g.closePath(); };
      g.save(); path(); g.fillStyle = '#5a1a1a'; g.fill(); g.clip();
      g.fillStyle = '#fbfbf6'; g.fillRect(150, my - 10, 212, hgt * (expr === 'grin' ? 0.75 : 0.36) + 8);
      if (expr === 'grin') { g.strokeStyle = 'rgba(60,40,40,0.55)'; g.lineWidth = 2; for (let x = 256 - w + 13; x < 256 + w; x += 13) { g.beginPath(); g.moveTo(x, my - 6); g.lineTo(x, my + hgt); g.stroke(); } g.beginPath(); g.moveTo(200, my + hgt * 0.45); g.lineTo(312, my + hgt * 0.45); g.stroke(); }
      if (expr === 'laugh') { g.fillStyle = '#e06a70'; g.beginPath(); g.ellipse(256, my + hgt * 1.08, 24, 13, 0, 0, 7); g.fill(); }
      g.restore(); path(); g.strokeStyle = ink; g.lineWidth = 3; g.stroke();   // v5: outline the mouth (v4 stroked the tongue ellipse by mistake)
    } else if (expr === 'wow') { g.fillStyle = '#5a1a1a'; g.beginPath(); g.ellipse(256, my + 4, 14, 18, 0, 0, 7); g.fill(); g.fillStyle = '#e06a70'; g.beginPath(); g.ellipse(256, my + 14, 9, 6, 0, 0, 7); g.fill(); }
    else if (expr === 'smile') { g.strokeStyle = o.lip || ink; g.lineWidth = 6; g.beginPath(); g.moveTo(222, my - 4); g.quadraticCurveTo(256, my + 20, 290, my - 4); g.stroke(); }
    else if (expr === 'worried') { g.strokeStyle = o.lip || ink; g.lineWidth = 6; g.beginPath(); g.moveTo(230, my + 10); g.quadraticCurveTo(256, my - 4, 282, my + 10); g.stroke(); }
    else if (expr === 'trance') { g.fillStyle = '#4a1414'; g.beginPath(); g.ellipse(256, my + 6, 11, 8, 0, 0, 7); g.fill(); }
    else if (expr === 'neutral' || expr === 'sleep') { g.strokeStyle = o.lip || ink; g.lineWidth = 6; g.beginPath(); g.moveTo(234, my + 2); g.quadraticCurveTo(256, my + 6, 278, my + 2); g.stroke(); }
    else if (expr === 'sad') { g.strokeStyle = o.lip || ink; g.lineWidth = 6; g.beginPath(); g.moveTo(230, my + 12); g.bezierCurveTo(240, my - 4, 272, my - 4, 282, my + 12); g.stroke();
      g.fillStyle = 'rgba(120,190,255,0.9)'; g.beginPath(); g.moveTo(170, 262); g.bezierCurveTo(160, 282, 162, 296, 172, 296); g.bezierCurveTo(182, 296, 184, 282, 170, 262); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(168, 288, 2.5, 0, 7); g.fill(); }
    else if (expr === 'scared') {   // open, wobbly, teeth showing
      const path = () => { g.beginPath(); g.moveTo(232, my - 6); g.bezierCurveTo(244, my - 12, 268, my - 12, 280, my - 6); g.bezierCurveTo(286, my + 14, 278, my + 30, 256, my + 30); g.bezierCurveTo(234, my + 30, 226, my + 14, 232, my - 6); g.closePath(); };
      g.save(); path(); g.fillStyle = '#4a1414'; g.fill(); g.clip(); g.fillStyle = '#fbfbf6'; g.fillRect(220, my - 14, 72, 12); g.fillStyle = '#d8606a'; g.beginPath(); g.ellipse(256, my + 30, 16, 9, 0, 0, 7); g.fill(); g.restore();
      path(); g.strokeStyle = ink; g.lineWidth = 3.5; g.stroke();
      g.fillStyle = 'rgba(140,205,255,0.95)'; g.beginPath(); g.moveTo(376, 168); g.bezierCurveTo(366, 188, 368, 202, 378, 202); g.bezierCurveTo(388, 202, 390, 188, 376, 168); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(374, 194, 2.5, 0, 7); g.fill(); }
    else if (expr === 'angry') {   // gritted teeth, corners down
      const path = () => { g.beginPath(); g.moveTo(222, my + 8); g.quadraticCurveTo(256, my - 16, 290, my + 8); g.lineTo(288, my + 18); g.quadraticCurveTo(256, my + 2, 224, my + 18); g.closePath(); };
      g.save(); path(); g.fillStyle = '#fbfbf6'; g.fill(); g.clip(); g.strokeStyle = 'rgba(60,40,40,0.6)'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(220, my + 12); g.quadraticCurveTo(256, my - 8, 292, my + 12); g.stroke();
      for (let x = 234; x < 286; x += 11) { g.beginPath(); g.moveTo(x, my - 20); g.lineTo(x, my + 24); g.stroke(); } g.restore();
      path(); g.strokeStyle = ink; g.lineWidth = 4; g.stroke(); }
    if (o.mustache) { const m = o.mustache; g.fillStyle = m; g.beginPath(); g.moveTo(256, my - 26);
      g.bezierCurveTo(284, my - 42, 318, my - 34, 330, my - 8); g.bezierCurveTo(314, my - 14, 290, my - 13, 256, my - 13);
      g.bezierCurveTo(222, my - 13, 198, my - 14, 182, my - 8); g.bezierCurveTo(194, my - 34, 228, my - 42, 256, my - 26); g.fill();
      g.strokeStyle = shade(m, 0.12); g.lineWidth = 1.5; for (let x = 196; x < 318; x += 7) { g.beginPath(); g.moveTo(x, my - 30 + Math.abs(x - 256) * 0.1); g.lineTo(x + (x - 256) * 0.06, my - 15); g.stroke(); } }
  });
}

// ---------------------------------------------------------------- geometry helpers
const GEO = new Map<string, THREE.BufferGeometry>();
const cached = (k: string, f: () => THREE.BufferGeometry) => { if (!GEO.has(k)) GEO.set(k, f()); return GEO.get(k)!; };
const rb = (w: number, h: number, d: number, r: number) => cached(`rb${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)}`,
  () => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)));
function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; return o;
}
/** hinge filler: cylinder along x, fills the elbow / knee when the joint bends */
const hinge = (w: number, d: number) => cached(`hinge${w},${d}`, () => { const g = new THREE.CylinderGeometry(d / 2, d / 2, w, 24); g.rotateZ(Math.PI / 2); return g; });
const sePow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
type Ring = {y: number; rx: number; rz: number};
/** superellipse loft: rings of (y, rx, rz), closed at both ends when a ring radius is 0. Optional per-vertex displacement.
 *  th0/th1 limit the angular range (0 = front +z); uv = planar front projection when planar is given, else (theta, ring). */
function loft(rings: Ring[], n = 3, seg = 64, opt: {th0?: number; th1?: number; planar?: [number, number, number]; disp?: (th: number, t: number, p: THREE.Vector3, nrm: THREE.Vector3) => number} = {}) {
  const th0 = opt.th0 ?? -Math.PI, th1 = opt.th1 ?? Math.PI, full = opt.th0 === undefined, cols = full ? seg : seg + 1;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], e = 2 / n;
  const P = new THREE.Vector3(), N = new THREE.Vector3();
  const mx = Math.max(...rings.map((r) => r.rx)) || 1, mz = Math.max(...rings.map((r) => r.rz)) || 1, my = Math.max(...rings.map((r) => Math.abs(r.y))) || 1;
  for (let j = 0; j < rings.length; j++) for (let i = 0; i < cols; i++) {
    const th = th0 + (th1 - th0) * (i / seg), s = Math.sin(th), c = Math.cos(th), r = rings[j];
    P.set(r.rx * sePow(s, e), r.y, r.rz * sePow(c, e));
    if (opt.disp) { N.set(P.x / (mx * mx), P.y / (my * my), P.z / (mz * mz)); if (N.lengthSq() < 1e-10) N.set(0, 1, 0); N.normalize();
      P.addScaledVector(N, opt.disp(th, j / (rings.length - 1), P, N)); }
    pos.push(P.x, P.y, P.z);
    if (opt.planar) uv.push(0.5 + P.x / opt.planar[0], 0.5 + (P.y - opt.planar[2]) / opt.planar[1]); else uv.push(i / seg, j / (rings.length - 1));
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * cols + i, b = j * cols + (full ? (i + 1) % seg : i + 1), c2 = a + cols, d = b + cols; idx.push(a, b, c2, b, d, c2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** rounded-cylinder profile rings for a head-like volume (bottom fillet bb, top fillet bt), height h, half sizes rx, rz */
function capsRings(rx: number, rz: number, h: number, bb: number, bt: number, steps = 7, mid = 6): Ring[] {
  const R: Ring[] = [{y: -h / 2, rx: 0, rz: 0}, {y: -h / 2, rx: (rx - bb) * 0.5, rz: (rz - bb) * 0.5}];
  for (let i = 0; i <= steps; i++) { const a = -Math.PI / 2 + (i / steps) * Math.PI / 2; R.push({y: -h / 2 + bb + Math.sin(a) * bb, rx: rx - bb + Math.cos(a) * bb, rz: rz - bb + Math.cos(a) * bb}); }
  for (let i = 1; i < mid; i++) { const y = -h / 2 + bb + (h - bb - bt) * (i / mid); R.push({y, rx, rz}); }
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; R.push({y: h / 2 - bt + Math.sin(a) * bt, rx: rx - bt + Math.cos(a) * bt, rz: rz - bt + Math.cos(a) * bt}); }
  R.push({y: h / 2, rx: (rx - bt) * 0.5, rz: (rz - bt) * 0.5}, {y: h / 2, rx: 0, rz: 0}); return R;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- hair: sculpted shell + tufts
type HairSpec = {color: string; front: number; side: number; back: number; thick: number; clumps: number; clumpAmp: number; lift?: number; part?: number; spikes?: number; fringe?: number};
/** hairline height (head-normalised y, -1 chin .. 1 crown) as a function of angle th (0 = front) */
const hairline = (h: HairSpec, th: number) => { const a = Math.abs(th) / Math.PI;   // 0 front .. 1 back
  const side = Math.exp(-(((a - 0.5) / 0.17) ** 2));
  return h.front * (1 - smooth(0.12, 0.42, a)) + h.back * smooth(0.55, 0.85, a) + h.side * smooth(0.12, 0.42, a) * (1 - smooth(0.55, 0.85, a)) - side * 0.05; };
function hairMesh(h: HairSpec, W: number, D: number, H: number) {
  const m = fab(h.color, 'hair', 3, 0.03, 0.5);
  const rings = capsRings(W / 2 + 0.005, D / 2 + 0.005, H + 0.01, 0.2, 0.3, 16, 36);
  const g = loft(rings, 2.7, 160, {disp: (th, _t, p) => {
    const yn = p.y / (H / 2), hl = hairline(h, th), mask = smooth(hl - 0.04, hl + 0.06, yn);
    if (mask <= 0) return -0.06;
    const crown = smooth(0.2, 1.0, yn);
    let cl = Math.abs(Math.sin(th * h.clumps * 0.5 + Math.sin(yn * 3 + th * 2) * 0.6)); cl = 1 - (1 - cl) ** 2;
    const front = Math.max(0, Math.cos(th)) * (h.lift ?? 0) * smooth(0.3, 0.9, yn);
    const part = h.part !== undefined ? -0.05 * Math.exp(-(((th - h.part) / 0.08) ** 2)) * crown : 0;
    return -0.06 + mask * (0.06 + h.thick * (0.55 + 0.45 * crown) + h.clumpAmp * cl + front + part);
  }});
  const o = mesh(g, m); return o;
}
/** a fat, slightly curved hair tuft (spike), base radius r, length len, rooted at p pointing along dir */
function tuft(m: THREE.Material, r: number, len: number, p: [number, number, number], dir: [number, number, number]) {
  const g = cached(`tuft${r.toFixed(3)},${len.toFixed(3)}`, () => { const R: Ring[] = []; for (let i = 0; i <= 8; i++) { const t = i / 8; R.push({y: t * len, rx: r * (1 - t) ** 0.8 + 0.004, rz: r * 0.7 * (1 - t) ** 0.8 + 0.004}); }
    const gg = loft(R, 2.2, 12); const a = gg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) { const y = a.getY(i); a.setZ(i, a.getZ(i) - (y / len) ** 2 * len * 0.25); } gg.computeVertexNormals(); return gg; });
  const o = mesh(g, m, ...p); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()); return o;
}

// ---------------------------------------------------------------- specs
type Spec = {stud: number; legH: number; torsoH: number; torsoW: number; depth: number; arm: number; headW: number; headD: number; headH: number;
  skin: string; stepLen: number; face: FaceO; hair: HairSpec; lowH: number; hipSway: number; ankle?: number;
  head?: (h: HeadB) => void;   // extra hair pieces / hats / glasses
  build: (b: Builder) => void};
type Builder = {chest: THREE.Group; hips: THREE.Group; head: THREE.Group; up: [THREE.Group, THREE.Group]; fore: [THREE.Group, THREE.Group]; hand: [THREE.Group, THREE.Group];
  thigh: [THREE.Group, THREE.Group]; shin: [THREE.Group, THREE.Group]; foot: [THREE.Group, THREE.Group]; s: Spec; L: Lens};
type Lens = {upL: number; foreL: number; handL: number; T: number; S: number; ankle: number; hipDrop: number; shoeL: number};

/** a front-face decal plane (stitching, pocket outlines, seams) painted on a transparent canvas */
function decal(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D, W: number, H: number) => void, x: number, y: number, z: number) {
  const t = canvasTex('decal' + key, 256, Math.round(256 * h / w), paint);
  const m = new THREE.MeshStandardMaterial({map: t, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2});
  const o = new THREE.Mesh(cached(`plane${w},${h}`, () => new THREE.PlaneGeometry(w, h)), m); o.position.set(x, y, z); o.receiveShadow = true; return o;
}
const dash = (g: CanvasRenderingContext2D, col: string, wdt: number, pts: number[][], seg = [7, 5]) => { g.strokeStyle = col; g.lineWidth = wdt; g.setLineDash(seg); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); g.setLineDash([]); };

/** horizontal stripes (bands per stud of height = density); dressLimbs/fit() re-tile it per mesh so the band width stays constant */
function stripes(a: string, bcol: string, density: number, kind: Weave = 'cotton') {
  const key = 'str' + a + bcol + density; if (MATS.has(key)) return MATS.get(key)!;
  const t = canvasTex(key, 64, 128, (g, w, h) => { g.drawImage(weave(a, kind).image as HTMLCanvasElement, 0, 0, w, h); g.fillStyle = bcol; g.fillRect(0, h / 2, w, h / 2);
    g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(0, h / 2, w, 2); g.fillRect(0, 0, w, 2); });
  const m = new THREE.MeshStandardMaterial({map: t, bumpMap: weave(a, kind, true), bumpScale: 0.01, roughness: 0.8, metalness: 0}); m.userData.density = density; MATS.set(key, m); return m;
}
/** a material fitted to a mesh of height h (only matters for stripes) */
function fit(m: THREE.Material, h: number) {
  const d = (m as THREE.MeshStandardMaterial).userData?.density; if (!d) return m;
  const n = Math.max(1, Math.round(h * d)), key = (m as any).uuid + n; if (MATS.has(key)) return MATS.get(key)!;
  const c = (m as THREE.MeshStandardMaterial).clone(); c.map = c.map!.clone(); c.map.repeat.set(1, n); c.map.needsUpdate = true; MATS.set(key, c); return c;
}
/** a painted (canvas) material for prints / logos / patterned panels */
function paint(key: string, w: number, h: number, f: (g: CanvasRenderingContext2D, w: number, h: number) => void, rough = 0.8) {
  if (MATS.has('p' + key)) return MATS.get('p' + key)!;
  const m = new THREE.MeshStandardMaterial({map: canvasTex('paint' + key, w, h, f), roughness: rough, metalness: 0}); MATS.set('p' + key, m); return m;
}

/** generic sleeve / cuff / hand / leg / shoe dressing shared by all characters.
 *  v5 options: sleeveL (short sleeves: fraction of the upper arm covered, skin below), shin (bare legs under shorts: material below the hem),
 *  shortsL (fraction of the thigh covered), sock, highTop (high-top sneaker collar), stripes via fit() */
type Dress = {sleeve: THREE.Material; cuff?: THREE.Material; cuffH?: number; pants: THREE.Material; hem?: THREE.Material; shoe: THREE.Material; sole: string; soleStripe?: string; shoeToe?: string; laces?: string;
  sleeveL?: number; sleeveHem?: THREE.Material; shortsL?: number; shortsHem?: THREE.Material; sock?: THREE.Material; highTop?: THREE.Material};
function dressLimbs(b: Builder, o: Dress) {
  const {s, L} = b, w = s.arm, d = s.depth * 0.98, skin = fab(s.skin, 'skin', 1, 0.002, 0.55), lw = s.torsoW / 2 - 0.02, ld = s.depth * 0.96;
  for (let i = 0; i < 2; i++) {
    // upper arm: from shoulder top (+0.45w above the pivot) to just past the elbow
    if (o.sleeveL === undefined) {
      const h = L.upL + 0.45 * w + 0.1; b.up[i].add(mesh(rb(w, h, d, 0.09), fit(o.sleeve, h), 0, (0.45 * w - L.upL - 0.1) / 2, 0));
      b.up[i].add(mesh(hinge(w * 0.985, d * 0.985), o.sleeve, 0, -L.upL, 0));
      const cuffH = o.cuffH ?? 0.2, fh = L.foreL - cuffH * 0.5 + 0.1;
      b.fore[i].add(mesh(rb(w * 0.985, fh, d * 0.985, 0.08), fit(o.sleeve, fh), 0, 0.1 - fh / 2, 0));
      if (o.cuff) b.fore[i].add(mesh(rb(w * 1.02, cuffH, d * 1.02, 0.06), o.cuff, 0, -L.foreL + cuffH * 0.35, 0));
    } else {   // short sleeve: sleeve block from the shoulder top, bare arm below
      const top = 0.45 * w, y1 = -L.upL * o.sleeveL, sh = top - y1;
      b.up[i].add(mesh(rb(w * 1.02, sh, d * 1.02, 0.09), fit(o.sleeve, sh), 0, top - sh / 2, 0));
      if (o.sleeveHem) b.up[i].add(mesh(rb(w * 1.05, 0.12, d * 1.05, 0.05), o.sleeveHem, 0, y1 + 0.05, 0));
      const ah = y1 + 0.05 + L.upL + 0.1; b.up[i].add(mesh(rb(w * 0.94, ah, d * 0.94, 0.09), skin, 0, y1 + 0.05 - ah / 2, 0));
      b.up[i].add(mesh(hinge(w * 0.93, d * 0.93), skin, 0, -L.upL, 0));
      b.fore[i].add(mesh(rb(w * 0.93, L.foreL + 0.1, d * 0.93, 0.08), skin, 0, 0.1 - (L.foreL + 0.1) / 2, 0));
    }
    // hand: slightly smaller block + thumb nub (R15 hand), rounded
    b.hand[i].add(mesh(rb(w * 0.66, L.handL, d * 0.8, 0.15), skin, 0, -L.handL / 2 + 0.05, 0));
    b.hand[i].add(mesh(rb(w * 0.3, L.handL * 0.45, d * 0.26, 0.1), skin, (i === 0 ? -1 : 1) * w * 0.12, -L.handL * 0.25, d * 0.4, 0.25));
    // legs
    if (o.shortsL === undefined) {
      const th = L.T + 0.45; b.thigh[i].add(mesh(rb(lw, th, ld, 0.08), fit(o.pants, th), 0, (0.35 - L.T - 0.1) / 2, 0));
      b.thigh[i].add(mesh(hinge(lw * 0.985, ld * 0.985), o.pants, 0, -L.T, 0));
      const sh = L.S + 0.12; b.shin[i].add(mesh(rb(lw * 0.985, sh, ld * 0.985, 0.08), fit(o.pants, sh), 0, 0.1 - sh / 2, 0));
      if (o.hem) b.shin[i].add(mesh(rb(lw * 1.03, 0.16, ld * 1.03, 0.06), o.hem, 0, -L.S + 0.12, 0));
    } else {   // shorts: pants to the hem, bare leg (+ sock) below
      const y1 = -L.T * o.shortsL, th = 0.35 - y1; b.thigh[i].add(mesh(rb(lw * 1.02, th, ld * 1.02, 0.08), o.pants, 0, 0.35 - th / 2, 0));
      if (o.shortsHem) b.thigh[i].add(mesh(rb(lw * 1.05, 0.12, ld * 1.05, 0.05), o.shortsHem, 0, y1 + 0.05, 0));
      const kh = y1 + L.T + 0.1; b.thigh[i].add(mesh(rb(lw * 0.9, kh, ld * 0.9, 0.08), skin, 0, y1 - kh / 2 + 0.02, 0));
      b.thigh[i].add(mesh(hinge(lw * 0.89, ld * 0.89), skin, 0, -L.T, 0));
      b.shin[i].add(mesh(rb(lw * 0.89, L.S + 0.12, ld * 0.89, 0.08), skin, 0, 0.1 - (L.S + 0.12) / 2, 0));
      if (o.sock) b.shin[i].add(mesh(rb(lw * 0.93, 0.42, ld * 0.93, 0.06), o.sock, 0, -L.S + 0.18, 0));
    }
    // shoe (foot group origin = ankle): upper + layered sole, toe cap
    const sh = L.ankle, sl = L.shoeL, f = b.foot[i], back = ld / 2 + 0.03;
    f.add(mesh(rb(lw * 1.04, sh + 0.12, sl, 0.12), o.shoe, 0, -sh / 2 + 0.06, sl / 2 - back));
    if (o.highTop) f.add(mesh(rb(lw * 1.06, 0.36, ld * 1.08, 0.08), o.highTop, 0, 0.14, 0));
    f.add(mesh(rb(lw * 1.045, sh * 0.42, sl + 0.03, 0.07), mat(o.sole, 0.7), 0, -sh + sh * 0.21, sl / 2 - back + 0.005));
    if (o.soleStripe) f.add(mesh(rb(lw * 1.05, sh * 0.07, sl + 0.04, 0.02), mat(o.soleStripe, 0.6), 0, -sh + sh * 0.27, sl / 2 - back + 0.005));
    if (o.shoeToe) f.add(mesh(rb(lw * 0.9, sh * 0.55, 0.3, 0.12), mat(o.shoeToe, 0.5), 0, -sh * 0.55, sl - back - 0.12));
    if (o.laces) for (let k = 0; k < 3; k++) f.add(mesh(rb(lw * 0.5, 0.035, 0.05, 0.015), mat(o.laces, 0.6), 0, -0.02 - k * 0.0 + 0.02, ld / 2 + 0.03 - back + 0.05 + k * 0.12, 0.5));
  }
}

// ---------------------------------------------------------------- head accessories (v5)
type HeadB = {head: THREE.Group; hairM: THREE.Material; s: Spec; Hh: number};
/** open-bottom rounded shell (hats): superellipse section like the head, y from -h/2 .. h/2 */
const hatShell = (key: string, rx: number, rz: number, h: number, bt: number, disp?: (th: number, t: number) => number) =>
  cached('hat' + key, () => loft(capsRings(rx, rz, h, 0.015, bt, 8, 4).slice(2), 2.7, 72, disp ? {disp: (th, t) => disp(th, t)} : {}));
const dsided = (m: THREE.MeshStandardMaterial) => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };
/** head-local position of a face-canvas point, sitting dz in front of the face surface */
function facePt(s: Spec, px: number, py: number, dz = 0): [number, number, number] {
  const [tx, ty] = FACE_T(px, py), x = (tx / 512 - 0.5) * s.headW * 1.02, y = (0.5 - ty / 512) * s.headH * 1.02 - 0.02, rx = s.headW / 2, rz = s.headD / 2;
  return [x, y, rz * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / rx, 2.7)), 1 / 2.7) + dz];
}
function glasses(hb: HeadB, col: string, r: number) {
  const {s, head} = hb, m = mat(col, 0.3); m.metalness = 0.6;
  const ring = cached('gl' + r, () => new THREE.TorusGeometry(r, 0.02, 10, 40));
  const P = [facePt(s, 182, 238, 0.06), facePt(s, 330, 238, 0.06)];
  for (const p of P) head.add(mesh(ring, m, p[0], p[1], p[2]));
  const lens = new THREE.MeshStandardMaterial({color: '#dfeeff', transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2, depthWrite: false});
  for (const p of P) head.add(mesh(cached('lens' + r, () => new THREE.CircleGeometry(r, 32)), lens, p[0], p[1], p[2]));
  head.add(mesh(cached('glb' + r, () => new THREE.TorusGeometry(Math.abs(P[0][0]) - r, 0.016, 8, 16, Math.PI)), m, 0, P[0][1] + 0.0, P[0][2] - 0.01));   // bridge
  const ax = Math.abs(P[0][0]) + r, sxw = s.headW / 2 - 0.03, z0 = P[0][2], len = z0 + 0.05;
  for (const sx of [-1, 1]) {
    head.add(mesh(rb(sxw - ax + 0.03, 0.03, 0.03, 0.01), m, sx * (ax + sxw) / 2, P[0][1] + 0.02, z0));   // hinge piece to the side
    head.add(mesh(rb(0.03, 0.035, len, 0.012), m, sx * sxw, P[0][1] + 0.02, z0 - len / 2)); }       // temple back to the ear
}


const SPECS: Record<RWho, Spec> = {
  kid: {stud: 0.285, legH: 2.15, torsoH: 1.7, torsoW: 1.92, depth: 1.0, arm: 0.98, headW: 1.36, headD: 1.2, headH: 1.36, lowH: 0.26, hipSway: 1.1,
    skin: '#bf8a66', stepLen: 0.5, face: {freckles: true, brow: '#2a1a10'}, ankle: 0.3,
    hair: {color: '#3a2416', front: 0.5, side: 0.15, back: -0.45, thick: 0.1, clumps: 26, clumpAmp: 0.07, lift: 0.12, spikes: 7},
    head: ({head, hairM, s, Hh}) => { seed = 11;   // messy spiky top
      for (let i = 0; i < (s.hair.spikes ?? 0); i++) { const a = -0.9 + (i / 8) * 1.8 + (rnd() - 0.5) * 0.2, r = 0.22 + rnd() * 0.25;
        head.add(tuft(hairM, 0.17 + rnd() * 0.05, 0.24 + rnd() * 0.14, [Math.sin(a) * r * 1.2, Hh + 0.06, Math.cos(a) * r * 0.5 - 0.05], [Math.sin(a) * 0.6, 1, (rnd() - 0.6) * 0.8])); }
      for (let i = 0; i < 4; i++) { const x = -0.36 + i * 0.24; head.add(tuft(hairM, 0.15, 0.24 + rnd() * 0.08, [x, Hh * 0.74, s.headD / 2 - 0.04], [x * 0.5, -1, 0.55])); }   // fringe flicks
    },
    build: (b) => {
      const {chest, hips, s} = b, hoodie = fab('#7b3fc4', 'knit', 3, 0.02), rib = fab('#6a32b0', 'rib', 3, 0.03), jeans = fab('#3f5f9a', 'denim', 2, 0.015), W = s.torsoW, D = s.depth;
      const upH = s.torsoH - s.lowH;
      chest.add(mesh(rb(W, upH + 0.1, D, 0.1), hoodie, 0, upH / 2 - 0.05, 0));
      hips.add(mesh(rb(W * 1.015, s.lowH + 0.06, D * 1.03, 0.07), rib, 0, s.lowH / 2 - 0.03, 0));   // ribbed hem (lower torso)
      hips.add(mesh(rb(W * 0.99, 0.32, D * 0.97, 0.06), jeans, 0, -0.12, 0));   // jeans waist under the hem
      // kangaroo pocket: raised panel with stitched edge
      chest.add(mesh(rb(W * 0.62, upH * 0.3, 0.06, 0.03), fab('#7238b8', 'knit', 1, 0.02), 0, upH * 0.2, D / 2 + 0.005));
      chest.add(decal('kidpocket', W * 0.64, upH * 0.32, (g, w, h) => { g.strokeStyle = 'rgba(40,10,70,0.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, 6); g.lineTo(6, h - 6); g.moveTo(w - 30, 6); g.lineTo(w - 6, h - 6); g.stroke(); dash(g, 'rgba(230,210,255,0.5)', 2, [[12, h - 12], [w - 12, h - 12]]); }, 0, upH * 0.2, D / 2 + 0.04));
      // hood bunched behind the neck + collar opening
      const hood = mesh(rb(W * 0.72, 0.36, 0.5, 0.16), hoodie, 0, upH - 0.02, -D * 0.33, -0.25); chest.add(hood);
      chest.add(mesh(rb(W * 0.5, 0.12, 0.3, 0.05), fab('#6a32b0', 'knit', 1), 0, upH + 0.01, D * 0.12));
      // drawstrings with aglets
      for (const x of [-0.2, 0.2]) { chest.add(mesh(rb(0.06, 0.62, 0.05, 0.02), mat('#f3efe6', 0.7), x, upH * 0.72, D / 2 + 0.035, 0.05));
        chest.add(mesh(rb(0.075, 0.1, 0.07, 0.02), mat('#cfc9bd', 0.4), x, upH * 0.72 - 0.34, D / 2 + 0.05)); }
      dressLimbs(b, {sleeve: hoodie, cuff: rib, cuffH: 0.24, pants: jeans, hem: fab('#4a6aa6', 'denim', 1, 0.015), shoe: fab('#f2f0ec', 'leather', 1, 0.005), sole: '#ffffff', soleStripe: '#d8423a', shoeToe: '#e8e5df', laces: '#d8423a'});
      // jeans stitching on thighs
      for (let i = 0; i < 2; i++) b.thigh[i].add(decal('kidjeans' + i, s.torsoW / 2 - 0.04, 0.6, (g, w, h) => { const s2 = i === 0 ? 1 : -1, x0 = s2 > 0 ? w - 6 : 6;
        dash(g, '#d89a3a', 3, [[x0, 0], [x0, h]]); dash(g, '#d89a3a', 3, s2 > 0 ? [[w * 0.45, 0], [w * 0.55, h * 0.45], [w - 6, h * 0.55]] : [[w * 0.55, 0], [w * 0.45, h * 0.45], [6, h * 0.55]]); }, 0, 0.05, s.depth * 0.48 + 0.005));
    }},
  dad: {stud: 0.345, legH: 1.95, torsoH: 2.05, torsoW: 2.05, depth: 1.02, arm: 1.0, headW: 1.26, headD: 1.16, headH: 1.3, lowH: 0.26, hipSway: 0.7,
    skin: '#93624a', stepLen: 0.56, face: {mustache: '#22160f', brow: '#22160f'},
    hair: {color: '#2a1d14', front: 0.68, side: 0.48, back: -0.3, thick: 0.03, clumps: 46, clumpAmp: 0.025, lift: 0.16, part: 0.55},
    head: ({head, hairM, s, Hh}) => {   // combed-back quiff
      head.add(mesh(cached('quiff', () => loft(capsRings(s.headW * 0.42, 0.34, 0.24, 0.1, 0.11), 2.4, 40)), hairM, 0.06, Hh + 0.02, s.headD * 0.16, 0.3, 0, -0.06)); },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const jacket = fab('#3c6e5a', 'twill', 3, 0.02), tee = fab('#ece6d8', 'cotton', 2, 0.01), trousers = fab('#5a4230', 'twill', 2, 0.015), patch = fab('#b8683a', 'tweed', 1, 0.02);
      chest.add(mesh(rb(W * 0.97, upH + 0.08, D * 0.95, 0.1), tee, 0, upH / 2 - 0.04, 0));
      chest.add(mesh(rb(W, upH + 0.1, D * 0.9, 0.1), jacket, 0, upH / 2 - 0.05, -0.06));   // back + sides
      for (const sx of [-1, 1]) {
        chest.add(mesh(rb(W * 0.32, upH + 0.1, 0.14, 0.05), jacket, sx * W * 0.34, upH / 2 - 0.05, D / 2 - 0.04));   // front panels (open jacket)
        chest.add(mesh(rb(0.3, upH * 0.45, 0.07, 0.04), fab('#356350', 'twill', 1, 0.02), sx * W * 0.21, upH * 0.76, D / 2 + 0.05, 0, 0, sx * 0.3));   // lapels
        chest.add(mesh(rb(0.5, 0.07, 0.06, 0.02), mat('#2d5546'), sx * W * 0.34, upH * 0.28, D / 2 + 0.04));   // pocket flaps
      }
      chest.add(mesh(rb(0.36, 0.34, 0.04, 0.03), patch, W * 0.3, upH * 0.55, D / 2 + 0.04, 0, 0, 0.08));   // patches (ref)
      chest.add(mesh(rb(W * 1.02, 0.16, 0.5, 0.06), jacket, 0, upH + 0.02, -D * 0.28));   // collar at the back
      hips.add(mesh(rb(W * 0.98, s.lowH + 0.06, D * 0.96, 0.06), trousers, 0, s.lowH / 2 - 0.03, 0));
      hips.add(mesh(rb(W * 1.0, 0.15, D * 0.98, 0.04), mat('#2a1d15', 0.4), 0, s.lowH - 0.02, 0));   // belt
      hips.add(mesh(rb(0.24, 0.15, 0.05, 0.02), mat('#c9a24e', 0.3), 0, s.lowH - 0.02, D * 0.49 + 0.02));
      hips.add(mesh(rb(W * 1.0, s.lowH + 0.1, D * 0.9, 0.08), jacket, 0, s.lowH / 2 + 0.02, -0.06));   // jacket hem round the hips
      for (const sx of [-1, 1]) hips.add(mesh(rb(W * 0.32, s.lowH + 0.1, 0.14, 0.05), jacket, sx * W * 0.34, s.lowH / 2 + 0.02, D / 2 - 0.04));
      dressLimbs(b, {sleeve: jacket, cuff: fab('#335f4d', 'twill', 1), cuffH: 0.14, pants: trousers, shoe: fab('#3a2a20', 'leather', 1, 0.008), sole: '#efe9df', soleStripe: '#a8a097'});
      b.thigh[0].add(mesh(rb(0.32, 0.3, 0.04, 0.03), fab('#7d7a52', 'tweed', 1), 0.1, -0.7, s.depth * 0.48 + 0.01));
      for (let i = 0; i < 2; i++) b.shin[i].add(decal('dadcrease' + i, s.torsoW / 2 - 0.04, 0.8, (g, w, h) => { g.strokeStyle = 'rgba(30,20,10,0.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); }, 0, -0.45, s.depth * 0.48 + 0.005));
    }},
  mom: {stud: 0.33, legH: 1.9, torsoH: 1.85, torsoW: 1.9, depth: 0.95, arm: 0.9, headW: 1.24, headD: 1.14, headH: 1.28, lowH: 0.3, hipSway: 1.6,
    skin: '#e2b496', stepLen: 0.5, face: {lashes: true, blush: true, brow: '#5a2a16', lip: '#b02a3a'},
    hair: {color: '#8a3c1c', front: 0.55, side: -0.55, back: -0.8, thick: 0.13, clumps: 22, clumpAmp: 0.05, lift: 0.08, part: -0.45, fringe: 1},
    head: ({head, hairM, s, Hh}) => {
      head.add(mesh(cached('bun', () => loft(capsRings(0.32, 0.3, 0.5, 0.2, 0.2), 2, 32, {disp: (th) => 0.03 * Math.abs(Math.sin(th * 6))})), hairM, 0, Hh + 0.12, -s.headD * 0.25, -0.5));
      head.add(mesh(new THREE.TorusGeometry(0.25, 0.06, 10, 24), mat('#f0c24a', 0.4), 0, Hh + 0.0, -s.headD * 0.22, -0.5 - Math.PI / 2));
      head.add(mesh(cached('fringe', () => loft(capsRings(s.headW * 0.36, 0.2, 0.34, 0.1, 0.15), 2.4, 32)), hairM, -0.2, Hh * 0.72, s.headD * 0.38, 0.3, 0, 0.32)); },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const card = fab('#d94d45', 'cable', 2, 0.03), top = fab('#f0c24a', 'cotton', 2, 0.01), rib = fab('#c4423b', 'rib', 3, 0.03), skirtM = fab('#2a9d8f', 'twill', 3, 0.012);
      chest.add(mesh(rb(W * 0.97, upH + 0.08, D * 0.95, 0.1), top, 0, upH / 2 - 0.04, 0));
      chest.add(mesh(rb(W, upH + 0.1, D * 0.9, 0.1), card, 0, upH / 2 - 0.05, -0.05));
      for (const sx of [-1, 1]) { chest.add(mesh(rb(W * 0.29, upH + 0.1, 0.12, 0.05), card, sx * W * 0.36, upH / 2 - 0.05, D / 2 - 0.03));
        chest.add(mesh(rb(0.09, upH + 0.1, 0.13, 0.03), rib, sx * W * 0.22, upH / 2 - 0.05, D / 2 - 0.025)); }   // button bands
      for (let i = 0; i < 3; i++) chest.add(mesh(cached('btn', () => { const g = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16); g.rotateX(Math.PI / 2); return g; }), mat('#fff4d6', 0.3), W * 0.22, upH * (0.78 - i * 0.26), D / 2 + 0.05));
      chest.add(mesh(new THREE.TorusGeometry(0.26, 0.025, 8, 32, Math.PI), mat('#f3e6c0', 0.25), 0, upH - 0.02, D / 2 + 0.02, 0, 0, Math.PI));   // necklace
      chest.add(mesh(rb(W * 0.95, 0.14, 0.45, 0.06), card, 0, upH + 0.02, -D * 0.27));
      hips.add(mesh(rb(W * 1.01, s.lowH + 0.06, D * 0.98, 0.06), rib, 0, s.lowH / 2 - 0.03, -0.02));   // cardigan hem
      // A-line skirt (flare wide enough for the thighs at full stride)
      const R: Ring[] = []; const sk = 0.8; for (let i = 0; i <= 8; i++) { const t = i / 8; R.push({y: -t * sk, rx: W / 2 + 0.03 + t * 0.14, rz: D / 2 + 0.04 + t * 0.14}); }
      R.unshift({y: 0, rx: 0, rz: 0}); R.push({y: -sk - 0.01, rx: W / 2 + 0.15, rz: D / 2 + 0.16}, {y: -sk + 0.06, rx: W / 2 - 0.1, rz: D / 2 - 0.1}); R.reverse();
      const skirt = mesh(loft(R, 3.2, 64), skirtM, 0, 0.02, 0); skirt.name = 'skirt'; skirt.userData.base = (skirt.geometry.attributes.position.array as Float32Array).slice(); skirt.userData.len = sk; hips.add(skirt);
      hips.add(mesh(rb(W * 1.0, 0.1, D * 1.0, 0.04), mat('#1f7a6f', 0.6), 0, 0.0, 0));
      dressLimbs(b, {sleeve: card, cuff: rib, cuffH: 0.2, pants: fab('#3a3550', 'cotton', 2, 0.01), shoe: fab('#c63c36', 'leather', 1, 0.008), sole: '#f4efe6', shoeToe: '#b43430'});
    }},
  // ======================================================== v5 cast
  leo: {stud: 0.245, legH: 1.62, torsoH: 1.42, torsoW: 1.84, depth: 0.98, arm: 0.92, headW: 1.46, headD: 1.28, headH: 1.44, lowH: 0.24, hipSway: 1.2,
    skin: '#f1c7a4', stepLen: 0.38, ankle: 0.28, face: {blush: true, brow: '#a06a2a', eyeK: 1.1},
    hair: {color: '#e0a64a', front: 0.42, side: 0.1, back: -0.45, thick: 0.1, clumps: 22, clumpAmp: 0.08, lift: 0.1},
    head: ({head, hairM, s, Hh}) => { seed = 31;   // messy bed-head: tufts every which way
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + rnd() * 0.4, r = 0.18 + rnd() * 0.3;
        head.add(tuft(hairM, 0.16 + rnd() * 0.06, 0.32 + rnd() * 0.2, [Math.sin(a) * r * 1.1, Hh + 0.05, Math.cos(a) * r * 0.8 - 0.05], [Math.sin(a) * 0.9 + (rnd() - 0.5) * 0.6, 1, Math.cos(a) * 0.7])); }
      for (let i = 0; i < 5; i++) { const x = -0.44 + i * 0.22; head.add(tuft(hairM, 0.14, 0.2 + rnd() * 0.1, [x, Hh * 0.72, s.headD / 2 - 0.05], [x * 0.9 + (rnd() - 0.5) * 0.5, -1, 0.6])); }
      for (const sx of [-1, 1]) for (const dz of [-0.25, 0.1]) head.add(tuft(hairM, 0.14, 0.3, [sx * (s.headW / 2 - 0.02), Hh * 0.5, dz], [sx, 0.45, dz - 0.1])); },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const tee = fab('#ffcf2e', 'cotton', 2, 0.01), rib = fab('#f2b91c', 'rib', 3, 0.02), shorts = fab('#e0453a', 'twill', 2, 0.012);
      chest.add(mesh(rb(W, upH + 0.1, D, 0.1), tee, 0, upH / 2 - 0.05, 0));
      hips.add(mesh(rb(W * 1.012, s.lowH + 0.08, D * 1.02, 0.07), tee, 0, s.lowH / 2 - 0.02, 0));
      hips.add(mesh(rb(W * 0.99, 0.32, D * 0.97, 0.06), shorts, 0, -0.12, 0));
      chest.add(mesh(rb(W * 0.5, 0.09, D * 0.6, 0.04), rib, 0, upH + 0.0, 0.02));   // crew neck
      // print: rocket + stars
      chest.add(decal('leorocket', W * 0.8, upH * 0.78, (g, w, h) => {
        g.fillStyle = '#ffffff'; for (const [x, y, r] of [[40, 50, 14], [210, 40, 10], [220, 170, 12], [36, 190, 9]]) { g.save(); g.translate(x, y); g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.restore(); }
        g.save(); g.translate(w / 2, h / 2 + 4); g.rotate(0.55);
        g.fillStyle = '#ff8a1c'; g.beginPath(); g.moveTo(-16, 46); g.quadraticCurveTo(0, 100, 16, 46); g.fill(); g.fillStyle = '#ffe14a'; g.beginPath(); g.moveTo(-9, 46); g.quadraticCurveTo(0, 80, 9, 46); g.fill();
        g.fillStyle = '#e53b30'; g.beginPath(); g.moveTo(-26, 20); g.lineTo(-44, 52); g.lineTo(-22, 46); g.fill(); g.beginPath(); g.moveTo(26, 20); g.lineTo(44, 52); g.lineTo(22, 46); g.fill();
        g.fillStyle = '#f7f7f7'; g.beginPath(); g.moveTo(-26, 48); g.lineTo(-26, -20); g.quadraticCurveTo(-24, -60, 0, -82); g.quadraticCurveTo(24, -60, 26, -20); g.lineTo(26, 48); g.closePath(); g.fill();
        g.strokeStyle = '#1d3f8a'; g.lineWidth = 5; g.stroke();
        g.fillStyle = '#e53b30'; g.beginPath(); g.moveTo(-17, -46); g.quadraticCurveTo(0, -56, 17, -46); g.quadraticCurveTo(12, -66, 0, -82); g.quadraticCurveTo(-12, -66, -17, -46); g.fill();
        g.fillStyle = '#3a8ef0'; g.beginPath(); g.arc(0, -10, 13, 0, 7); g.fill(); g.strokeStyle = '#1d3f8a'; g.lineWidth = 5; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(-4, -14, 4, 0, 7); g.fill();
        g.restore(); }, 0, upH * 0.5, D / 2 + 0.006));
      dressLimbs(b, {sleeve: tee, sleeveL: 0.5, sleeveHem: rib, pants: shorts, shortsL: 0.6, shortsHem: fab('#c83a30', 'twill', 1, 0.012), sock: fab('#f7f7f2', 'rib', 2, 0.02),
        shoe: fab('#2f7de1', 'leather', 1, 0.006), sole: '#ffffff', soleStripe: '#ffcf2e', shoeToe: '#f2f2f2', laces: '#1d4fa8'});
    }},
  maya: {stud: 0.272, legH: 1.95, torsoH: 1.6, torsoW: 1.86, depth: 0.98, arm: 0.94, headW: 1.34, headD: 1.2, headH: 1.34, lowH: 0.26, hipSway: 1.4,
    skin: '#8d5a3b', stepLen: 0.46, face: {lashes: true, brow: '#1a100a', lip: '#4a1818'},
    hair: {color: '#24150e', front: 0.6, side: 0.05, back: -0.4, thick: 0.08, clumps: 34, clumpAmp: 0.03, lift: 0.05, part: 0},
    head: ({head, hairM, s, Hh}) => {   // two braided pigtails angled out and down, pink ties
      const tie = mat('#ff5fa2', 0.45), bead = cached('sph', () => new THREE.SphereGeometry(1, 20, 14));
      for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * (s.headW / 2 - 0.02), Hh * 0.05, -0.16); g.rotation.set(0.12, 0, sx * 0.62); head.add(g);
        const tb = mesh(bead, tie, 0, 0.02, 0); tb.scale.set(0.15, 0.09, 0.15); g.add(tb);
        for (let k = 0; k < 5; k++) { const r = 0.17 - k * 0.012, o = mesh(bead, hairM, (k % 2 ? 1 : -1) * 0.025, -0.12 - k * 0.15, 0, 0, 0, (k % 2 ? 1 : -1) * 0.45); o.scale.set(r, r * 1.2, r * 0.9); g.add(o); }
        const t2 = mesh(bead, tie, 0, -0.86, 0); t2.scale.set(0.1, 0.06, 0.1); g.add(t2);
        g.add(tuft(hairM, 0.11, 0.2, [0, -0.88, 0], [0, -1, 0])); } },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const tee = stripes('#fbf3ea', '#ef5d6a', 3.6), denim = fab('#78a6dc', 'denim', 2, 0.015), denimD = fab('#6894cc', 'denim', 1, 0.015), gold = mat('#e0b450', 0.3);
      chest.add(mesh(rb(W, upH + 0.1, D, 0.1), fit(tee, upH + 0.1), 0, upH / 2 - 0.05, 0));
      chest.add(mesh(rb(W * 0.5, 0.09, D * 0.6, 0.04), fab('#ef5d6a', 'rib', 3, 0.02), 0, upH, 0.02));
      // overalls: bib + pocket (heart print) + straps + buttons
      const bibH = upH * 0.56; chest.add(mesh(rb(W * 0.62, bibH, 0.1, 0.04), denim, 0, bibH / 2 - 0.04, D / 2 + 0.01));
      chest.add(mesh(rb(W * 0.32, bibH * 0.42, 0.04, 0.02), denimD, 0, bibH * 0.5, D / 2 + 0.07));
      chest.add(decal('mayabib', W * 0.62, bibH, (g, w, h) => { dash(g, '#f2a640', 3, [[8, 8], [w - 8, 8], [w - 8, h], [8, h], [8, 8]]);
        const cx = w / 2, cy = h * 0.42; dash(g, '#f2a640', 3, [[cx - w * 0.16, cy - h * 0.2], [cx + w * 0.16, cy - h * 0.2], [cx + w * 0.16, cy + h * 0.21], [cx - w * 0.16, cy + h * 0.21], [cx - w * 0.16, cy - h * 0.2]]);
        g.fillStyle = '#ff5f8a'; g.beginPath(); g.moveTo(cx, cy + 22); g.bezierCurveTo(cx - 40, cy - 4, cx - 18, cy - 34, cx, cy - 14); g.bezierCurveTo(cx + 18, cy - 34, cx + 40, cy - 4, cx, cy + 22); g.fill(); }, 0, bibH / 2 - 0.04, D / 2 + 0.095));
      for (const sx of [-1, 1]) { const x = sx * W * 0.24;
        chest.add(mesh(rb(0.2, upH - bibH + 0.16, 0.06, 0.02), denim, x, (upH + bibH) / 2 - 0.02, D / 2 + 0.03));
        chest.add(mesh(rb(0.2, 0.06, D + 0.08, 0.02), denim, x, upH + 0.03, 0));
        chest.add(mesh(rb(0.2, upH * 0.95, 0.06, 0.02), denim, x, upH * 0.52, -D / 2 - 0.03));
        chest.add(mesh(cached('btn2', () => { const g = new THREE.CylinderGeometry(0.07, 0.07, 0.04, 16); g.rotateX(Math.PI / 2); return g; }), gold, x, bibH - 0.12, D / 2 + 0.08)); }
      hips.add(mesh(rb(W * 1.02, s.lowH + 0.08, D * 1.03, 0.07), denim, 0, s.lowH / 2 - 0.03, 0));
      dressLimbs(b, {sleeve: tee, cuff: fab('#ef5d6a', 'rib', 3, 0.02), cuffH: 0.16, pants: denim, hem: fab('#9cc0ea', 'denim', 1, 0.015),
        shoe: fab('#ff6fa8', 'leather', 1, 0.006), sole: '#ffffff', shoeToe: '#fbeef3', laces: '#ffffff'});
      for (let i = 0; i < 2; i++) b.thigh[i].add(decal('mayajeans' + i, s.torsoW / 2 - 0.04, 0.5, (g, w, h) => { const x0 = i === 0 ? w - 6 : 6; dash(g, '#f2a640', 3, [[x0, 0], [x0, h]]); }, 0, 0.0, s.depth * 0.48 + 0.005));
    }},
  sam: {stud: 0.275, legH: 2.0, torsoH: 1.62, torsoW: 1.9, depth: 1.0, arm: 0.96, headW: 1.34, headD: 1.2, headH: 1.34, lowH: 0.26, hipSway: 1.0,
    skin: '#f0c09c', stepLen: 0.48, face: {blush: true, brow: '#8a3a18'},
    hair: {color: '#b4532a', front: 0.42, side: 0.1, back: -0.45, thick: 0.04, clumps: 30, clumpAmp: 0.03, lift: 0.02},
    head: ({head, s, Hh}) => {   // backwards baseball cap (navy, red button + strap opening at the front)
      const cap = dsided(fab('#22335e', 'twill', 2, 0.012)), rx = s.headW / 2 + 0.1, rz = s.headD / 2 + 0.1, h = 0.6;
      const g = new THREE.Group(); g.position.set(0, Hh - 0.3, 0.0); g.rotation.x = -0.1; head.add(g);
      g.add(mesh(hatShell('samcap', rx, rz, h, 0.38), cap, 0, h / 2, 0));
      g.add(mesh(rb(s.headW * 0.84, 0.05, 0.62, 0.024), fab('#1a2848', 'twill', 1, 0.01), 0, 0.03, -rz - 0.24, -0.06));   // brim at the back
      const btn = mesh(cached('sph', () => new THREE.SphereGeometry(1, 20, 14)), mat('#d8392f', 0.5), 0, h - 0.005, 0); btn.scale.set(0.07, 0.035, 0.07); g.add(btn);
      g.add(decal('samstrap', 0.6, 0.26, (g2, w, hh) => { g2.fillStyle = '#b4532a'; g2.beginPath(); g2.moveTo(w * 0.18, hh); g2.quadraticCurveTo(w * 0.5, -hh * 0.35, w * 0.82, hh); g2.fill();
        g2.fillStyle = '#121c36'; g2.fillRect(w * 0.12, hh * 0.68, w * 0.76, hh * 0.32); g2.fillStyle = '#e8e8e8'; for (const x of [0.32, 0.5, 0.68]) { g2.beginPath(); g2.arc(w * x, hh * 0.84, 6, 0, 7); g2.fill(); } }, 0, 0.13, rz + 0.008));
    },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const jersey = fab('#d8392f', 'cotton', 2, 0.01), white = fab('#f4f1ea', 'cotton', 2, 0.01), navyRib = fab('#22335e', 'rib', 3, 0.02), jog = fab('#8d939c', 'cotton', 2, 0.012);
      chest.add(mesh(rb(W, upH + 0.1, D, 0.1), jersey, 0, upH / 2 - 0.05, 0));
      hips.add(mesh(rb(W * 1.012, s.lowH + 0.08, D * 1.02, 0.07), jersey, 0, s.lowH / 2 - 0.02, 0));
      hips.add(mesh(rb(W * 0.99, 0.32, D * 0.97, 0.06), jog, 0, -0.12, 0));
      chest.add(mesh(rb(W * 0.5, 0.1, D * 0.6, 0.04), navyRib, 0, upH + 0.0, 0.02));   // collar
      // raglan shoulder panels (white) + side stripes
      for (const sx of [-1, 1]) { chest.add(mesh(rb(0.36, upH * 0.5, D * 1.01, 0.08), white, sx * (W / 2 - 0.16), upH * 0.76, 0, 0, 0, sx * 0.25)); }
      const num = (g: CanvasRenderingContext2D, w: number, h: number) => { g.font = `900 ${Math.round(h * 0.92)}px "Arial Black", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineJoin = 'round'; g.strokeStyle = '#22335e'; g.lineWidth = 16; g.strokeText('7', w / 2, h * 0.55); g.fillStyle = '#ffffff'; g.fillText('7', w / 2, h * 0.55); };
      chest.add(decal('samnum', W * 0.5, upH * 0.62, num, 0, upH * 0.4, D / 2 + 0.006));
      const back = decal('samnumb', W * 0.6, upH * 0.72, num, 0, upH * 0.45, -D / 2 - 0.006); back.rotation.y = Math.PI; chest.add(back);
      dressLimbs(b, {sleeve: white, cuff: navyRib, cuffH: 0.18, pants: jog, hem: fab('#6d727a', 'rib', 3, 0.02),
        shoe: fab('#2a2a30', 'leather', 1, 0.006), sole: '#ffffff', soleStripe: '#d8392f', shoeToe: '#3a3a42', laces: '#ffffff'});
      for (let i = 0; i < 2; i++) { const sx = i === 0 ? 1 : -1, lw = W / 2 - 0.02;   // jogger side stripe
        b.thigh[i].add(mesh(rb(0.02, b.L.T + 0.3, 0.12, 0.005), mat('#f4f1ea', 0.8), sx * (lw / 2 + 0.006), 0.15 - (b.L.T + 0.3) / 2, 0)); }
    }},
  nina: {stud: 0.28, legH: 2.05, torsoH: 1.64, torsoW: 1.88, depth: 0.98, arm: 0.95, headW: 1.32, headD: 1.18, headH: 1.34, lowH: 0.26, hipSway: 1.3,
    skin: '#ecc6a2', stepLen: 0.48, face: {lashes: true, brow: '#15110f', blush: true, lip: '#a04050'},
    hair: {color: '#17121a', front: 0.42, side: -0.72, back: -0.8, thick: 0.12, clumps: 40, clumpAmp: 0.02, lift: 0.0},
    head: ({head, s, Hh}) => {   // mustard rib beanie with a folded cuff and a pom-pom
      const knit = dsided(fab('#e2a52c', 'rib', 6, 0.03)), rx = s.headW / 2 + 0.12, rz = s.headD / 2 + 0.12, h = 0.74;
      const g = new THREE.Group(); g.position.set(0, Hh - 0.36, -0.02); g.rotation.x = -0.08; head.add(g);
      g.add(mesh(hatShell('ninabeanie', rx, rz, h, 0.4, (th, t) => 0.012 * Math.sin(th * 30) * t), knit, 0, h / 2, 0));
      g.add(mesh(hatShell('ninacuff', rx + 0.04, rz + 0.04, 0.24, 0.03), fab('#d29622', 'rib', 6, 0.03), 0, 0.12, 0));
      g.add(mesh(cached('pom', () => { const gg = new THREE.IcosahedronGeometry(0.2, 4); const p = gg.attributes.position as THREE.BufferAttribute; seed = 9;
        for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); v.multiplyScalar(1 + (Math.sin(v.x * 80) * Math.sin(v.y * 70) * Math.sin(v.z * 90)) * 0.12); p.setXYZ(i, v.x, v.y, v.z); } gg.computeVertexNormals(); return gg; }),
        fab('#f6ecd8', 'knit', 1, 0.03), 0, h + 0.13, 0));
      g.add(decal('ninatag', 0.3, 0.14, (g2, w, hh) => { g2.fillStyle = '#ffffff'; g2.fillRect(0, 0, w, hh); g2.fillStyle = '#e2a52c'; g2.font = `bold ${hh * 0.6}px Arial`; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('N', w / 2, hh / 2); }, 0.3, 0.12, (rz + 0.04) * Math.pow(1 - Math.pow(0.3 / (rx + 0.04), 2.7), 1 / 2.7) + 0.012)); },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const jacket = fab('#1f8f8c', 'twill', 3, 0.015), rib = fab('#f07a52', 'rib', 3, 0.03), pants = fab('#2a2a33', 'cotton', 2, 0.01), wht = mat('#f4f4f0', 0.7);
      chest.add(mesh(rb(W, upH + 0.1, D, 0.1), jacket, 0, upH / 2 - 0.05, 0));
      chest.add(mesh(rb(W * 0.62, 0.16, D * 0.72, 0.06), rib, 0, upH + 0.02, 0.0));   // rib collar
      hips.add(mesh(rb(W * 1.015, s.lowH + 0.06, D * 1.03, 0.07), rib, 0, s.lowH / 2 - 0.03, 0));
      hips.add(mesh(rb(W * 0.99, 0.32, D * 0.97, 0.06), pants, 0, -0.12, 0));
      chest.add(mesh(rb(0.06, upH + 0.04, 0.04, 0.015), mat('#c9ccd2', 0.3), 0, upH / 2 - 0.02, D / 2 + 0.01));   // zip
      chest.add(mesh(rb(0.08, 0.16, 0.04, 0.015), mat('#c9ccd2', 0.3), 0.0, upH * 0.82, D / 2 + 0.035));
      for (const sx of [-1, 1]) chest.add(mesh(rb(0.36, 0.06, 0.04, 0.015), mat('#17706d', 0.7), sx * W * 0.3, upH * 0.2, D / 2 + 0.01, 0, 0, sx * -0.6));   // welt pockets
      // round star patch on the chest + bolt patch on the left sleeve
      chest.add(mesh(cached('patch', () => { const g = new THREE.CylinderGeometry(0.21, 0.21, 0.03, 32); g.rotateX(Math.PI / 2); return g; }),
        [mat('#f4c43a'), paint('ninastar', 128, 128, (g, w, h) => { g.fillStyle = '#ffd54a'; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.beginPath();
          for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, r = k % 2 ? 20 : 46; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = '#ff4f8a'; g.fill(); g.restore();
          g.strokeStyle = '#e0952a'; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h / 2, 58, 0, 7); g.stroke(); }), mat('#f4c43a')] as any,
        -W * 0.26, upH * 0.66, D / 2 + 0.015));
      dressLimbs(b, {sleeve: jacket, cuff: rib, cuffH: 0.2, pants, hem: fab('#22222a', 'rib', 3, 0.02),
        shoe: fab('#f6f6f2', 'leather', 1, 0.006), highTop: fab('#f6f6f2', 'leather', 1, 0.006), sole: '#ffffff', soleStripe: '#1f8f8c', shoeToe: '#e8e8e4', laces: '#1f8f8c'});
      const bolt = decal('ninabolt', 0.4, 0.4, (g, w, h) => { g.fillStyle = '#7b3fc4'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 4, 0, 7); g.fill(); g.fillStyle = '#ffe14a';
        g.beginPath(); g.moveTo(w * 0.56, h * 0.12); g.lineTo(w * 0.3, h * 0.56); g.lineTo(w * 0.48, h * 0.56); g.lineTo(w * 0.4, h * 0.9); g.lineTo(w * 0.72, h * 0.42); g.lineTo(w * 0.53, h * 0.42); g.closePath(); g.fill(); }, s.arm / 2 + 0.012, -0.25, 0);
      bolt.rotation.y = Math.PI / 2; b.up[0].add(bolt);
      for (let i = 0; i < 2; i++) { const sx = i === 0 ? 1 : -1, lw = W / 2 - 0.02;   // track-pant double stripe
        for (const dz of [-0.07, 0.07]) { b.thigh[i].add(mesh(rb(0.02, b.L.T + 0.4, 0.06, 0.005), wht, sx * (lw / 2 + 0.006), 0.2 - (b.L.T + 0.4) / 2, dz));
          b.shin[i].add(mesh(rb(0.02, b.L.S, 0.06, 0.005), wht, sx * (lw * 0.985 / 2 + 0.006), 0.05 - b.L.S / 2, dz)); } }
    }},
  ollie: {stud: 0.335, legH: 1.78, torsoH: 2.12, torsoW: 2.3, depth: 1.3, arm: 1.06, headW: 1.3, headD: 1.2, headH: 1.3, lowH: 0.3, hipSway: 0.6,
    skin: '#e3aa8a', stepLen: 0.5, face: {beard: '#c4c1bb', mustache: '#b3afa8', brow: '#9a968f', browW: 1.5, wrinkles: true, blush: true},
    hair: {color: '#aeaaa3', front: 1.1, side: 0.0, back: -0.4, thick: 0.03, clumps: 40, clumpAmp: 0.02},
    head: ({head, s, Hh}) => {   // tweed flat cap
      const tw = dsided(fab('#7d6a55', 'tweed', 4, 0.03)), rx = s.headW / 2 + 0.1, rz = s.headD / 2 + 0.12, h = 0.38;
      const g = new THREE.Group(); g.position.set(0, Hh - 0.2, -0.02); g.rotation.x = 0.14; head.add(g);
      // crown: a shell stretched forward and flattened at the front (flat cap / newsboy profile)
      g.add(mesh(hatShell('olliecap', rx, rz + 0.1, h, 0.2, (th, t) => -0.13 * Math.max(0, Math.cos(th)) ** 2 * t * t), tw, 0, h / 2, 0.08));
      g.add(mesh(rb(s.headW * 0.86, 0.05, 0.3, 0.022), fab('#5e4a36', 'tweed', 2, 0.02), 0, 0.04, rz + 0.18, 0.1));
      const btn = mesh(cached('sph', () => new THREE.SphereGeometry(1, 20, 14)), mat('#4e3e2c', 0.6), 0, h - 0.01, 0.0); btn.scale.set(0.06, 0.03, 0.06); g.add(btn); },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const shirt = fab('#8fb2da', 'cotton', 2, 0.01), vest = fab('#8a2f3c', 'knit', 3, 0.02), rib = fab('#7a2832', 'rib', 3, 0.03), khaki = fab('#b9a27a', 'twill', 2, 0.015);
      chest.add(mesh(rb(W, upH + 0.1, D, 0.12), vest, 0, upH / 2 - 0.05, 0));
      // argyle front with the V-neck showing the shirt
      chest.add(decal('ollieargyle', W * 0.96, upH + 0.02, (g, w, h) => {
        const dw = w / 3, dh = h / 3.2; g.fillStyle = '#8a2f3c'; g.fillRect(0, 0, w, h);
        for (let r = -1; r < 5; r++) for (let c = -1; c < 5; c++) { const cx = c * dw + (r % 2 ? dw / 2 : 0), cy = r * dh * 0.5 + dh * 0.3;
          g.fillStyle = (r + 8) % 2 ? '#a7414e' : '#6c2230'; g.beginPath(); g.moveTo(cx, cy - dh / 2); g.lineTo(cx + dw / 2, cy); g.lineTo(cx, cy + dh / 2); g.lineTo(cx - dw / 2, cy); g.closePath(); g.fill(); }
        g.strokeStyle = 'rgba(240,215,170,0.75)'; g.lineWidth = 2.5; g.setLineDash([6, 5]);
        for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(i * dw / 2, 0); g.lineTo(i * dw / 2 + h * (dw / dh), h); g.stroke(); g.beginPath(); g.moveTo(i * dw / 2, 0); g.lineTo(i * dw / 2 - h * (dw / dh), h); g.stroke(); } g.setLineDash([]);
        g.fillStyle = '#8fb2da'; g.beginPath(); g.moveTo(w * 0.3, 0); g.lineTo(w * 0.5, h * 0.42); g.lineTo(w * 0.7, 0); g.closePath(); g.fill();
        g.strokeStyle = '#6c2230'; g.lineWidth = 12; g.beginPath(); g.moveTo(w * 0.29, 0); g.lineTo(w * 0.5, h * 0.44); g.lineTo(w * 0.71, 0); g.stroke();
        g.fillStyle = '#f2f6fa'; for (const y of [0.12, 0.26]) { g.beginPath(); g.arc(w * 0.5, h * y, 4, 0, 7); g.fill(); } }, 0, upH / 2 - 0.04, D / 2 + 0.006));
      for (const sx of [-1, 1]) chest.add(mesh(rb(0.34, 0.06, 0.26, 0.025), fab('#c8dcf0', 'cotton', 1, 0.01), sx * 0.2, upH + 0.03, D / 2 - 0.08, 0.35, sx * 0.55, 0));   // shirt collar points
      chest.add(mesh(rb(W * 0.5, 0.1, D * 0.55, 0.04), shirt, 0, upH, 0.0));
      hips.add(mesh(rb(W * 1.02, s.lowH + 0.08, D * 1.02, 0.07), rib, 0, s.lowH / 2 - 0.02, 0));
      hips.add(mesh(rb(W * 0.99, 0.32, D * 0.97, 0.06), khaki, 0, -0.12, 0));
      dressLimbs(b, {sleeve: shirt, cuff: fab('#dfe9f5', 'cotton', 1, 0.01), cuffH: 0.18, pants: khaki,
        shoe: fab('#5a3a26', 'leather', 1, 0.008), sole: '#3a2a20', shoeToe: '#4e3220', laces: '#2a1a10'});
      for (let i = 0; i < 2; i++) b.shin[i].add(decal('olliecrease' + i, s.torsoW / 2 - 0.04, 0.8, (g, w, h) => { g.strokeStyle = 'rgba(60,40,10,0.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); }, 0, -0.45, s.depth * 0.48 + 0.005));
    }},
  // judge v2 (2026-11-30): the ICE CREAM MAN — tall adult, all in white (double-breasted jacket, apron), red bow tie, white paper
  // soda-jerk hat with a red band. Played with expr 'blank' (no face) in 09.
  icecream: {stud: 0.35, legH: 2.15, torsoH: 2.2, torsoW: 2.1, depth: 1.05, arm: 1.0, headW: 1.26, headD: 1.16, headH: 1.32, lowH: 0.3, hipSway: 0.4,
    skin: '#e9dccf', stepLen: 0.58, face: {brow: '#3a2c22'},
    hair: {color: '#3a2c22', front: 0.5, side: 0.42, back: -0.3, thick: 0.03, clumps: 40, clumpAmp: 0.02, lift: 0.08, part: 0.5},
    head: ({head, s, Hh}) => {   // paper hat: a long low tent along x (side to side), red band
      const pap = dsided(mat('#fbfaf6', 0.85)), g = new THREE.Group(); g.position.set(0, Hh - 0.05, 0); head.add(g);
      for (const sz of [-1, 1]) g.add(mesh(rb(s.headW * 0.98, 0.34, 0.04, 0.015), pap, 0, 0.16, sz * 0.13, sz * -0.42));
      g.add(mesh(rb(s.headW * 1.0, 0.09, s.headD * 0.62, 0.03), mat('#d0342c', 0.6), 0, 0.03, 0)); },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const white = fab('#f4f2ec', 'cotton', 2, 0.01), apron = fab('#fbfaf7', 'twill', 2, 0.008), red = mat('#d0342c', 0.55);
      chest.add(mesh(rb(W, upH + 0.1, D, 0.12), white, 0, upH / 2 - 0.05, 0));
      chest.add(mesh(rb(W * 0.5, 0.14, D * 0.6, 0.05), white, 0, upH + 0.01, -0.02));   // stand collar
      for (const sx of [-1, 1]) for (const y of [0.22, 0.42, 0.62]) {   // double-breasted buttons
        const bt = mesh(cached('sph', () => new THREE.SphereGeometry(1, 20, 14)), mat('#c9c4b8', 0.35), sx * W * 0.2, upH * y, D / 2 + 0.02); bt.scale.set(0.05, 0.05, 0.025); chest.add(bt); }
      chest.add(mesh(rb(0.16, 0.12, 0.08, 0.03), red, 0, upH - 0.06, D / 2 + 0.05));   // bow tie knot + wings
      for (const sx of [-1, 1]) chest.add(mesh(rb(0.2, 0.18, 0.06, 0.04), red, sx * 0.15, upH - 0.06, D / 2 + 0.04, 0, 0, sx * 0.2));
      hips.add(mesh(rb(W * 0.99, s.lowH + 0.08, D * 0.98, 0.06), white, 0, s.lowH / 2 - 0.02, 0));
      hips.add(mesh(rb(W * 0.9, 1.1, 0.05, 0.03), apron, 0, s.lowH - 0.55, D / 2 + 0.04));   // apron to the knees
      hips.add(mesh(rb(W * 1.01, 0.08, D * 1.0, 0.03), apron, 0, s.lowH - 0.02, 0));   // apron string
      dressLimbs(b, {sleeve: white, cuff: fab('#e8e5dc', 'cotton', 1, 0.01), cuffH: 0.16, pants: white,
        shoe: fab('#1e1b1a', 'leather', 1, 0.008), sole: '#141212', shoeToe: '#2a2624', laces: '#141212'});
    }},
  mrsgreen: {stud: 0.31, legH: 1.72, torsoH: 1.86, torsoW: 1.92, depth: 1.02, arm: 0.9, headW: 1.26, headD: 1.16, headH: 1.3, lowH: 0.3, hipSway: 1.0,
    skin: '#f0cdb4', stepLen: 0.42, face: {lashes: true, blush: true, wrinkles: true, brow: '#a29c94', lip: '#b8576a'},
    hair: {color: '#d6d3ce', front: 0.48, side: -0.2, back: -0.5, thick: 0.15, clumps: 16, clumpAmp: 0.07, lift: 0.1, part: -0.5},
    head: (hb) => { const {head, hairM, s, Hh} = hb;   // big grey bun, round glasses, pearl earrings
      head.add(mesh(cached('gbun', () => loft(capsRings(0.36, 0.34, 0.44, 0.2, 0.2), 2, 40, {disp: (th, t) => 0.035 * Math.abs(Math.sin(th * 5 + t * 6))})), hairM, 0, Hh + 0.16, -s.headD * 0.2, -0.35));
      head.add(mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 24), mat('#7a5a9a', 0.5), 0, Hh + 0.03, -s.headD * 0.2 + 0.0, -0.35 - Math.PI / 2));
      glasses(hb, '#b08a3a', 0.115);
      for (const sx of [-1, 1]) { const e = mesh(cached('sph', () => new THREE.SphereGeometry(1, 20, 14)), mat('#f6f2ea', 0.15), sx * (s.headW / 2 + 0.03), -0.2, 0.0); e.scale.setScalar(0.05); head.add(e); } },
    build: (b) => {
      const {chest, hips, s} = b, W = s.torsoW, D = s.depth, upH = s.torsoH - s.lowH;
      const card = fab('#a98bc9', 'cable', 2, 0.03), rib = fab('#9579b8', 'rib', 3, 0.03), blouse = fab('#f6f2ea', 'cotton', 2, 0.01), skirtM = fab('#6f9a6e', 'twill', 3, 0.012);
      chest.add(mesh(rb(W * 0.97, upH + 0.08, D * 0.95, 0.1), blouse, 0, upH / 2 - 0.04, 0));
      chest.add(mesh(rb(W, upH + 0.1, D * 0.9, 0.1), card, 0, upH / 2 - 0.05, -0.05));
      for (const sx of [-1, 1]) { chest.add(mesh(rb(W * 0.31, upH + 0.1, 0.12, 0.05), card, sx * W * 0.35, upH / 2 - 0.05, D / 2 - 0.03));
        chest.add(mesh(rb(0.09, upH + 0.1, 0.13, 0.03), rib, sx * W * 0.2, upH / 2 - 0.05, D / 2 - 0.025));
        chest.add(mesh(rb(0.4, 0.05, 0.28, 0.024), fab('#fffaf0', 'cotton', 1, 0.01), sx * 0.2, upH + 0.03, D / 2 - 0.12, 0.25, sx * 0.35, 0)); }   // Peter Pan collar
      for (let i = 0; i < 4; i++) chest.add(mesh(cached('pearlbtn', () => new THREE.SphereGeometry(0.055, 14, 10)), mat('#fbf6ee', 0.2), W * 0.2, upH * (0.8 - i * 0.22), D / 2 + 0.05));
      // brooch: gold flower with a green stone
      const br = new THREE.Group(); br.position.set(-W * 0.34, upH * 0.7, D / 2 + 0.05); chest.add(br);
      br.add(mesh(cached('brc', () => { const g = new THREE.CylinderGeometry(0.1, 0.1, 0.04, 20); g.rotateX(Math.PI / 2); return g; }), (() => { const m = mat('#d6aa3e', 0.25); m.metalness = 0.8; return m; })()));
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; const p = mesh(cached('sph', () => new THREE.SphereGeometry(1, 20, 14)), (() => { const m = mat('#e8c25a', 0.25); m.metalness = 0.8; return m; })(), Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.01); p.scale.set(0.055, 0.055, 0.03); br.add(p); }
      const gem = mesh(cached('sph', () => new THREE.SphereGeometry(1, 20, 14)), mat('#2e9a5a', 0.1), 0, 0, 0.03); gem.scale.set(0.065, 0.065, 0.04); br.add(gem);
      hips.add(mesh(rb(W * 1.02, s.lowH + 0.06, D * 1.03, 0.06), rib, 0, s.lowH / 2 - 0.03, 0));
      // long pleated skirt to the ankles
      const R: Ring[] = []; const sk = s.legH - 0.42; for (let i = 0; i <= 12; i++) { const t = i / 12; R.push({y: -t * sk, rx: W / 2 + 0.06 + t * 0.26, rz: D / 2 + 0.08 + t * 0.24}); }
      R.unshift({y: 0, rx: 0, rz: 0}); R.push({y: -sk - 0.01, rx: W / 2 + 0.33, rz: D / 2 + 0.33}, {y: -sk + 0.06, rx: W / 2 - 0.1, rz: D / 2 - 0.1}); R.reverse();
      const skirt = mesh(loft(R, 4.0, 96, {disp: (th, t) => 0.03 * Math.abs(Math.sin(th * 11)) * Math.min(1, (1 - t) * 1.5)}), skirtM, 0, 0.02, 0); skirt.name = 'skirt';
      skirt.userData.base = (skirt.geometry.attributes.position.array as Float32Array).slice(); skirt.userData.len = sk; hips.add(skirt);
      hips.add(mesh(rb(W * 1.0, 0.1, D * 1.0, 0.04), mat('#557d55', 0.6), 0, 0.0, 0));
      dressLimbs(b, {sleeve: card, cuff: rib, cuffH: 0.2, pants: fab('#d9b9a0', 'cotton', 2, 0.005), shoe: fab('#6a3a4a', 'leather', 1, 0.008), sole: '#3a2a2a', shoeToe: '#5a2e3c'});
      for (const t of b.thigh) for (const o of t.children) if ((o as THREE.Mesh).isMesh) o.scale.set(0.84, 1, 0.88);   // slimmer thighs stay inside the long skirt
    }},
};

export type Rig = ReturnType<typeof buildRoblox>;
/** builds a fresh rig in metres (feet at y = 0, facing +z) */
export function buildRoblox(who: RWho, expr: RExpr) {
  const s = SPECS[who], k = s.stud, root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(k);
  const ankle = s.ankle ?? 0.27, hipDrop = 0.18, legLen = s.legH - hipDrop - ankle;
  const armLen = s.torsoH * 0.98, handL = s.torsoH * 0.24;
  const L: Lens = {upL: armLen * 0.5 - 0.45 * s.arm, foreL: 0, handL, T: legLen * 0.5, S: legLen * 0.5, ankle, hipDrop, shoeL: s.depth * 1.14};
  L.foreL = armLen - handL - L.upL - 0.45 * s.arm;
  const hips = new THREE.Group(); hips.position.y = s.legH; body.add(hips);
  const chest = new THREE.Group(); chest.position.y = s.lowH; hips.add(chest);
  const upH = s.torsoH - s.lowH;
  const neck = new THREE.Group(); neck.position.y = upH + 0.05; chest.add(neck);
  const head = new THREE.Group(); head.position.y = s.headH / 2; neck.add(head);
  const sx = [1, -1];   // 0 = left (+x), 1 = right (-x)
  const mk = (p: THREE.Object3D, x: number, y: number, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const up = sx.map((d) => mk(chest, d * (s.torsoW / 2 + s.arm / 2 - 0.03), upH - 0.45 * s.arm)) as [THREE.Group, THREE.Group];
  const fore = up.map((u) => mk(u, 0, -L.upL)) as [THREE.Group, THREE.Group];
  const hand = fore.map((f) => mk(f, 0, -L.foreL)) as [THREE.Group, THREE.Group];
  const thigh = sx.map((d) => mk(hips, d * s.torsoW / 4, -hipDrop)) as [THREE.Group, THREE.Group];
  const shin = thigh.map((t) => mk(t, 0, -L.T)) as [THREE.Group, THREE.Group];
  const foot = shin.map((t) => mk(t, 0, -L.S)) as [THREE.Group, THREE.Group];
  // shoulder caps: rounded blocks that keep the joint closed whatever the arm does
  for (let i = 0; i < 2; i++) up[i].userData.d = sx[i];
  // head: soft superellipse block with a planar face decal
  const skin = fab(s.skin, 'skin', 1, 0.002, 0.55);
  const hs = mesh(cached('head' + who, () => loft(capsRings(s.headW / 2, s.headD / 2, s.headH, 0.2, 0.3), 2.7, 72)), skin); hs.name = 'skin'; head.add(hs);
  const faceG = cached('face' + who, () => loft(capsRings(s.headW / 2 + 0.006, s.headD / 2 + 0.006, s.headH + 0.004, 0.2, 0.3).slice(2, -2), 2.7, 48,
    {th0: -1.25, th1: 1.25, planar: [s.headW * 1.02, s.headH * 1.02, -0.02]}));
  const face = new THREE.Mesh(faceG, new THREE.MeshStandardMaterial({map: faceTex(expr, s.face), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false}));
  face.name = 'face'; head.add(face);
  const hairM = fab(s.hair.color, 'hair', 3, 0.03, 0.5);
  const hm = hairMesh(s.hair, s.headW, s.headD, s.headH); hm.name = 'hair'; head.add(hm);
  const Hh = s.headH / 2;
  s.head?.({head, hairM, s, Hh});
  const b: Builder = {chest, hips, head, up, fore, hand, thigh, shin, foot, s, L};
  s.build(b);
  // shoulder caps (sleeve material of the upper arm's first mesh) — fixed to the chest, hidden inside the arm when it hangs
  for (let i = 0; i < 2; i++) { const m = (up[i].children.find((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh).material as THREE.Material;
    const c = mesh(rb(s.arm * 0.97, s.arm * 0.92, s.depth * 0.95, s.arm * 0.4), m, up[i].position.x, up[i].position.y, 0); chest.add(c); }
  // v6 anchors (IK + robloxPoint): ears on the head sides (just outside the hair), hand centre + palm surface point
  for (const [n, d] of [['earL', 1], ['earR', -1]] as [string, number][]) { const o = new THREE.Object3D(); o.name = n; o.position.set(d * (s.headW / 2 + 0.04), -0.06 * s.headH, -0.04); head.add(o); }
  for (let i = 0; i < 2; i++) { const d = sx[i], g = new THREE.Object3D(); g.name = 'grip'; g.position.set(0, -L.handL / 2 + 0.05, 0); hand[i].add(g);
    const pm = new THREE.Object3D(); pm.name = 'palm'; pm.position.set(-d * (s.arm * 0.33 + 0.02), -L.handL / 2 + 0.05, 0); hand[i].add(pm); }
  const base = {neck: neck.position.y, up: up.map((o) => o.position.clone()), fore: fore.map((o) => o.position.clone()), hand: hand.map((o) => o.position.clone())};
  return {root, body, hips, chest, neck, head, up, fore, hand, thigh, shin, foot, L, s, base, face, who, expr, blinkM: null as THREE.Material | null, openM: null as THREE.Material | null, talkM: [] as THREE.Material[], height: (s.legH + s.torsoH + s.headH + 0.2) * k};
}

// ---------------------------------------------------------------- pose (v6 motion, 2026-11-29)
// Gait = planted-foot IK: every stance foot is pinned to the ground point it struck (heel roll -> flat -> toe pivot), so the
// feet never skate as long as walk = distance / stepLen. The pelvis rides as high as the stance leg allows (inverted-pendulum
// bob, soft loading dip), sways over the stance foot, yaws with the swing leg; the chest counter-rotates; arms swing opposite
// to the legs with a lag. Run = shorter stance + flight phase, forward lean, high heel kick / knee drive, pumping arms (elbows ~90 deg).
// Sleepwalk = shuffle, arms floating forward, head tilted. Hands = two-bone IK (shoulder shrug + tiny stretch when out of reach).
const Q = new THREE.Quaternion(), E = new THREE.Euler();
/** 2-bone IK in the sagittal plane: returns [thigh angle forward from down, knee bend, foot pitch, ankle y actually reached] */
function legIK(T: number, S: number, hipY: number, az: number, ay: number, toe: number, heel: number) {
  let dz = az, dy = ay - hipY, D = Math.hypot(dz, dy); const Lm = (T + S) * 0.999; let pitch = 0, reachY = ay;
  if (D > Lm) {   // unreachable: lift the ankle (heel-off behind, toe-up in front) keeping the contact point on the ground
    const ny = hipY - Math.sqrt(Math.max(0, Lm * Lm - dz * dz)); const lift = ny - ay; reachY = ny; dy = ny - hipY; D = Math.hypot(dz, dy);
    pitch = az < 0 ? Math.asin(Math.min(1, lift / toe)) : -Math.asin(Math.min(1, lift / heel)); }
  const phi = Math.atan2(dz, -dy), beta = Math.acos(Math.min(1, Math.max(-1, (T * T + D * D - S * S) / (2 * T * D))));
  const knee = Math.PI - Math.acos(Math.min(1, Math.max(-1, (T * T + S * S - D * D) / (2 * T * S))));
  return [phi + beta, knee, pitch, reachY];
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const frac = (x: number) => x - Math.floor(x);
const TAU = Math.PI * 2;
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
/** RS space = the root's local frame measured in studs (root-local metres / stud). Matrix of obj in RS. */
function rsMatrix(rig: Rig, obj: THREE.Object3D, out = new THREE.Matrix4()) {
  const chain: THREE.Object3D[] = []; for (let o: THREE.Object3D | null = obj; o && o !== rig.body; o = o.parent) chain.push(o);
  const k = rig.s.stud; out.makeRotationFromQuaternion(rig.body.quaternion).setPosition(rig.body.position.x / k, rig.body.position.y / k, rig.body.position.z / k);
  for (let i = chain.length - 1; i >= 0; i--) { chain[i].updateMatrix(); out.multiply(chain[i].matrix); }
  return out;
}
function rsQuat(rig: Rig, obj: THREE.Object3D, out = new THREE.Quaternion()) {
  const chain: THREE.Object3D[] = []; for (let o: THREE.Object3D | null = obj; o && o !== rig.body; o = o.parent) chain.push(o);
  out.copy(rig.body.quaternion); for (let i = chain.length - 1; i >= 0; i--) out.multiply(chain[i].quaternion); return out;
}
const rsPos = (rig: Rig, obj: THREE.Object3D, local?: THREE.Vector3) => (local ? local.clone() : new THREE.Vector3()).applyMatrix4(rsMatrix(rig, obj, _m));
/** quaternion whose local axes are x, y, z (orthonormal, right-handed) */
const basisQ = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, out = new THREE.Quaternion()) => out.setFromRotationMatrix(_m2.makeBasis(x, y, z));
/** component of v perpendicular to unit n, normalised (fallback if degenerate) */
function perpN(v: THREE.Vector3, n: THREE.Vector3, fb: THREE.Vector3) {
  const p = v.clone().addScaledVector(n, -v.dot(n)); if (p.lengthSq() < 1e-8) { p.copy(fb).addScaledVector(n, -fb.dot(n)); if (p.lengthSq() < 1e-8) p.set(n.y, n.z, n.x); }
  return p.normalize();
}
/** two-bone IK: root a, target t, bone lengths l1 l2, pole direction → {mid joint, end actually reached, bend angle (0 = straight)} */
function twoBone(a: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) {
  const d = t.clone().sub(a), dir = d.clone().normalize(), D = clamp(d.length(), Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995);
  const ca = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca), pp = perpN(pole, dir, new THREE.Vector3(0, 0, 1));
  const mid = a.clone().addScaledVector(dir, l1 * ca).addScaledVector(pp, l1 * sa), end = a.clone().addScaledVector(dir, D);
  return {mid, end, dir, pp, bend: Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2), -1, 1))};
}
type Gait = {duty: number; heelEnd: number; heelOff: number; a0: number; b1: number; lift: number; liftExp: number; pm: number; footX: number; dip: number; hipK: number;
  comp: number; air: number; lean: number; yaw: number; chestYaw: number; roll: number; sway: number; armAmp: number; armFwd: number; elbow0: number; elbowAmp: number;
  abd: number; toeOut: number; bob: number; lag: number};
const GW: Gait = {duty: 0.6, heelEnd: 0.16, heelOff: 0.5, a0: 0.32, b1: 0.55, lift: 0.07, liftExp: 0.6, pm: 0.05, footX: 0.8, dip: 0.035, hipK: 0.012,
  comp: 0, air: 0, lean: 0.03, yaw: 0.13, chestYaw: 0.16, roll: 0.05, sway: 0.085, armAmp: 0.46, armFwd: 0.05, elbow0: 0.2, elbowAmp: 0.32, abd: 0.07, toeOut: 0.07, bob: 0.025, lag: 0.07};
const GR: Gait = {duty: 0.36, heelEnd: 0.06, heelOff: 0.28, a0: 0.06, b1: 0.75, lift: 0.36, liftExp: 0.6, pm: 0.6, footX: 0.66, dip: 0, hipK: 0.05,
  comp: 0.07, air: 0.12, lean: 0.24, yaw: 0.17, chestYaw: 0.26, roll: 0.04, sway: 0.05, armAmp: 0.85, armFwd: 0.12, elbow0: 1.45, elbowAmp: 0.22, abd: 0.12, toeOut: 0.03, bob: 0.05, lag: 0.04};
const GS: Gait = {duty: 0.7, heelEnd: 0.2, heelOff: 0.62, a0: 0.1, b1: 0.25, lift: 0.045, liftExp: 0.9, pm: 0.05, footX: 0.92, dip: 0.015, hipK: 0.05,
  comp: 0, air: 0, lean: -0.05, yaw: 0.06, chestYaw: 0.05, roll: 0.035, sway: 0.13, armAmp: 0.05, armFwd: 0, elbow0: 0.3, elbowAmp: 0, abd: 0.15, toeOut: 0.12, bob: 0.02, lag: 0.12};
const mixGait = (run: number, slp: number) => { const o = {} as Gait; for (const key of Object.keys(GW) as (keyof Gait)[]) o[key] = lerpN(lerpN(GW[key], GR[key], run), GS[key], slp); return o; };
/** idle seeds per character so a group does not breathe in sync */
const SEED: Record<string, number> = {kid: 0.1, dad: 0.55, mom: 0.3, leo: 0.8, maya: 0.45, sam: 0.67, nina: 0.22, ollie: 0.9, mrsgreen: 0.37, icecream: 0.61};

/** poses a rig from RobloxP fields (pure function of the props → deterministic per frame) */
export function poseRoblox(rig: Rig, c: RobloxP) {
  const {s, L} = rig, k = s.stud, wv = c.wave ?? 0, wt = c.waveT ?? 0, swayK = c.sway ?? 1, time = c.t ?? 0;
  if (c.legacyWalk) return poseLegacy(rig, c);
  // reset joints the IK may have moved
  for (let i = 0; i < 2; i++) { rig.up[i].position.copy(rig.base.up[i]); rig.fore[i].position.copy(rig.base.fore[i]); rig.hand[i].position.copy(rig.base.hand[i]); }
  rig.neck.position.y = rig.base.neck;
  const sw = c.stride ?? (c.walk ? 1 : 0), amt = clamp(sw, 0, 1);
  const run = clamp(c.run ?? ease((sw - 1.1) / 0.3), 0, 1), slp = clamp(c.sleepwalk ?? 0, 0, 1);
  const G = mixGait(run, slp), Lleg = L.T + L.S, Lmax = Lleg * 0.998, hipStand = s.legH - L.hipDrop;
  const stepS = (c.stepLen ?? s.stepLen) / k, Ls = 2 * stepS * amt, cyc = (c.walk ?? 0) / 2;
  const back = s.depth * 0.48 + 0.03, hb = back * 0.92, tp = (L.shoeL - back) * 0.78, ah = L.ankle;
  const sd = SEED[c.who] ?? 0;
  const idle = (c.idle ?? 1) * (1 - amt) * (1 - (c.sit ?? 0)) * (c.expr === 'sleep' ? 0.3 : 1), breath = (c.idle ?? 1) * (1 - 0.7 * amt);
  const lead = (i: number) => frac(cyc + (i === 0 ? 0 : 0.5));   // leg phase: 0 = heel strike, duty = toe-off
  // ---- foot contact (stance): ground point fixed in the world; ankle from heel roll / flat / toe pivot
  const ankleAt = (zr: number, mode: number, ang: number) => mode < 0
    ? {z: zr - hb + hb * Math.cos(ang) - ah * Math.sin(ang), y: hb * Math.sin(ang) + ah * Math.cos(ang), pitch: -ang}     // heel pivot, toe up
    : {z: zr + tp - tp * Math.cos(ang) + ah * Math.sin(ang), y: tp * Math.sin(ang) + ah * Math.cos(ang), pitch: ang};    // toe pivot, heel up
  const contact = (u: number) => { const v = u / G.duty, zr = Ls * (G.duty / 2 - u);
    if (v < G.heelEnd) return {zr, mode: -1, ang: G.a0 * amt * (1 - ease(v / G.heelEnd)), max: 0.45 * amt};
    if (v > G.heelOff) return {zr, mode: 1, ang: G.b1 * amt * Math.pow(ease((v - G.heelOff) / (1 - G.heelOff)), 1.3), max: 1.15 * amt};
    return {zr, mode: zr >= 0 ? -1 : 1, ang: 0, max: (zr >= 0 ? 0.3 : 0.6) * amt}; };
  const footX = (i: number) => (i === 0 ? 1 : -1) * (s.torsoW / 4) * lerpN(1, G.footX, amt);
  const jRel = (i: number) => ({x: (i === 0 ? 1 : -1) * s.torsoW / 4, z: 0});
  /** highest thigh-joint height that still lets this stance contact be reached (ankle angle free up to its max) */
  const reachH = (i: number, u: number) => { const ct = contact(u), a = ankleAt(ct.zr, ct.mode, Math.max(ct.ang, ct.max)), j = jRel(i);
    const dx = footX(i) - j.x, dz = a.z - j.z; return a.y + Math.sqrt(Math.max(0, Lmax * Lmax - dx * dx - dz * dz)); };
  const hipRaw = (cy: number, withDesign = true) => {
    let red = 0, h = Infinity, stance = false;
    for (let i = 0; i < 2; i++) { const u = frac(cy + (i === 0 ? 0 : 0.5)); if (u >= G.duty) continue; stance = true; const v = u / G.duty;
      red = Math.max(red, (G.dip * Math.sin(Math.PI * Math.min(1, v / 0.35)) + G.comp * Math.sin(Math.PI * v)) * Lleg * amt); h = Math.min(h, reachH(i, u)); }
    let des = hipStand - G.hipK * Lleg * Math.max(amt, 0.25) - red;
    if (!stance) { const u0 = frac(cy), uA = u0 < 0.5 ? u0 : u0 - 0.5; des += G.air * Lleg * amt * Math.sin(Math.PI * clamp((uA - G.duty) / Math.max(0.02, 0.5 - G.duty), 0, 1)); }
    return withDesign ? Math.min(des, h) : h; };
  const hipAt = (cy: number) => { const W = [1, 2, 3, 2, 1], dl = 0.022; let a = 0;
    for (let j = 0; j < 5; j++) a += W[j] * hipRaw(cy + (j - 2) * dl); return Math.min(a / 9, hipRaw(cy, false)); };
  // ---- pelvis / torso
  const u0 = lead(0), ph = TAU * (u0 - G.duty / 2);   // ph = 0 at left mid-stance
  const br = Math.sin(TAU * (time / 3.7 + sd)), ws = Math.sin(TAU * (time / 7.3 + sd * 1.7)) + 0.35 * Math.sin(TAU * (time / 3.1 + sd));
  const swayX = (G.sway * s.hipSway * swayK * amt * Math.cos(ph - TAU * G.lag)) + idle * 0.07 * ws;
  const hipY = hipAt(cyc);
  rig.body.position.set(swayX * k, (hipY - hipStand) * k, 0); rig.body.rotation.set(0, 0, 0);
  const yaw = -Math.cos(TAU * u0) * G.yaw * amt * swayK, roll = G.roll * s.hipSway * amt * swayK * Math.cos(ph) * 0.7 + idle * 0.025 * ws;
  const lean = G.lean * amt + (c.lean ?? 0);
  rig.hips.rotation.set(lean * 0.35, yaw, roll);
  const lookAll = c.look ?? 0, chestLook = lookAll * 0.25;
  rig.chest.rotation.set(lean * 0.65 - breath * 0.012 * br, Math.cos(TAU * (u0 - G.lag * 0.5)) * G.chestYaw * amt * swayK + chestLook - yaw * 0.15, -roll * 1.25);
  // ---- legs (IK, feet pinned while in stance)
  const Jm = rsMatrix(rig, rig.hips, new THREE.Matrix4()), qHips = rsQuat(rig, rig.hips, new THREE.Quaternion());
  for (let i = 0; i < 2; i++) {
    const d = i === 0 ? 1 : -1, u = lead(i), J = rig.thigh[i].position.clone().applyMatrix4(Jm);
    const solveStance = (uu: number, hy: number) => {   // ankle + pitch for a stance phase given the pelvis height hy (raise the pivot angle if out of reach)
      const ct = contact(uu), j = new THREE.Vector3(J.x, J.y - hipY + hy, J.z); let a = ankleAt(ct.zr, ct.mode, ct.ang);
      const far = (q: {z: number; y: number}) => Math.hypot(footX(i) - j.x, q.y - j.y, q.z - j.z) > Lmax;
      if (far(a) && ct.max > ct.ang) { let lo = ct.ang, hi = ct.max; if (!far(ankleAt(ct.zr, ct.mode, hi))) { for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (far(ankleAt(ct.zr, ct.mode, m))) lo = m; else hi = m; } } a = ankleAt(ct.zr, ct.mode, hi); }
      return a; };
    let A: {z: number; y: number; pitch: number};
    if (u < G.duty) A = solveStance(u, hipY);
    else {   // swing: from the toe-off pose to the next heel-strike pose
      const w = (u - G.duty) / (1 - G.duty), a0 = solveStance(G.duty - 1e-4, hipAt(cyc - (u - G.duty))), a1 = solveStance(0, hipAt(cyc + (1 - u)));
      const ez = run > 0.5 ? ease(Math.pow(w, 1.25)) : ease(w), lift = G.lift * Lleg * amt * Math.sin(Math.PI * Math.pow(w, G.liftExp));
      const pm = G.pm * amt, pitch = w < 0.45 ? lerpN(a0.pitch, pm, ease(w / 0.45)) : lerpN(pm, a1.pitch, ease((w - 0.45) / 0.55));
      A = {z: lerpN(a0.z, a1.z, ez), y: lerpN(a0.y, a1.y, ez) + lift, pitch};
      // sole clearance: lowest point of the shoe (heel or toe) stays above the ground mid-swing
      const cp = Math.cos(A.pitch), sp = Math.sin(A.pitch), lowest = Math.min(A.y - ah * cp - hb * sp, A.y - ah * cp + (L.shoeL - back) * sp);
      const clr = 0.05 * Math.sin(Math.PI * w) * amt; if (lowest < clr) A.y += clr - lowest;
    }
    const T = new THREE.Vector3(footX(i), A.y, A.z), toe = d * G.toeOut * (0.4 + 0.6 * amt);
    const pole = new THREE.Vector3(Math.sin(toe) + d * 0.08, 0, Math.cos(toe));
    const ik = twoBone(J, T, L.T, L.S, pole);
    const yT = J.clone().sub(ik.mid).normalize(), zT = perpN(pole, yT, new THREE.Vector3(0, 0, 1)), xT = new THREE.Vector3().crossVectors(yT, zT);
    const qT = basisQ(xT, yT, zT, new THREE.Quaternion());
    rig.thigh[i].quaternion.copy(qHips).invert().multiply(qT);
    rig.shin[i].quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), ik.bend);
    const qShin = qT.clone().multiply(rig.shin[i].quaternion);
    const qFoot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), toe).multiply(_q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), A.pitch));
    rig.foot[i].quaternion.copy(qShin.invert().multiply(qFoot));
  }
  // ---- sitting (FK legs; v5 behaviour) blended over the gait
  if (c.sit) { const q = c.sit, X = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < 2; i++) { rig.thigh[i].quaternion.slerp(_q.setFromAxisAngle(X, -1.57), q); rig.shin[i].quaternion.slerp(_q.setFromAxisAngle(X, 1.57), q); rig.foot[i].quaternion.slerp(_q.identity(), q); }
    const drop = (hipStand - (L.S + L.ankle)) * (c.sitFix ? k : 1);
    rig.body.position.y = lerpN(rig.body.position.y, -drop, q); rig.body.position.x *= 1 - q; rig.hips.rotation.set(rig.hips.rotation.x, rig.hips.rotation.y * (1 - q), rig.hips.rotation.z * (1 - q)); }
  // skirt follows the thighs
  const sk = rig.hips.getObjectByName('skirt') as THREE.Mesh | undefined;
  if (sk) { const base = sk.userData.base as Float32Array, pos = sk.geometry.attributes.position as THREE.BufferAttribute, len = sk.userData.len as number;
    E.setFromQuaternion(rig.thigh[0].quaternion); const aL = -E.x; E.setFromQuaternion(rig.thigh[1].quaternion); const aR = -E.x, py = -L.hipDrop - 0.02;
    for (let i = 0; i < pos.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
      const a = (aR + (aL - aR) * smooth(-0.35, 0.35, x)) * 0.9 * smooth(0, len * 0.6, -y), ca = Math.cos(a), sa = Math.sin(a), dy = y - py;
      pos.setXYZ(i, x, py + dy * ca + z * sa, -dy * sa + z * ca); }
    pos.needsUpdate = true; sk.geometry.computeVertexNormals(); }
  // ---- head: keep the gaze steady (undo pelvis + chest yaw / roll), tiny step nod, sleepwalk tilt
  const stepNod = G.bob * amt * Math.cos(TAU * 2 * (cyc - 0.08));
  rig.head.rotation.set(0.02 * amt + stepNod + breath * 0.01 * br + slp * 0.14 + (c.nod ?? 0), lookAll - rig.chest.rotation.y - rig.hips.rotation.y,
    -(rig.chest.rotation.z + rig.hips.rotation.z) * 0.8 + (c.tilt ?? 0) + slp * (0.2 + 0.04 * Math.sin(TAU * cyc * 0.5)));
  // ---- arms (FK): swing opposite the legs with a lag, run pumping, sleepwalk float, wave, `arms` preset
  const extra = c.armBend ?? 0;
  for (let i = 0; i < 2; i++) {
    const d = i === 0 ? 1 : -1, swing = -Math.cos(TAU * (lead(i) - G.lag)) * amt;   // + = forward (opposite to the same-side leg)
    let flex = G.armFwd * amt + G.armAmp * swing * (swing > 0 ? 1.05 : 0.8) + 0.03 + breath * 0.012 * br;
    let abd = G.abd * (0.5 + 0.5 * amt) + 0.03 + breath * 0.015 * br, twist = run * 0.28 * amt;
    let elbow = lerpN(0.16, G.elbow0, amt) + G.elbowAmp * Math.max(0, swing) + extra, handX = -0.08 * amt * (1 - run) - 0.05;
    if (slp > 0) {   // sleepwalk: arms float forward, slightly uneven, soft elbows, wrists drooping
      const fl = Math.sin(TAU * (cyc * 0.5 + i * 0.3)) * 0.05;
      flex = lerpN(flex, 1.32 + fl + (i === 0 ? 0.05 : -0.04), slp); abd = lerpN(abd, 0.12, slp); elbow = lerpN(elbow, 0.28 + extra, slp); twist = lerpN(twist, 0.35, slp); handX = lerpN(handX, 0.55, slp); }
    if (c.sit) { const q = c.sit; flex = lerpN(flex, 0.42, q); abd = lerpN(abd, 0.05, q); elbow = lerpN(elbow, 1.0 + extra, q); twist = lerpN(twist, 0.25, q); }
    let handZ = 0, handY = 0;
    if (i === 1 && wv > 0) {   // friendly wave
      const wig = Math.sin(wt * 9.5), w2 = Math.sin(wt * 9.5 - 0.9);
      flex = flex * (1 - wv) + 0.22 * wv; abd = abd * (1 - wv) + 2.25 * wv; twist = twist * (1 - wv) - Math.PI / 2 * wv;
      elbow = elbow * (1 - wv) + (0.4 + wig * 0.34) * wv; handZ = w2 * 0.2 * wv; handX = handX * (1 - wv); handY = (Math.PI / 2) * wv * 0.85;
    }
    if (c.arms) { const A = c.arms, q = A.k ?? 1; flex = flex * (1 - q) + A.flex * q; abd = abd * (1 - q) + A.abd * q; elbow = elbow * (1 - q) + A.elbow * q; twist = twist * (1 - q) + (A.twist ?? 0) * q; }
    E.set(-flex, 0, 0); const qf = new THREE.Quaternion().setFromEuler(E);
    E.set(0, -d * twist, 0); const qt = new THREE.Quaternion().setFromEuler(E);
    E.set(0, 0, d * abd); Q.setFromEuler(E);
    rig.up[i].quaternion.copy(Q).multiply(qt).multiply(qf);
    rig.fore[i].rotation.set(-elbow, 0, 0);
    rig.hand[i].rotation.set(handX, handY, handZ);
  }
  // ---- IK hands
  if (c.hands) solveHands(rig, c);
  // ---- blink
  const f = rig.face as THREE.Mesh, ex = (c.expr ?? 'smile') as RExpr;
  if (c.blink && ex !== 'blank' && ex !== 'sleep') {
    if (!rig.blinkM) rig.blinkM = new THREE.MeshStandardMaterial({map: faceTex(ex, {...s.face, closed: true}), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false});
    if (!rig.openM) rig.openM = f.material as THREE.Material;
    const n = Math.floor(time / 2.9 + sd * 3), tb = time - (n - sd * 3) * 2.9, at = 0.6 + frac(Math.sin(n * 91.7 + sd * 13) * 437.1) * 1.9;
    f.material = tb > at && tb < at + 0.12 ? rig.blinkM : rig.openM;
  } else if (rig.openM) f.material = rig.openM;
  // ---- talk (v7): swap in a face with an open mouth; a blink still wins
  if (c.talk !== undefined && ex !== 'blank' && f.material !== rig.blinkM) {
    if (!rig.openM) rig.openM = f.material as THREE.Material;
    const lv = c.talk < 0.3 ? 0 : c.talk < 0.68 ? 1 : 2;
    if (lv && !rig.talkM[lv]) rig.talkM[lv] = new THREE.MeshStandardMaterial({map: faceTex(ex, {...s.face, mouth: lv}), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false});
    f.material = lv ? rig.talkM[lv] : rig.openM;
  }
}

/** world-space (or character-local) direction/point helpers for hand targets */
function toRS(c: RobloxP, k: number, v: V3, space: 'local' | 'world', dir: boolean) {
  const o = new THREE.Vector3(...v); if (space === 'world') { if (!dir) o.sub(new THREE.Vector3(...c.p)); o.applyAxisAngle(new THREE.Vector3(0, 1, 0), -c.ry); }
  return dir ? o.normalize() : o.divideScalar(k);
}
function solveHands(rig: Rig, c: RobloxP) {
  const H = c.hands!, {s, L} = rig, k = s.stud, space = H.space ?? 'local';
  const qChest = rsQuat(rig, rig.chest, new THREE.Quaternion()), qChestInv = qChest.clone().invert();
  const mChestInv = rsMatrix(rig, rig.chest, new THREE.Matrix4()).invert();
  const grip = -L.handL / 2 + 0.05;
  // covering your own ears = scared turtle: the head sinks between the shrugged shoulders and nods a little (short Roblox arms reach)
  const earK = Math.max(H.l === 'ear' || (H.l as any)?.at === 'ear' ? (H.kl ?? H.k ?? 1) : 0, H.r === 'ear' || (H.r as any)?.at === 'ear' ? (H.kr ?? H.k ?? 1) : 0);
  if (earK > 0) { rig.neck.position.y -= 0.16 * earK; rig.head.rotation.x += 0.12 * earK; }
  const headC = rsPos(rig, rig.head);
  let ears = 0;
  for (let i = 0; i < 2; i++) {
    const tgt = i === 0 ? H.l : H.r, kk = clamp((i === 0 ? H.kl : H.kr) ?? H.k ?? 1, 0, 1); if (!tgt || kk <= 0) continue;
    const d = i === 0 ? 1 : -1, o = (Array.isArray(tgt) || tgt === 'ear') ? {at: tgt} as {at: V3 | 'ear'; palm?: V3; fingers?: V3; elbow?: V3} : tgt;
    let T: THREE.Vector3, palm: THREE.Vector3 | null = null, fingers: THREE.Vector3 | null = null, pole: THREE.Vector3;
    if (o.at === 'ear') {   // own ear: hand centre just outside the head side, palm onto the head, fingers up and a bit back
      const e = rsPos(rig, rig.head.getObjectByName(i === 0 ? 'earL' : 'earR')!), out = e.clone().sub(headC); out.y = 0; out.normalize();
      T = e.addScaledVector(out, s.arm * 0.42).add(new THREE.Vector3(0, -0.12, 0.34)); palm = out.clone().negate(); fingers = new THREE.Vector3(0, 1, -0.1).normalize();   // v7 (judge v2): flat hands OUTSIDE the hair, a bit forward so they read from the front
      pole = new THREE.Vector3(d * 1, -0.5, 0.6); ears += kk;
    } else {
      T = toRS(c, k, o.at as V3, space, false); if (o.palm) palm = toRS(c, k, o.palm, space, true); if (o.fingers) fingers = toRS(c, k, o.fingers, space, true);
      pole = o.elbow ? toRS(c, k, o.elbow, space, true) : new THREE.Vector3(d * 0.8, -1, -0.5);
    }
    // to chest-local
    T.applyMatrix4(mChestInv); if (palm) palm.applyQuaternion(qChestInv); if (fingers) fingers.applyQuaternion(qChestInv); pole.applyQuaternion(qChestInv);
    const up = rig.up[i], S = rig.base.up[i].clone(), l1 = L.upL, l2 = L.foreL, reach = l1 + l2 - grip;
    // shoulder shrug / reach when the target is too far (up to ~0.2 studs), elbow + wrist stretch (hidden by the joint fillers)
    const dist0 = T.distanceTo(S), over = Math.max(0, dist0 - reach * 0.9);
    if (over > 0) { const dir = T.clone().sub(S).normalize(), sh = Math.min(over, 0.26); S.add(new THREE.Vector3(dir.x * 0.5, Math.max(0, dir.y) * 0.9 + 0.15, dir.z * 0.8).normalize().multiplyScalar(sh)); }
    const stretch = clamp((T.distanceTo(S) - reach * 0.98) / 2, 0, 0.07);
    const lu = l1 + stretch, lf = l2 + stretch;
    up.position.lerpVectors(rig.base.up[i], S, kk);
    // hand orientation: fingers along the forearm (projected off the palm normal) unless given
    let f = fingers ? fingers.clone() : T.clone().sub(S).normalize(), W = T.clone(), ik = twoBone(S, W, lu, lf, pole);
    for (let it = 0; it < 3; it++) {
      const fore = W.clone().sub(ik.mid).normalize();
      f = fingers ? fingers.clone() : fore.clone();
      if (palm) f = perpN(f, palm.clone().normalize(), fore);
      W = T.clone().addScaledVector(f, grip);   // grip point is `-grip` along the hand's -y axis (= fingers)
      ik = twoBone(S, W, lu, lf, pole);
    }
    const yA = S.clone().sub(ik.mid).normalize(), zA = perpN(pole.clone().negate(), yA, new THREE.Vector3(0, 0, 1)), xA = new THREE.Vector3().crossVectors(yA, zA);
    const qUp = basisQ(xA, yA, zA, new THREE.Quaternion());
    const qFore = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -ik.bend);
    let qHand = new THREE.Quaternion();
    if (palm) { const yH = f.clone().negate(), n = perpN(palm, yH, palm), xH = n.clone().multiplyScalar(-d), zH = new THREE.Vector3().crossVectors(xH, yH);
      qHand = qUp.clone().multiply(qFore).invert().multiply(basisQ(xH, yH, zH, _q2)); }
    else { const fore = ik.end.clone().sub(ik.mid).normalize(), qa = new THREE.Quaternion().setFromUnitVectors(fore.clone().negate(), f.clone().negate());   // bend the wrist toward the finger direction
      qHand = qUp.clone().multiply(qFore).invert().multiply(qa.multiply(qUp.clone().multiply(qFore))); }
    up.quaternion.slerp(qUp, kk); rig.fore[i].quaternion.slerp(qFore, kk); rig.hand[i].quaternion.slerp(qHand, kk);
    rig.fore[i].position.y = -(l1 + stretch * kk); rig.hand[i].position.y = -(l2 + stretch * kk);
  }
}

/** world position of a named point on a posed character: 'earL' | 'earR' | 'head' | 'handL' | 'handR' | 'palmL' | 'palmR' | 'chest' */
const PROBES = new Map<RWho, Rig>();
export function robloxPoint(c: RobloxP, name: 'earL' | 'earR' | 'head' | 'handL' | 'handR' | 'palmL' | 'palmR' | 'chest', space: 'world' | 'local' = 'world'): V3 {
  let rig = PROBES.get(c.who); if (!rig) { rig = buildRoblox(c.who, 'blank'); PROBES.set(c.who, rig); }
  poseRoblox(rig, c);
  const obj = name === 'earL' || name === 'earR' ? rig.head.getObjectByName(name)! : name === 'head' ? rig.head : name === 'chest' ? rig.chest
    : rig.hand[name.endsWith('L') ? 0 : 1].getObjectByName(name.startsWith('palm') ? 'palm' : 'grip')!;
  const v = rsPos(rig, obj).multiplyScalar(rig.s.stud); if (space === 'local') return [v.x, v.y, v.z];
  v.applyAxisAngle(new THREE.Vector3(0, 1, 0), c.ry).add(new THREE.Vector3(...c.p)); return [v.x, v.y, v.z];
}
/** hand targets that put this character's palms over another character's ears (picks the hand nearest each ear) */
export function coverEars(other: RobloxP, me: RobloxP, k = 1): RHands {
  const eL = robloxPoint(other, 'earL'), eR = robloxPoint(other, 'earR'), hC = robloxPoint(other, 'head');
  const mk = (e: V3) => { const out = new THREE.Vector3(e[0] - hC[0], 0, e[2] - hC[2]).normalize(), s = SPECS[me.who];
    const at: V3 = [e[0] + out.x * s.arm * 0.42 * s.stud, e[1] - 0.005, e[2] + out.z * s.arm * 0.42 * s.stud];   // v7: outside the hair
    return {at, palm: [-out.x, 0, -out.z] as V3, fingers: [0, 1, 0] as V3}; };
  // my left hand is on my +x side: world direction of my local +x
  const lx = Math.cos(me.ry), lz = -Math.sin(me.ry), sL = (eL[0] - me.p[0]) * lx + (eL[2] - me.p[2]) * lz, sR = (eR[0] - me.p[0]) * lx + (eR[2] - me.p[2]) * lz;
  return sL >= sR ? {l: mk(eL), r: mk(eR), k, space: 'world'} : {l: mk(eR), r: mk(eL), k, space: 'world'};
}

// v4/v5 pose kept for `legacyWalk` (straight-leg walk, feet skate)
function poseLegacy(rig: Rig, c: RobloxP) {
  for (let i = 0; i < 2; i++) { rig.up[i].position.copy(rig.base.up[i]); rig.fore[i].position.copy(rig.base.fore[i]); rig.hand[i].position.copy(rig.base.hand[i]); }
  rig.body.rotation.set(0, 0, 0); rig.neck.position.y = rig.base.neck;
  const {s, L} = rig, k = s.stud, sw = c.stride ?? (c.walk ? 1 : 0), wv = c.wave ?? 0, t = c.waveT ?? 0, swayK = c.sway ?? 1;
  const ph = (c.walk ?? 0) * Math.PI;   // one step = PI
  const stepS = (c.stepLen ?? s.stepLen) / k;   // studs per step
  const duty = 0.56, C = 2 * stepS * sw, hipY0 = s.legH - L.hipDrop;
  const toe = L.shoeL - (s.depth * 0.48 + 0.03), heel = s.depth * 0.48 + 0.03;
  // foot targets (z forward, y = ankle height above ground) for left (0) and right (1)
  const feet: {z: number; y: number; stance: boolean; u: number}[] = [];
  for (let i = 0; i < 2; i++) {
    let u = ((ph / (2 * Math.PI)) + (i === 0 ? 0 : 0.5)) % 1; if (u < 0) u += 1;
    if (u < duty) feet.push({z: C * (duty / 2 - u), y: L.ankle, stance: true, u: u / duty});
    else { const v = (u - duty) / (1 - duty), e = 1 - (1 - v) ** 2.2 * (1 + 1.2 * v) / 1; feet.push({z: C * (-duty / 2 + duty * e), y: L.ankle + Math.sin(Math.PI * Math.min(1, v * 1.3)) * 0.17 * sw, stance: false, u: v}); }
  }
  // hip height: highest pose the stance leg allows with a soft knee, slightly damped (toe-off / heel-strike take the rest)
  const Lw = (L.T + L.S) * 0.985;
  let hip = hipY0 - 0.012;
  if (sw > 0.001) { let hmin = Infinity; for (const f of feet) if (f.stance) hmin = Math.min(hmin, L.ankle + Math.sqrt(Math.max(0, Lw * Lw - (f.z * 0.55) ** 2)));
    hip = Math.min(hipY0, hmin === Infinity ? hipY0 : hmin); hip = hip - 0.025 * sw; }
  rig.body.position.y = hip - hipY0;
  // hip sway toward the stance leg + pelvis yaw following the swing leg, chest counter-rotation
  const sway = Math.sin(ph) * 0.07 * s.hipSway * sw * swayK;
  rig.body.position.x = sway;
  const lookAll = c.look ?? 0, chestLook = lookAll * 0.25;
  rig.hips.rotation.set(0, -Math.cos(ph) * 0.11 * sw * swayK, Math.sin(ph) * 0.035 * s.hipSway * sw * swayK);   // swing-side hip leads and drops
  rig.chest.rotation.set(0.03 * sw, Math.cos(ph) * 0.18 * sw * swayK + chestLook, -Math.sin(ph) * 0.05 * s.hipSway * sw * swayK);   // shoulders counter-rotate
  // legs
  // v4 (2026-11-29, Mahdi: crouched legs looked short): Roblox-style walk — straight legs swinging from the hip, the knee bends only
  // while the leg swings forward, pelvis stays high (tiny bob). IK kept as an option: c.ikWalk = true.
  if (!c.ikWalk) {
    rig.body.position.y = -Math.abs(Math.sin(ph)) * 0.035 * sw * 0 - (1 - Math.abs(Math.cos(ph))) * 0.03 * sw;
    for (let i = 0; i < 2; i++) {
      const sg = i === 0 ? 1 : -1, a = Math.sin(ph) * sg;   // + = this leg forward
      const fwd = Math.cos(ph) * sg;                          // + = moving forward (swing phase)
      const th = a * 0.62 * sw, knee = Math.max(0, fwd) * 0.55 * sw * (0.6 + 0.4 * Math.max(0, -a));
      rig.thigh[i].rotation.set(-th, 0, 0); rig.shin[i].rotation.set(knee, 0, 0); rig.foot[i].rotation.set(th - knee, 0, 0);
    }
  }
  else for (let i = 0; i < 2; i++) {
    const f = feet[i], [th, knee, pitch] = legIK(L.T, L.S, hip, f.z, f.y, toe, heel);
    let footPitch = pitch; if (!f.stance) footPitch += -0.12 * Math.sin(Math.PI * f.u) * sw + 0.3 * Math.max(0, 1 - f.u * 3) * sw;
    rig.thigh[i].rotation.set(-th, 0, 0); rig.shin[i].rotation.set(knee, 0, 0);
    // keep the shoe level with the ground: undo thigh + shin, then apply the contact pitch (+ = toe down)
    rig.foot[i].rotation.set(th - knee + footPitch, 0, 0);
  }
  const sk = rig.hips.getObjectByName('skirt') as THREE.Mesh | undefined;
  if (sk) { const base = sk.userData.base as Float32Array, pos = sk.geometry.attributes.position as THREE.BufferAttribute, len = sk.userData.len as number;
    const aL = -rig.thigh[0].rotation.x, aR = -rig.thigh[1].rotation.x, py = -L.hipDrop - 0.02;
    for (let i = 0; i < pos.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
      const a = (aR + (aL - aR) * smooth(-0.35, 0.35, x)) * 0.9 * smooth(0, len * 0.6, -y), ca = Math.cos(a), sa = Math.sin(a), dy = y - py;
      pos.setXYZ(i, x, py + dy * ca + z * sa, -dy * sa + z * ca); }
    pos.needsUpdate = true; sk.geometry.computeVertexNormals(); }
  // arms: swing opposite to the legs, elbows bend more on the forward swing; right arm blends into the wave
  const extra = c.armBend ?? 0;
  for (let i = 0; i < 2; i++) {
    const d = i === 0 ? 1 : -1, swing = (i === 0 ? -1 : 1) * Math.cos(ph - 0.25) * 0.48 * sw;   // + = forward
    let flex = swing + 0.04, abd = 0.025 + 0.03 * sw, twist = 0, elbow = 0.12 + 0.3 * sw * Math.max(0, swing / 0.48) + 0.08 * sw + extra, handZ = 0, handX = -0.1 * sw;
    if (i === 1 && wv > 0) {   // friendly wave: upper arm out and a bit forward, forearm up, waggle at the elbow, hand flaps
      const wig = Math.sin(t * 9.5), w2 = Math.sin(t * 9.5 - 0.9);
      flex = flex * (1 - wv) + 0.22 * wv; abd = abd * (1 - wv) + 2.25 * wv; twist = -Math.PI / 2 * wv;
      elbow = elbow * (1 - wv) + (0.4 + wig * 0.34) * wv; handZ = w2 * 0.2 * wv; handX = handX * (1 - wv);
    }
    if (c.arms) { const A = c.arms, k = A.k ?? 1; flex = flex * (1 - k) + A.flex * k; abd = abd * (1 - k) + A.abd * k; elbow = elbow * (1 - k) + A.elbow * k; twist = twist * (1 - k) + (A.twist ?? 0) * (i === 1 ? 1 : -1) * k; }
    E.set(-flex, 0, 0); const qf = new THREE.Quaternion().setFromEuler(E);
    E.set(0, twist, 0); const qt = new THREE.Quaternion().setFromEuler(E);
    E.set(0, 0, d * abd); Q.setFromEuler(E);
    rig.up[i].quaternion.copy(Q).multiply(qt).multiply(qf);
    rig.fore[i].rotation.set(-elbow, 0, 0);
    rig.hand[i].rotation.set(handX, i === 1 ? (Math.PI / 2) * wv * 0.85 : 0, handZ);
  }
  // head: the rest of the look, minus the chest/pelvis yaw so the gaze stays steady while walking
  rig.head.rotation.set(0.03 * sw - 0.02 * Math.abs(Math.sin(ph)) * sw, lookAll - rig.chest.rotation.y - rig.hips.rotation.y + chestLook * 0, 0);
  // SIT (2026-11-29): thighs forward 90 deg, shins down; hips drop to shin height so the feet stay on the floor (seat height = sitH()).
  if (c.sit) { const q = c.sit;
    for (let i = 0; i < 2; i++) { rig.thigh[i].rotation.set(-1.57 * q, 0, 0); rig.shin[i].rotation.set(1.57 * q, 0, 0); rig.foot[i].rotation.set(0, 0, 0); }
    rig.body.position.y = -q * (hipY0 - (L.S + L.ankle)); rig.body.position.x = 0; }
  if (c.nod) rig.head.rotation.x += c.nod;
}


/** one animated character */
export const Roblox: React.FC<{c: RobloxP}> = ({c}) => {
  const rig = useMemo(() => buildRoblox(c.who, c.expr ?? 'smile'), [c.who, c.expr]);
  let fr = 0; try { fr = useCurrentFrame(); } catch { fr = 0; }
  poseRoblox(rig, c.t === undefined ? {...c, t: fr / 30} : c);
  return <primitive object={rig.root} position={c.p} rotation={[0, c.ry, 0]} />;
};

/** height of the hip joint above the floor when sitting (metres) — put a chair seat about 0.05 below this */
export function sitHeight(who: RWho) { const s = SPECS[who], a = s.ankle ?? 0.27; return ((s.legH - 0.18 - a) / 2 + a) * s.stud; }
