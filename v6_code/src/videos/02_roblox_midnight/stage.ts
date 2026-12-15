// 05 roblox test staging: mom + kid walk in from the left (street side of the sidewalk), dad from the right (shop side);
// they spot each other, wave, pass, the kid looks back and waves again. Roblox characters live in ROBLOX(f) (engine/chars/roblox).
import {TOTAL, shotAt, type V3} from '../../engine/core/clock';
import {PersonP} from '../../engine/chars/rig';
import type {CarP, MeterP, Things} from '../../engine/kits/downtown/street';
import type {CartP} from '../../engine/kits/grocery/store';
import type {RobloxP} from '../../engine/chars/roblox';
export {TOTAL, shotAt};
export type Stage = {people: PersonP[]; carts: CartP[]; extra: string[]; cars: CarP[]; meters: MeterP[]; things: Things; clock: number; nStoryCars: number};
export function stage(f: number): Stage {
  const K: CarP[] = [{p: [12.5, 0, 9.45], ry: Math.PI, col: '#2f4f6a'}, {p: [-13.5, 0, 9.45], ry: Math.PI, col: '#a8443a'}, {p: [-3, 0, 16.95], ry: 0, col: '#d8b45a'}];
  return {people: [], carts: [], extra: [], cars: K, meters: [], things: {}, clock: 9 + f / 30 / 120, nStoryCars: K.length};
}
// ---- walking: piecewise speed (m/s) -> distance; steps = distance / step length
const sm = (a: number, b: number, t: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const dist = (t: number, v1: number, v2: number) => {   // fast until 3 s, slower while greeting 3..7 s, fast again
  let d = 0; const dt = 1 / 60; for (let s = 0; s < t; s += dt) { const k = sm(2.6, 3.4, s) - sm(6.6, 7.4, s); d += (v1 * (1 - k) + v2 * k) * dt; } return d; };
const Z_MOM = 6.95, Z_KID = 7.85, Z_DAD = 5.6;
// metres per step: must equal the foot travel the Roblox IK walk uses (v3), otherwise the planted feet skate
const STEP = {mom: 0.5, kid: 0.5, dad: 0.56};
export const LEFT0 = -5.6, RIGHT0 = 6.2;
export function ROBLOX(_f: number): RobloxP[] { return [];
}
export function ROBLOX_OLD(f: number): RobloxP[] {
  const t = f / 30, dm = dist(t, 1.15, 0.7), dd = dist(t, 1.2, 0.72);
  const xm = LEFT0 + dm, xd = RIGHT0 - dd;
  const gap = xd - xm;
  // greeting: everybody waves 3.0..5.6; kid waves again looking back 7.6..9.8
  const w1 = sm(3.0, 3.5, t) - sm(5.2, 5.7, t), w2 = sm(7.5, 8.0, t);
  const lookAt = (from: number, z0: number, to: number, z1: number) => Math.atan2(to - from, z1 - z0);   // world yaw toward the other
  const facing = Math.PI / 2;   // walking +x
  const momLook = Math.max(-1.0, Math.min(1.0, (lookAt(xm, Z_MOM, xd, Z_DAD) - facing))) * sm(2.8, 3.4, t) * (1 - sm(6.6, 7.2, t));
  const dadLook = Math.max(-1.0, Math.min(1.0, (lookAt(xd, Z_DAD, xm, Z_MOM) + facing))) * sm(3.0, 3.6, t) * (1 - sm(6.4, 7.0, t));
  const kidTurn = sm(7.3, 8.0, t), tk = Math.min(t, 7.55), dk = dist(tk, 1.15, 0.7);   // kid stops, turns round, waves back at dad
  return [
    {who: 'mom', p: [xm, 0, Z_MOM], ry: facing, walk: dm / STEP.mom, stepLen: STEP.mom, look: momLook, wave: w1 * 0.85, waveT: t, expr: w1 > 0.3 ? 'laugh' : 'smile'},
    {who: 'kid', p: [LEFT0 + dk + 0.25, 0, Z_KID], ry: facing + kidTurn * Math.PI * 0.92, walk: dk / STEP.kid, stepLen: STEP.kid, stride: 1 - kidTurn, look: momLook * 0.45 * (1 - kidTurn), wave: Math.max(w1, w2), waveT: t * 1.2, expr: 'laugh'},
    {who: 'dad', p: [xd, 0, Z_DAD], ry: -facing, walk: dd / STEP.dad, stepLen: STEP.dad, look: dadLook, wave: w1 * 0.9 * (1 - sm(5.6, 6, t)), waveT: t + 0.4, expr: 'grin'},
  ];
}
export const GAP = (f: number) => { const r = ROBLOX(f); return r[2].p[0] - r[0].p[0]; };
