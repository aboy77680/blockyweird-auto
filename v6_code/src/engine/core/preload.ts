// 2026-11-30: assets that must be loaded before the first frame is drawn (kits push a promise at import; Video.tsx waits for all of them with the fonts).
export const PRELOADS: Promise<unknown>[] = [];
export const preloadImage = (src: string) => { const im = new Image(); PRELOADS.push(new Promise<void>((res) => { im.onload = im.onerror = () => res(); })); im.src = src; return im; };
