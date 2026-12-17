import {K, type Take, type Kick, type Whip, type Flash, type Props} from '../../engine/camera/takes_api';
import data from './story_data.json';

export const PROPS: Props = {};

type ShotSpec = {
  name: string;
  why: string;
  t0: number;
  t1: number;
  sub: [number, number, number, number];
  trackTo?: [number, number, number, number];
  size: 'ECU' | 'CU' | 'MS' | 'FS' | 'WS';
  az: number;
  el: number;
  fov: number;
  push?: number;
  arc?: number;
  kick?: boolean;
  flash?: boolean;
};

export const TAKES: Take[] = (data.shots as ShotSpec[]).map((sh) => {
  const k0 = K(
    sh.t0,
    [`pos:${sh.sub[0]},${sh.sub[1]},${sh.sub[2]},${sh.sub[3]}`],
    sh.size,
    sh.az,
    sh.el,
    sh.fov,
    sh.trackTo || sh.arc ? {} : {push: sh.push ?? 1.06},
  );
  if (sh.trackTo) {
    const dur = Math.max(0.4, (sh.t1 - sh.t0) * 0.85);
    const k1 = K(
      sh.t0 + 0.05,
      [`pos:${sh.trackTo[0]},${sh.trackTo[1]},${sh.trackTo[2]},${sh.trackTo[3]}`],
      sh.size,
      sh.az,
      sh.el,
      sh.fov,
      {move: 'dolly', lead: 0.0, dur},
    );
    return {name: sh.name, why: sh.why, keys: [k0, k1]};
  }
  if (sh.arc) {
    const dur = Math.max(0.5, (sh.t1 - sh.t0) * 0.85);
    const k1 = K(
      sh.t0 + 0.05,
      [`pos:${sh.sub[0]},${sh.sub[1]},${sh.sub[2]},${sh.sub[3]}`],
      sh.size,
      sh.az + sh.arc,
      sh.el,
      sh.fov,
      {move: 'arc', lead: 0.0, dur, push: 1.05},
    );
    return {name: sh.name, why: sh.why, keys: [k0, k1]};
  }
  return {name: sh.name, why: sh.why, keys: [k0]};
});

export const KICKS: Kick[] = (data.shots as ShotSpec[])
  .filter((sh) => sh.kick)
  .map((sh) => ({at: sh.t0 + 0.08, amp: 0.14, dur: 0.25}));
export const WHIPS: Whip[] = [];
export const FLASHES: Flash[] = [];
