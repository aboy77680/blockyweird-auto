import {K, type Take, type Kick, type Whip, type Flash, type Props} from '../../engine/camera/takes_api';
import data from './story_data.json';

export const PROPS: Props = {};

type ShotSpec = {
  name: string;
  why: string;
  t0: number;
  sub: [number, number, number, number];
  size: 'ECU' | 'CU' | 'MS' | 'FS' | 'WS';
  az: number;
  el: number;
  fov: number;
  push?: number;
  flash?: boolean;
};

export const TAKES: Take[] = (data.shots as ShotSpec[]).map((sh) => ({
  name: sh.name,
  why: sh.why,
  keys: [
    K(
      sh.t0,
      [`pos:${sh.sub[0]},${sh.sub[1]},${sh.sub[2]},${sh.sub[3]}`],
      sh.size,
      sh.az,
      sh.el,
      sh.fov,
      {push: sh.push ?? 1.06},
    ),
  ],
}));

export const KICKS: Kick[] = [];
export const WHIPS: Whip[] = [];
export const FLASHES: Flash[] = (data.shots as ShotSpec[])
  .filter((sh) => sh.flash)
  .map((sh) => ({at: sh.t0, dur: 0.25}));
