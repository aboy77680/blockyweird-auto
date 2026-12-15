// 09 MIDNIGHT ICE CREAM: one take per shot (hard cuts on phrases). Room centre (0,0,9); truck parked at TP (4,0,10.6), rear x 0.8, window x 3.0 z 9.4.
import {K, type Take, type Kick, type Whip, type Flash, type Props} from '../../engine/camera/takes_api';
import {SHOT_REAL as R} from './timeline';
export const PROPS: Props = {};
export const TAKES: Take[] = [
  {name: 'truckface', why: 'HOOK (judge v2): the truck face creeps at us, eyes on', keys: [K(R.truckface, ['pos:35.6,1.35,10.6,1.0'], 'CU', -90, 4, 40, {push: 1.06})]},
  {name: 'town', why: 'the truck creeps in at midnight, eyes on', keys: [K(R.town, ['pos:34,1.6,10.6,3.5'], 'WS', -95, 12, 40, {push: 1.08})]},
  {name: 'sleepwalk', why: 'a kid walks out to it, arms out, notes in his head', keys: [K(R.sleepwalk, ['pos:9.6,1.0,12.2,0.6'], 'MS', -60, 8, 40, {push: 1.05})]},
  {name: 'gone', why: 'the freezer doors shut: never comes back', keys: [K(R.gone, ['pos:1.0,1.8,10.6,1.3'], 'MS', -90, 6, 40, {push: 1.06})]},
  {name: 'mom', why: 'Mom: only one way to stop it (lower camera, judge v2)', keys: [K(R.mom, ['pos:1.0,1.08,7.64,0.6'], 'MS', 28, 7, 50, {push: 1.04})]},
  {name: 'momears', why: 'cover your ears: her hands on her ears', keys: [K(R.momears, ['pos:1.0,1.12,7.64,0.55'], 'MS', 18, 4, 50, {push: 1.05})]},
  {name: 'ears', why: 'if the song cannot get in', keys: [K(R.ears, ['pos:2.2,1.0,8.6,0.6'], 'MS', -90, 11, 50, {push: 1.04})]},
  {name: 'leohear', why: 'Leo hears it', keys: [K(R.leohear, ['pos:-5.35,0.8,5.55,0.5'], 'CU', 12, 55, 45, {push: 1.1})]},
  {name: 'climb', why: 'out of the window, half asleep', keys: [K(R.climb, ['pos:-4.75,1.35,5.8,1.0'], 'MS', 12, 10, 50, {push: 1.06})]},
  {name: 'run', why: 'I ran after him (camera keeps him in frame)', keys: [K(R.run, ['pos:-10.2,0.8,6.6,0.6'], 'MS', 62, 6, 42, {}), K(R.run + 0.05, ['pos:-4.6,0.8,6.6,0.6'], 'MS', 70, 6, 42, {move: 'dolly', lead: 0.0, dur: 1.1})]},
  {name: 'freezer', why: 'the freezer full of frozen kids', keys: [K(R.freezer, ['pos:2.2,1.75,10.6,1.15'], 'MS', -75, 4, 40, {push: 1.12})]},
  {name: 'frozen', why: 'full of frozen kids (closer)', keys: [K(R.frozen, ['pos:2.4,1.45,10.6,0.85'], 'MS', -86, 8, 40, {push: 1.05})]},
  {name: 'noface', why: 'the man with NO FACE, from Leo eye level', keys: [K(R.noface, ['pos:0,1.66,9.6,0.5'], 'CU', -62, -10, 45, {push: 1.08})]},
  {name: 'cone', why: 'the man with no face hands Leo a cone', keys: [K(R.cone, ['pos:-0.4,1.0,9.6,0.85'], 'MS', 200, 14, 42, {push: 1.06})]},
  {name: 'cover', why: 'I covered his ears (from the front, judge v2)', keys: [K(R.cover, ['pos:-0.85,0.95,9.6,0.5'], 'MS', 118, 6, 42, {push: 1.06})]},
  {name: 'blink', why: 'he blinked (close-up)', keys: [K(R.blink, ['pos:-0.72,0.98,9.6,0.26'], 'CU', 120, 4, 42, {push: 1.05})]},
  {name: 'drop', why: 'he dropped the cone (insert)', keys: [K(R.drop, ['pos:-0.62,0.22,9.8,0.42'], 'CU', 150, 22, 42, {push: 1.04})]},
  {name: 'flee', why: 'and we ran', keys: [K(R.flee, ['pos:-1.0,0.8,6.6,1.2'], 'FS', -80, 6, 42, {push: 1.04})]},
  {name: 'safe', why: 'Leo is safe now (morning)', keys: [K(R.safe, ['pos:-5.2,0.8,5.55,0.55'], 'MS', 20, 32, 45, {push: 1.06})]},
  {name: 'hands', why: 'I needed both hands', keys: [K(R.hands, ['pos:-4.4,1.05,9.6,0.6'], 'MS', 15, 10, 48, {push: 1.08})]},
  {name: 'hum', why: 'now I cannot stop humming', keys: [K(R.hum, ['pos:-4.3,1.5,8.0,0.32'], 'CU', 5, 4, 42, {push: 1.15})]},
];
export const KICKS: Kick[] = []; export const WHIPS: Whip[] = []; export const FLASHES: Flash[] = [];
