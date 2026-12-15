// 10 MIDNIGHT ICE CREAM — DAY version (2026-11-30): same story/voice/shots as 09 v4 (final), everything in daylight.
import type {Tod} from '../../engine/look/look';
export const TOD: [number, Tod][] = [[0, 'rbxday'], [6.15, 'rbxhouse'], [15.45, 'rbxday'], [26.55, 'rbxhouse']];   // street = rbxday (rbxsoft + fill), kitchen + kids room = rbxdayin (sun through the window)
export const INTERIOR = {shots: [] as string[], centre: [0, 0] as [number, number], pool: [0, 0, 0] as [number, number, number],
  lamp: [0, 2.3, 0] as [number, number, number], lampPt: [0, 2.25, 0] as [number, number, number], cool: [0, 2.2, 0] as [number, number, number], warm: [0, 2.7, 0] as [number, number, number]};
/** night mood 0..1 (0 = none) */
export const MOOD = (_f: number) => 0;
