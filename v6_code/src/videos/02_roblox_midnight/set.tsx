// 09 MIDNIGHT ICE CREAM (story v3, 2026-11-29): street at night + truck encounter, kitchen, Leo's room. One set per shot.
import React from 'react';
import * as THREE from 'three';
import type {Tod} from '../../engine/look/look';
import {useMats, type Mats} from '../../engine/kits/grocery/store';
import {Suburb, SUBURB} from '../../engine/kits/suburb/suburb';
import {IceCreamTruck} from '../../engine/kits/suburb/icecream';
import {Bedroom, Lying, Blanket, ROOM, Notes} from '../../engine/kits/suburb/bedroom';
import {Roblox, sitHeight, robloxPoint, coverEars, type RWho, type RExpr, type RobloxP} from '../../engine/chars/roblox';
import {shotAt} from '../../engine/core/clock';
import type {Stage} from './stage';
import {ROOM_P, TP} from './solids';
import {TAKES} from './takes';
import {MOUTH} from './mouth';
/** v4 lip sync (2026-11-30): mouth follows the voice loudness, only while this character's own words are spoken ([start, end] seconds) */
const talkAt = (t: number, ranges: [number, number][]) => {
  if (!ranges.some(([a, b]) => t >= a - 0.03 && t <= b + 0.03)) return 0;
  const v = MOUTH[Math.round(t * 30)] ?? 0; return v * (0.75 + 0.25 * Math.sin(t * 31));   // a little syllable flutter
};
const MOM_WORDS: [number, number][] = [[6.566, 7.83], [8.2, 8.94]];   // "there's only one way to stop it:" / "cover your ears."

export const AUDIO: {voice: string | null; bed: string | null} = {voice: 'midnight/voice.mp3', bed: 'midnight/bed.mp3'};
export const useSetData = () => useMats();
type P = {d: Mats; f: number; st: Stage; cam: THREE.Vector3; vel: (THREE.Vector3 | null)[]; tod: Tod};
const sm = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
// v6 motion (2026-11-29): hands are placed with IK (RobloxP.hands) so they really touch ears / the cone; gaits are planted (walk = distance / stepLen).
const OWN_EARS = {l: 'ear' as const, r: 'ear' as const};
/** the kid looks at his open hands: both in front of the chest, palms up (character-local metres) */
const LOOKHANDS = {l: {at: [0.21, 1.02, 0.22] as [number, number, number], palm: [-0.25, -0.2, -1] as [number, number, number], fingers: [-0.1, 1, 0.25] as [number, number, number], elbow: [0.4, -1, -0.1] as [number, number, number]},
  r: {at: [-0.21, 1.02, 0.22] as [number, number, number], palm: [0.25, -0.2, -1] as [number, number, number], fingers: [0.1, 1, 0.25] as [number, number, number], elbow: [-0.4, -1, -0.1] as [number, number, number]}};
const STREET = ['truckface', 'town', 'sleepwalk', 'gone', 'run', 'freezer', 'frozen', 'noface', 'cone', 'cover', 'blink', 'drop', 'flee'];
const KITCHEN = ['mom', 'momears', 'ears'];
/** v3 (judge v2 fix 4): a soft warm key that follows the subject of every shot: 45 deg off the camera axis, a little above the face,
 *  so faces never go black at night and never go flat (the v2 kitchen fill sat ON the camera axis). Subject = the take's pos: point. */
const SUBJ: Record<string, THREE.Vector3> = Object.fromEntries(TAKES.map((tk) => { const m = /pos:([-\d.]+),([-\d.]+),([-\d.]+)/.exec(tk.keys[0].sub[0]);
  return [tk.name, m ? new THREE.Vector3(+m[1], +m[2], +m[3]) : new THREE.Vector3()]; }));
const FaceKey: React.FC<{n: string; cam: THREE.Vector3; i?: number; side?: number; c?: string}> = ({n, cam, i = 2.6, side = 1, c = '#ffe2c4'}) => {
  const s = SUBJ[n]; if (!s) return null;
  const d = new THREE.Vector3(cam.x - s.x, 0, cam.z - s.z); if (d.lengthSq() < 1e-6) d.set(0, 0, 1); d.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), side * 0.8);
  return <pointLight position={[s.x + d.x * 1.1, s.y + 0.55, s.z + d.z * 1.1]} intensity={i} distance={3.2} decay={1.8} color={c} />;
};

