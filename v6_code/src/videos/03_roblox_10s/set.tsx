// 06 roblox suburb: same scene as 05 (mom + kid meet dad) in the new Roblox-style neighbourhood kit (engine/kits/suburb).
import React from 'react';
import * as THREE from 'three';
import type {Tod} from '../../engine/look/look';
import {useMats, type Mats} from '../../engine/kits/grocery/store';
import {Suburb, RCar} from '../../engine/kits/suburb/suburb';
import {Roblox} from '../../engine/chars/roblox';
import {ROBLOX, type Stage} from './stage';
export const AUDIO: {voice: string | null; bed: string | null} = {voice: null, bed: null};
export const useSetData = () => useMats();
type P = {d: Mats; f: number; st: Stage; cam: THREE.Vector3; vel: (THREE.Vector3 | null)[]; tod: Tod};
export const SetBefore: React.FC<P> = () => (<>
  <Suburb />
  <RCar p={[13.5, 0, 9.45]} ry={Math.PI} col="#d23b32" /><RCar p={[-14.5, 0, 9.45]} ry={Math.PI} col="#2f6fc0" /><RCar p={[-2, 0, 15.55]} ry={0} col="#f1f1ee" />
</>);
export const SetAfter: React.FC<P> = ({f}) => (<>{ROBLOX(f).map((c) => <Roblox key={c.who} c={c} />)}</>);
