import React from 'react';
import * as THREE from 'three';
import type {Tod} from '../../engine/look/look';
import {useMats, Set as GrocerySet, Cart, type Mats} from '../../engine/kits/grocery/store';
import {Suburb, RCar} from '../../engine/kits/suburb/suburb';
import {Town, StreetClock} from '../../engine/kits/downtown/town';
import {IceCreamTruck} from '../../engine/kits/suburb/icecream';
import {House, HOUSE} from '../../engine/kits/suburb/house';
import {Lying, Duvet, Notes} from '../../engine/kits/suburb/bedroom';
import {Roblox, robloxPoint, type RWho, type RExpr, type RobloxP} from '../../engine/chars/roblox';
import {shotAt} from '../../engine/core/clock';
import type {Stage} from './stage';
import {ROOM_P, TP} from './solids';
import {TAKES} from './takes';
import {MOUTH} from './mouth';
import data from './story_data.json';

type PropKind = 'cone' | 'notes' | 'umbrella' | 'paper' | 'book' | 'phone' | 'pizza' | 'box' | 'ball' | 'trophy' | 'alarm';
type FxKind = 'none' | 'float' | 'giant' | 'shrink' | 'spin' | 'jump';

type ActorSpec = {
  who: RWho;
  p: [number, number, number];
  to?: [number, number, number];
  ry: number;
  expr: RExpr;
  expr2?: RExpr;
  motion?: 'idle' | 'walk' | 'run' | 'sleepwalk' | 'wave' | 'sit' | 'cover_ears' | 'look_hands' | 'sleep_bed';
  talk?: boolean;
  look?: number;
  lean?: number;
  prop?: PropKind;
  fx?: FxKind;
};

type CustomMeshSpec = {
  shape: 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus';
  p: [number, number, number];
  s: [number, number, number];
  r?: [number, number, number];
  col: string;
  emissive?: string;
  anim?: 'none' | 'float' | 'spin' | 'pulse' | 'rise';
};

type ShotSpec = {
  name: string;
  t0: number;
  t1: number;
  scene: 'street' | 'downtown' | 'grocery' | 'shops' | 'truck' | 'kitchen' | 'living' | 'bedroom';
  night?: boolean;
  actors: ActorSpec[];
  customMeshes?: CustomMeshSpec[];
};

const SHOTS = data.shots as ShotSpec[];
const talkAt = (t: number, active: boolean) => {
  if (!active) return 0;
  const v = MOUTH[Math.round(t * 30)] ?? 0;
  return v * (0.75 + 0.25 * Math.sin(t * 31));
};

const OWN_EARS = {l: 'ear' as const, r: 'ear' as const};
const LOOKHANDS = {
  l: {at: [0.21, 1.02, 0.22] as [number, number, number], palm: [-0.25, -0.2, -1] as [number, number, number], fingers: [-0.1, 1, 0.25] as [number, number, number], elbow: [0.4, -1, -0.1] as [number, number, number]},
  r: {at: [-0.21, 1.02, 0.22] as [number, number, number], palm: [0.25, -0.2, -1] as [number, number, number], fingers: [0.1, 1, 0.25] as [number, number, number], elbow: [-0.4, -1, -0.1] as [number, number, number]},
};

