import React from 'react';
import * as THREE from 'three';
import type {Tod} from '../../engine/look/look';
import {useMats, type Mats} from '../../engine/kits/grocery/store';
import {Suburb, RCar} from '../../engine/kits/suburb/suburb';
import {IceCreamTruck} from '../../engine/kits/suburb/icecream';
import {House} from '../../engine/kits/suburb/house';
import {Roblox, type RWho, type RExpr, type RobloxP} from '../../engine/chars/roblox';
import {shotAt} from '../../engine/core/clock';
import type {Stage} from './stage';
import {ROOM_P, TP} from './solids';
import {TAKES} from './takes';
import {MOUTH} from './mouth';
import data from './story_data.json';

type ActorSpec = {
  who: RWho;
  p: [number, number, number];
  to?: [number, number, number];
  ry: number;
  expr: RExpr;
  motion?: 'idle' | 'walk' | 'run' | 'sleepwalk' | 'wave' | 'sit';
  talk?: boolean;
  look?: number;
  lean?: number;
};

type ShotSpec = {
  name: string;
  t0: number;
  t1: number;
  scene: 'street' | 'shops' | 'truck' | 'kitchen' | 'living' | 'bedroom';
  night?: boolean;
  actors: ActorSpec[];
};

const SHOTS = data.shots as ShotSpec[];
const talkAt = (t: number, active: boolean) => {
  if (!active) return 0;
  const v = MOUTH[Math.round(t * 30)] ?? 0;
  return v * (0.75 + 0.25 * Math.sin(t * 31));
};

export const AUDIO: {voice: string | null; bed: string | null} = {
  voice: data.audio?.voice ?? null,
  bed: data.audio?.bed ?? null,
};
export const useSetData = () => useMats();
type P = {d: Mats; f: number; st: Stage; cam: THREE.Vector3; vel: (THREE.Vector3 | null)[]; tod: Tod};

const SUBJ: Record<string, THREE.Vector3> = Object.fromEntries(
  TAKES.map((tk) => {
    const m = /pos:([-\d.]+),([-\d.]+),([-\d.]+)/.exec(tk.keys[0].sub[0]);
    return [tk.name, m ? new THREE.Vector3(+m[1], +m[2], +m[3]) : new THREE.Vector3()];
  }),
);

const FaceKey: React.FC<{n: string; cam: THREE.Vector3; i?: number; side?: number; c?: string}> = ({
  n,
  cam,
  i = 2.6,
  side = 1,
  c = '#ffe2c4',
}) => {
  const s = SUBJ[n];
  if (!s) return null;
  const d = new THREE.Vector3(cam.x - s.x, 0, cam.z - s.z);
  if (d.lengthSq() < 1e-6) d.set(0, 0, 1);
  d.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), side * 0.8);
  return <pointLight position={[s.x + d.x * 1.1, s.y + 0.55, s.z + d.z * 1.1]} intensity={i} distance={3.4} decay={1.8} color={c} />;
};

const BG_WALKERS: {who: RWho; x0: number; z: number; dir: 1 | -1; spd: number; expr: RExpr}[] = [
  {who: 'maya', x0: -10, z: 5.5, dir: 1, spd: 0.9, expr: 'smile'},
  {who: 'ollie', x0: 11, z: 18.0, dir: -1, spd: 1.0, expr: 'neutral'},
  {who: 'nina', x0: -6, z: 18.6, dir: 1, spd: 0.85, expr: 'smile'},
  {who: 'dad', x0: 9, z: 5.4, dir: -1, spd: 0.95, expr: 'neutral'},
  {who: 'mrsgreen', x0: -14, z: 17.6, dir: 1, spd: 0.75, expr: 'grin'},
];

const sm = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

export const SetBefore: React.FC<P> = ({f, cam}) => {
  const shInfo = shotAt(f);
  const t = f / 30;
  const sh = SHOTS.find((s) => s.name === shInfo.name) || SHOTS[0];
  const night = !!sh.night;
  const isHouse = sh.scene === 'kitchen' || sh.scene === 'living' || sh.scene === 'bedroom';

  const people: RobloxP[] = sh.actors.map((a) => {
    const u = sm((t - sh.t0) / Math.max(0.25, sh.t1 - sh.t0));
    const hasMove = Array.isArray(a.to) && (a.to[0] !== a.p[0] || a.to[2] !== a.p[2]);
    const px = hasMove ? a.p[0] + (a.to![0] - a.p[0]) * u : a.p[0];
    const py = hasMove ? a.p[1] + (a.to![1] - a.p[1]) * u : a.p[1];
    const pz = hasMove ? a.p[2] + (a.to![2] - a.p[2]) * u : a.p[2];
    const dist = hasMove ? Math.hypot(px - a.p[0], pz - a.p[2]) : 0;
    const ry = hasMove ? Math.atan2(a.to![0] - a.p[0], a.to![2] - a.p[2]) : a.ry;
    const stepLen = a.motion === 'run' ? 1.0 : a.motion === 'sleepwalk' ? 0.3 : 0.52;

    const props: RobloxP = {
      who: a.who,
      p: [px, py, pz],
      ry,
      expr: a.expr,
      t,
      blink: true,
      talk: talkAt(t, !!a.talk),
      look: a.look ?? 0,
      lean: a.lean ?? 0,
    };
    if (hasMove && (a.motion === 'walk' || a.motion === 'run' || a.motion === 'sleepwalk')) {
      props.walk = dist / stepLen;
      props.stepLen = stepLen;
      if (a.motion === 'run') {
        props.run = 1;
        props.sway = 1.2;
      } else if (a.motion === 'sleepwalk') {
        props.sleepwalk = 1;
      }
    }
    if (a.motion === 'wave') {
      props.wave = 0.85;
      props.waveT = t;
    }
    if (a.motion === 'sit') {
      props.sit = 1;
      props.sitFix = true;
    }
    return props;
  });

  const usedWho = new Set(people.map((c) => c.who));
  const bgPeople: RobloxP[] = isHouse
    ? []
    : BG_WALKERS.filter((w) => !usedWho.has(w.who)).map((w, idx) => {
        const d = ((t * w.spd + idx * 3.5) % 24);
        const px = w.dir > 0 ? w.x0 + d : w.x0 - d;
        return {
          who: w.who,
          p: [px, 0, w.z],
          ry: w.dir > 0 ? Math.PI / 2 : -Math.PI / 2,
          walk: d / 0.55,
          stepLen: 0.55,
          expr: w.expr,
          t,
          blink: true,
        };
      });

  return (
    <>
      <group visible={isHouse}>
        <House h={{p: ROOM_P, night}} />
      </group>
      <group visible={!isHouse}>
        <Suburb lampsOff={!night} shops />
        <RCar p={[13.5, 0, 9.45]} ry={Math.PI} col="#d23b32" />
        <RCar p={[-14.5, 0, 9.45]} ry={Math.PI} col="#2f6fc0" />
        <RCar p={[-2, 0, 15.55]} ry={0} col="#f1f1ee" />
        {sh.scene === 'truck' && <IceCreamTruck t={{p: TP, ry: 0, doors: 1, lights: night ? 1 : 0}} />}
      </group>
      <FaceKey n={sh.name} cam={cam} i={isHouse ? (night ? 1.5 : 0.9) : (night ? 1.8 : 1.0)} />
      {people.map((c) => (
        <Roblox key={c.who} c={c} />
      ))}
      {bgPeople.map((c) => (
        <Roblox key={`bg_${c.who}`} c={c} />
      ))}
    </>
  );
};

export const SetAfter: React.FC<P> = () => null;
