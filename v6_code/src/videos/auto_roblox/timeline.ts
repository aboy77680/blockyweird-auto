import data from './story_data.json';

export const FPS = 30;
export const OLD_TOTAL: number = data.oldTotal;
export const WORDS: [string, number, number][] = data.words as [string, number, number][];
export const CAPS: [number, number][] = data.caps as [number, number][];
export const SHOT_START: Record<string, number> = data.shotStart as Record<string, number>;
export const SHOT_REAL: Record<string, number> = data.shotReal as Record<string, number>;
export const WORDS_REAL = WORDS;
export const END_REAL: number = data.endReal;
export const VOICE_END: number = data.voiceEnd;
export const WARP: [number, number][] = [[0, 0], [VOICE_END, VOICE_END]];
export const warp = (t: number) => t;