const StoryProp: React.FC<{kind: PropKind; p: [number, number, number]; t: number}> = ({kind, p, t}) => {
  if (kind === 'cone') {
    return (
      <group position={p}>
        <mesh position={[0, -0.07, 0]} rotation={[Math.PI, 0, 0]} castShadow>
          <coneGeometry args={[0.05, 0.16, 14]} />
          <meshStandardMaterial color="#d9a45b" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.03, 0]} castShadow>
          <sphereGeometry args={[0.06, 16, 12]} />
          <meshStandardMaterial color="#f4a6c0" roughness={0.5} />
        </mesh>
      </group>
    );
  }
  if (kind === 'umbrella') {
    return (
      <group position={[p[0], p[1] + 0.45, p[2]]}>
        <mesh position={[0, -0.25, 0]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.65, 8]} />
          <meshStandardMaterial color="#3b2f2f" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.12, 0]} castShadow>
          <coneGeometry args={[0.52, 0.24, 12]} />
          <meshStandardMaterial color="#e63946" roughness={0.4} />
        </mesh>
      </group>
    );
  }
  if (kind === 'paper') {
    return (
      <group position={p} rotation={[-0.3, 0.2, Math.sin(t * 4) * 0.08]}>
        <mesh castShadow>
          <boxGeometry args={[0.24, 0.3, 0.012]} />
          <meshStandardMaterial color="#f8f9fa" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.04, 0.008]}>
          <boxGeometry args={[0.16, 0.02, 0.005]} />
          <meshStandardMaterial color="#2b2d42" />
        </mesh>
        <mesh position={[0, -0.02, 0.008]}>
          <boxGeometry args={[0.14, 0.02, 0.005]} />
          <meshStandardMaterial color="#2b2d42" />
        </mesh>
      </group>
    );
  }
  if (kind === 'book') {
    return (
      <group position={p} rotation={[0.2, 0.3, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.24, 0.3, 0.05]} />
          <meshStandardMaterial color="#2b59c3" roughness={0.6} />
        </mesh>
      </group>
    );
  }
  if (kind === 'phone') {
    return (
      <group position={p} rotation={[-0.2, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.1, 0.19, 0.016]} />
          <meshStandardMaterial color="#1d1e24" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <boxGeometry args={[0.085, 0.16, 0.004]} />
          <meshStandardMaterial color="#5ec8ff" emissive="#2a8fd6" emissiveIntensity={0.7} />
        </mesh>
      </group>
    );
  }
  if (kind === 'pizza') {
    return (
      <group position={p} rotation={[0.1, 0.2, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.22, 0.03, 16]} />
          <meshStandardMaterial color="#f4a261" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.19, 0.19, 0.015, 16]} />
          <meshStandardMaterial color="#ffd166" roughness={0.5} />
        </mesh>
      </group>
    );
  }
  if (kind === 'box') {
    return (
      <mesh position={p} castShadow>
        <boxGeometry args={[0.32, 0.28, 0.32]} />
        <meshStandardMaterial color="#c68b59" roughness={0.75} />
      </mesh>
    );
  }
  if (kind === 'ball') {
    return (
      <mesh position={p} castShadow>
        <sphereGeometry args={[0.16, 16, 12]} />
        <meshStandardMaterial color="#ff595e" roughness={0.4} />
      </mesh>
    );
  }
  if (kind === 'trophy') {
    return (
      <group position={p}>
        <mesh position={[0, -0.08, 0]} castShadow>
          <boxGeometry args={[0.14, 0.06, 0.14]} />
          <meshStandardMaterial color="#3b2f2f" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.06, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.05, 0.18, 12]} />
          <meshStandardMaterial color="#ffd700" metalness={0.6} roughness={0.25} />
        </mesh>
      </group>
    );
  }
  if (kind === 'alarm') {
    const shake = Math.sin(t * 28) * 0.12;
    return (
      <group position={p} rotation={[0, 0, shake]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.07, 16]} />
          <meshStandardMaterial color="#e63946" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.038]}>
          <circleGeometry args={[0.085, 16]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
    );
  }
  return null;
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
  i = 1.4,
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

const CustomMesh: React.FC<{m: CustomMeshSpec; t: number; u: number}> = ({m, t, u}) => {
  let py = m.p[1];
  let ry = m.r?.[1] ?? 0;
  let sc = 1;
  if (m.anim === 'float') py += Math.sin(t * 3.5) * 0.18;
  else if (m.anim === 'rise') py += u * 1.4;
  else if (m.anim === 'spin') ry += t * 3.2;
  else if (m.anim === 'pulse') sc = 1 + Math.sin(t * 6) * 0.15;

  const mat = (
    <meshStandardMaterial
      color={m.col}
      roughness={0.45}
      emissive={m.emissive || '#000000'}
      emissiveIntensity={m.emissive ? 0.8 : 0}
    />
  );
  return (
    <group position={[m.p[0], py, m.p[2]]} rotation={[m.r?.[0] ?? 0, ry, m.r?.[2] ?? 0]} scale={[m.s[0] * sc, m.s[1] * sc, m.s[2] * sc]}>
      <mesh castShadow receiveShadow>
        {m.shape === 'sphere' && <sphereGeometry args={[0.5, 16, 12]} />}
        {m.shape === 'cylinder' && <cylinderGeometry args={[0.5, 0.5, 1, 14]} />}
        {m.shape === 'cone' && <coneGeometry args={[0.5, 1, 14]} />}
        {m.shape === 'torus' && <torusGeometry args={[0.5, 0.18, 10, 20]} />}
        {m.shape === 'box' && <boxGeometry args={[1, 1, 1]} />}
        {mat}
      </mesh>
    </group>
  );
};