const Cone: React.FC<{p: [number, number, number]; rx?: number}> = ({p, rx = 0}) => (
  <group position={p} rotation={[rx, 0, 0]}>
    <mesh position={[0, -0.07, 0]} rotation={[Math.PI, 0, 0]} castShadow><coneGeometry args={[0.05, 0.16, 14]} /><meshStandardMaterial color="#d9a45b" roughness={0.6} /></mesh>
    <mesh position={[0, 0.03, 0]} castShadow><sphereGeometry args={[0.06, 16, 12]} /><meshStandardMaterial color="#f4a6c0" roughness={0.5} /></mesh>
  </group>);

const FROZEN: [RWho, RExpr][] = [['maya', 'scared'], ['sam', 'sad'], ['nina', 'scared'], ['sam', 'scared'], ['maya', 'sad'], ['nina', 'sleep']];

export const SetBefore: React.FC<P> = ({f, cam}) => {
  const sh = shotAt(f), t = f / 30, n = sh.name;
  const [rx, , rz] = ROOM_P;
  if (STREET.includes(n)) {
    const enc = !['truckface', 'town', 'sleepwalk'].includes(n);                  // encounter: the truck parked at TP, rear doors open
    const tr: {p: [number, number, number]; ry: number; roll: number} = enc ? {p: TP, ry: 0, roll: 0} : {p: [40 - 2.0 * t, 0, 10.6], ry: Math.PI, roll: (2.0 * t) / 0.5};
    const doors = n === 'gone' ? 1 - sm((t - 4.85) / 0.55) : enc ? 1 : 0;
    const kids: React.ReactNode[] = [];
    if (n === 'freezer' || n === 'frozen' || n === 'gone') FROZEN.forEach(([who, ex], i) => { const bx = -2.6 + (i % 3) * 1.2, bz = i < 3 ? -0.55 : 0.55;
      kids.push(<Roblox key={'fz' + i} c={{who, p: [TP[0] + bx, 1.0, TP[2] + bz], ry: -Math.PI / 2, expr: ex, arms: {flex: 0.05, abd: 0.04, elbow: 0.1}}} />); });   // v3: arms at the sides, inside the ice
    const people: RobloxP[] = [];
    let cone: [number, number, number] | null = null, coneRx = 0;
    if (n === 'sleepwalk') { const x = 8.95 + 0.55 * (t - 2.4); people.push({who: 'sam', p: [x, 0, 12.2], ry: Math.PI / 2, walk: (x - 8.95) / 0.3, stepLen: 0.3, sleepwalk: 1, expr: 'sleep', t}); }
    if (n === 'run') { const x = -12 + 6.2 * (t - 15.45); people.push({who: 'kid', p: [x, 0.12, 6.6], ry: Math.PI / 2, walk: (x + 12) / 1.2, stepLen: 1.2, run: 1, expr: 'scared', sway: 1.2, t}); }
    const N = n === 'noface' ? 'cone' : n === 'drop' ? 'blink' : n === 'frozen' ? 'freezer' : n;   // v3 split shots stage like their parent
    if (N === 'freezer' || N === 'cone' || N === 'cover' || N === 'blink') {   // the faceless man stands at the open freezer, Leo faces him
      const awake = N === 'blink' && t > 23.9, drop = N === 'blink' ? sm((t - 24.55) / 0.35) : 0;
      const give = N === 'cone' ? sm((t - 20.4) / 0.9) : N === 'freezer' ? 0 : 1;
      const holding = N === 'cover' || N === 'blink';   // Leo has the cone
      // Ollie: right hand (his -z side, toward the camera) holds the cone out at chest height, handshake grip; withdraws once Leo has it
      const ollie: RobloxP = {who: 'icecream', p: holding ? [0.45, 0, 10.05] : [0.0, 0, 9.6],   // v3: the ice cream man (tall, whites, paper hat); steps back out of the cover camera once Leo has the cone
        ry: -Math.PI / 2, expr: 'blank', nod: 0.2, lean: holding ? 0.08 : 0.12 + 0.12 * give, t,   // leans toward the child
        hands: {r: {at: [-0.3, lerp(0.92, 0.9, give), lerp(0.36, 0.5, give)], palm: [1, 0, 0], fingers: [0, 0.15, 1], elbow: [-0.4, -1, -0.4]}, k: holding ? 0 : N === 'freezer' ? 0.5 : 1}};
      people.push(ollie);
      const oh = robloxPoint(ollie, 'handR'), coneO: [number, number, number] = [oh[0], oh[1] + 0.26, oh[2]];   // cone stands in his fist
      const leoP: [number, number, number] = [-0.72, 0, 9.6];
      // Leo: hypnotised reach up for the cone (left hand), then holds it up in front of him in his left hand; drops it when he wakes
      const leoHold: [number, number, number] = [0.22, 0.48, 0.3];   // v3: cone held low + out to the side (was at his mouth)
      const leo: RobloxP = {who: 'leo', p: leoP, ry: Math.PI / 2, t, expr: N === 'blink' ? (t < 23.88 ? 'trance' : t < 24.02 ? 'sleep' : 'wow') : 'trance', nod: holding ? 0.1 : 0.05,
        hands: holding
          ? {l: {at: leoHold, palm: [-1, 0, 0], fingers: [0, 0.1, 1]}, k: 1 - drop}
          : {l: {at: [-(oh[2] - leoP[2]), oh[1] + 0.02, oh[0] - 0.12 - leoP[0]], palm: [-1, 0, 0.3], fingers: [0, 0.3, 1]},   // world -> Leo local: x = -dz, z = dx (reaches up for it)
             r: {at: [-0.12, 0.5, 0.17], fingers: [0, 0.2, 1]}, kl: N === 'freezer' ? 0.6 : 1, kr: N === 'freezer' ? 0.3 : 0.5}};
      people.push(leo);
      if (N === 'cover' || N === 'blink') { const kid: RobloxP = {who: 'kid', p: [leoP[0] - 0.27, 0, 9.6], ry: Math.PI / 2, expr: t < 22.5 ? 'scared' : 'angry', lean: 0.12, t};   // v4: scared, then determined (holds on)
        kid.hands = coverEars(leo, kid, N === 'cover' ? sm((t - 21.95) / 0.35) : 1); people.push(kid); }
      if (N !== 'freezer') {
        if (holding) { const h = robloxPoint({...leo, hands: {...leo.hands, k: 1}}, 'handL'); cone = [h[0] + 0.05 * drop, lerp(h[1] + 0.19, 0.08, drop * drop), h[2] + 0.15 * drop]; }
        else cone = coneO;
      }
      coneRx = drop * 2.2;
    }
    if (n === 'flee') { const d = 4.8 * (t - 25.45);   // v6: a bit slower so the short legs can carry it (cadence ~4.5-5.5 steps/s)
      people.push({who: 'kid', p: [2.6 - d, 0.12, 6.2], ry: -Math.PI / 2, walk: d / 1.1, stepLen: 1.1, run: 1, expr: 'scared', sway: 1.2, t});
      people.push({who: 'leo', p: [3.0 - d, 0.12, 7.0], ry: -Math.PI / 2, walk: d / 0.85, stepLen: 0.85, run: 1, expr: 'scared', sway: 1.2, t});
      cone = [-0.62, 0.08, 9.75]; coneRx = 2.2; }
    return (<>
      <Suburb night />
      <IceCreamTruck t={{p: tr.p, ry: tr.ry, lights: 1, wheelRot: tr.roll, doors, inner: enc ? 1 : 0}} />
      {kids}
      {people.map((c, i) => <Roblox key={'pp' + i + c.who} c={c} />)}
      {cone && <Cone p={cone} rx={coneRx} />}
      {n === 'sleepwalk' && <Notes p={[8.95 + 0.55 * (t - 2.4), 1.75, 12.2]} t={t} on={1} />}
      {(n === 'cone' || n === 'freezer') && <Notes p={[-0.72, 1.55, 9.6]} t={t} on={0.9} />}
      {SUBURB.lampsX.map((x) => <pointLight key={x} position={[x, 3.9, 7.3]} intensity={26} distance={16} decay={1.6} color={'#ffcf88'} />)}
      {enc && <pointLight position={[-0.6, 2.2, 8.2]} intensity={7} distance={6} decay={1.5} color={'#ffe2b8'} />}
      {enc && <pointLight position={[0.3, 1.8, 10.4]} intensity={10} distance={6} decay={1.5} color={'#8fc8ff'} />}
      {n === 'noface' && <pointLight position={[-0.9, 0.9, 9.3]} intensity={3} distance={2.5} decay={1.6} color={'#9fc4ff'} />}
      {n !== 'truckface' && n !== 'town' && <FaceKey n={n} cam={cam} />}
    </>);
  }
  if (KITCHEN.includes(n)) {
    const S_ = ROOM.seats, [sx, sz, sry] = S_.back;
    const who2: RWho = n === 'ears' ? 'kid' : 'mom', lift = who2 === 'kid' ? 0.26 : 0.18, back = 0.18;   // v3: lower boosters + sit back so thighs clear the table
    const mm = n !== 'ears', hands = {...OWN_EARS, k: mm ? sm((t - 8.15) / 0.3) * (1 - sm((t - 9.0) / 0.25)) : sm((t - 9.3) / 0.3)};
    // v3 light (judge v2 fix 1): pendant 0.45 without shadows, warm key from the side + above (not on the camera axis), cool window rim behind
    return (<>
      <Bedroom r={{kind: 'kitchen', p: ROOM_P, lamp: 0.45, lampShadow: false, wind: 0.05, windT: t, night: true}} />
      <pointLight position={[rx + 0.95, 2.05, rz + 0.95]} intensity={3.2} distance={4} decay={1.6} color="#ffdcb4" />
      <pointLight position={[rx - 0.7, 1.75, rz - 0.9]} intensity={3.5} distance={3.2} decay={1.6} color="#a9bfff" />
      {lift > 0 && <mesh position={[rx + sx, ROOM.seat + lift / 2, rz + sz - back]} castShadow receiveShadow><boxGeometry args={[0.42, lift, 0.4]} /><meshStandardMaterial color="#d94f6a" roughness={0.8} /></mesh>}
      <Roblox c={{who: who2, p: [rx + sx, ROOM.seat + lift + 0.07 - sitHeight(who2), rz + sz - 0.05 - back], ry: sry, sit: 1, sitFix: true, hands, t, blink: true, expr: mm ? (t < 8.15 ? 'worried' : 'angry') : 'scared', talk: mm ? talkAt(t, MOM_WORDS) : undefined, nod: mm ? 0.05 + 0.06 * talkAt(t, MOM_WORDS) : 0}} />
    </>);
  }
  // ---- Leo's room
  const b = ROOM.bed, bz = rz + (b.z0 + b.z1) / 2, day = n === 'safe';
  const open = n === 'climb' ? sm((t - 13.6) / 0.6) : n === 'hum' || n === 'hands' ? 1 : 0;
  const wind = n === 'climb' || n === 'hum' || n === 'hands' ? 0.8 : 0.08;
  const leoBed = n === 'leohear' || n === 'safe';
  return (<>
    <Bedroom r={{kind: 'kids', p: ROOM_P, time: '12:00', lamp: 0, open, wind, windT: t, night: !day, noBell: true, fillC: '#9aa3c0', fillI: 11, nightI: 3.2, coldK: 0.85}} />   {/* v3: calmer blue, warm nightlight pool, moon patch; no bell (not in this story) */}
    {n !== 'safe' && <FaceKey n={n} cam={cam} i={1.8} />}
    {leoBed && <Lying who="leo" feet={[rx + b.x0 + 1.32, b.top + 0.16, bz]} expr={n === 'safe' ? 'sleep' : t < 12.85 ? 'sleep' : 'trance'} />}   {/* v4: asleep, then the song gets him: spiral eyes on "heard it" */}
    {n === 'leohear' && <Notes p={[rx + b.x0 + 0.55, b.top + 0.75, bz + 0.25]} t={t} on={sm((t - 11.7) / 0.3)} />}
    {n === 'climb' && <Roblox c={{who: 'leo', p: [rx - 0.9, b.top, rz - 1.35 - 0.25 * sm((t - 13.6) / 1.4)], ry: Math.PI, walk: sm((t - 13.6) / 1.4) * 2, stepLen: 0.125, sleepwalk: 1, expr: 'trance', t}} />}
    {n === 'climb' && <Notes p={[rx - 0.9, b.top + 1.4, rz - 1.5]} t={t} on={1} />}
    <Blanket x0={rx + b.x0 + 0.62} x1={rx + b.x1 - 0.05} z={bz} w={b.z1 - b.z0 - 0.02} y={b.top + (leoBed ? 0.3 : 0.13)} a="#f4a6c0" b="#9fe0d0" />
    {n === 'hands' && <Roblox c={{who: 'kid', p: [rx + 0.2, 0, rz + 0.6], ry: 0.2, hands: LOOKHANDS, expr: t < 28.45 ? 'worried' : 'scared', nod: 0.18, t, blink: true}} />}
    {n === 'hum' && <Roblox c={{who: 'kid', p: [rx + 0.1, 0, rz - 1.4], ry: 0, expr: t < 31.15 ? 'smile' : 'trance', look: 0.05, t, blink: t < 31.15}}   /* v4 twist: the song got the narrator too */ />}
    {n === 'hum' && <Notes p={[rx + 0.1, 1.75, rz - 1.4]} t={t} on={sm((t - 29.8) / 0.4)} />}
  </>);
};
export const SetAfter: React.FC<P> = () => null;
