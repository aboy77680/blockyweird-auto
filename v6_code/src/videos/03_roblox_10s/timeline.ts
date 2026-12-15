// 05 roblox test: 10 s silent street scene (no voice yet). One shot.
export const FPS = 30;
export const OLD_TOTAL = 300;
export const WORDS: [string, number, number][] = [['_', 0, 0.1]];
export const CAPS: [number, number][] = [];
export const SHOT_START: Record<string, number> = {street: 0};
export const SHOT_REAL: Record<string, number> = {street: 0};
export const WORDS_REAL = WORDS;
export const END_REAL = 10.0;
export const VOICE_END = 10.0;
export const WARP: [number, number][] = [[0, 0], [10, 10]];
export const warp = (t: number) => t;