export const SetBefore: React.FC<P> = ({d, f, cam}) => {
  const shInfo = shotAt(f);
  const t = f / 30;
  const sh = SHOTS.find((s) => s.name === shInfo.name) || SHOTS[0];
  const night = !!sh.night;
  const isHouse = sh.scene === 'kitchen' || sh.scene === 'living' || sh.scene === 'bedroom';
  const isDowntown = sh.scene === 'downtown';
  const isGrocery = sh.scene === 'grocery';
  const carCols: string[] = (data as any).carColors || ['#d23b32', '#2f6fc0', '#f1f1ee'];
  const [rx, , rz] = ROOM_P;
  const b = HOUSE.leoBed;
  const bz = rz + (b.z0 + b.z1) / 2;

  const people: {c: RobloxP; scale: number}[] = [];
  const bedSleepers: {who: RWho; expr: RExpr}[] = [];
  const notesAt: [number, number, number][] = [];
  const propsAt: {kind: PropKind; p: [number, number, number]}[] = [];

  for (const a of sh.actors) {
    const rawU = (t - sh.t0) / Math.max(0.25, sh.t1 - sh.t0);
    const u = sm(rawU);
    const activeExpr = a.expr2 && rawU > 0.52 ? a.expr2 : a.expr;

    if (a.motion === 'sleep_bed' && sh.scene === 'bedroom') {
      bedSleepers.push({who: a.who, expr: activeExpr});
      if (a.prop === 'notes') notesAt.push([rx + b.x0 + 0.55, b.top + 0.75, bz + 0.25]);
      continue;
    }

    const hasMove = Array.isArray(a.to) && (a.to[0] !== a.p[0] || a.to[2] !== a.p[2]);
    const px = hasMove ? a.p[0] + (a.to![0] - a.p[0]) * u : a.p[0];
    let py = hasMove ? a.p[1] + (a.to![1] - a.p[1]) * u : a.p[1];
    const pz = hasMove ? a.p[2] + (a.to![2] - a.p[2]) * u : a.p[2];
    const dist = hasMove ? Math.hypot(px - a.p[0], pz - a.p[2]) : 0;

    // Keep characters facing camera unless running sideways across street
    let ry = a.ry;
    if (hasMove) {
      const moveRy = Math.atan2(a.to![0] - a.p[0], a.to![2] - a.p[2]);
      ry = Math.cos(moveRy) < -0.25 ? a.ry : moveRy;
    }

    let actorScale = 1.0;
    if (a.fx === 'float') py += u * 1.65;
    else if (a.fx === 'jump') py += Math.abs(Math.sin(t * 7)) * 0.55;
    else if (a.fx === 'giant') actorScale = 1.0 + u * 0.65;
    else if (a.fx === 'shrink') actorScale = 1.0 - u * 0.5;
    else if (a.fx === 'spin') ry += rawU * Math.PI * 4;

    const stepLen = a.motion === 'run' ? 1.0 : a.motion === 'sleepwalk' ? 0.3 : 0.52;
    const talkVal = talkAt(t, !!a.talk);

    const props: RobloxP = {
      who: a.who,
      p: [px, py, pz],
      ry,
      expr: activeExpr,
      t,
      blink: true,
      talk: talkVal,
      nod: talkVal > 0.05 ? 0.05 * talkVal : 0,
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
    if (a.motion === 'wave' || a.fx === 'float') {
      props.wave = 0.85;
      props.waveT = t * (a.fx === 'float' ? 1.6 : 1.0);
    }
    if (a.motion === 'sit') {
      props.sit = 1;
      props.sitFix = true;
    }
    if (a.motion === 'cover_ears') {
      props.hands = OWN_EARS;
    } else if (a.motion === 'look_hands') {
      props.hands = LOOKHANDS;
    } else if (a.prop && a.prop !== 'notes') {
      props.hands = {r: {at: [-0.22, 0.95, 0.36], fingers: [0, 0.2, 1]}, k: 1};
      const hp = robloxPoint(props, 'handR');
      propsAt.push({kind: a.prop, p: [hp[0], hp[1] + 0.12, hp[2]]});
    }
    if (a.prop === 'notes') {
      notesAt.push([px, py + 1.65, pz]);
    }
    people.push({c: props, scale: actorScale});
  }

  const usedWho = new Set([...people.map((x) => x.c.who), ...bedSleepers.map((s) => s.who)]);
  const bgPeople: RobloxP[] = (isHouse || isGrocery)
    ? []
    : BG_WALKERS.filter((w) => !usedWho.has(w.who)).map((w, idx) => {
        const d = (t * w.spd + idx * 3.5) % 24;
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

  const hasBedSleeper = bedSleepers.length > 0;
  return (
    <>
      <group visible={isHouse}>
        <House h={{p: ROOM_P, night, noLeoQuilt: hasBedSleeper}} />
        {bedSleepers.map((s) => (
          <React.Fragment key={`bed_${s.who}`}>
            <Lying who={s.who} feet={[rx + b.x0 + 1.32, b.top + 0.16, bz]} expr={s.expr} />
            <Duvet x0={rx + b.x0} x1={rx + b.x1} xa={rx + b.x0 + 0.6} z={bz} w={b.z1 - b.z0} top={b.top} body={1} feetX={rx + b.x0 + 1.32} a="#f4a6c0" b="#9fe0d0" />
          </React.Fragment>
        ))}
      </group>
      <group visible={!isHouse && !isDowntown && !isGrocery}>
        <Suburb lampsOff={!night} shops />
        <RCar p={[13.5, 0, 9.45]} ry={Math.PI} col={carCols[0]} />
        <RCar p={[-14.5, 0, 9.45]} ry={Math.PI} col={carCols[1]} />
        <RCar p={[-2, 0, 15.55]} ry={0} col={carCols[2]} />
        {sh.scene === 'truck' && <IceCreamTruck t={{p: TP, ry: 0, doors: 1, lights: night ? 1 : 0}} />}
      </group>
      <group visible={isDowntown}>
        <Town tod={night ? 'rbxnight' : 'rbxsoft'} />
        <StreetClock hours={night ? 12 : 9} />
        <RCar p={[8.5, 0, 9.45]} ry={Math.PI} col={carCols[1]} />
        <RCar p={[-9.5, 0, 15.55]} ry={0} col={carCols[0]} />
      </group>
      <group visible={isGrocery}>
        <GrocerySet m={d} f={f} />
        <Cart m={d} c={{p: [-1.1, 0, -1.6], ry: 0.35, fill: 1}} f={f} />
      </group>
      <FaceKey n={sh.name} cam={cam} i={isHouse ? (night ? 1.5 : 0.9) : (night ? 1.8 : 1.0)} />
      {people.map((x) => (
        <group key={x.c.who} position={x.c.p} scale={[x.scale, x.scale, x.scale]}>
          <Roblox c={{...x.c, p: [0, 0, 0]}} />
        </group>
      ))}
      {bgPeople.map((c) => (
        <Roblox key={`bg_${c.who}`} c={c} />
      ))}
      {propsAt.map((pr, i) => (
        <StoryProp key={`prop_${i}`} kind={pr.kind} p={pr.p} t={t} />
      ))}
      {notesAt.map((p, i) => (
        <Notes key={`notes_${i}`} p={p} t={t} on={1} />
      ))}
      {(sh.customMeshes || []).map((m, i) => (
        <CustomMesh key={`cm_${i}`} m={m} t={t} u={sm((t - sh.t0) / Math.max(0.25, sh.t1 - sh.t0))} />
      ))}
    </>
  );
};

export const SetAfter: React.FC<P> = () => null;
