// v3.8 how a story vehicle moves, shared by the renderer (director.js) and the planner's timing checks (plan-scene.mjs)
// v3.8 vehicle speeds (studs a second; a stud is about 0.35 m): a van at a person's walk (4) read as parked, not driving away
export const DRIVE_SPD = { sneak: 5, walk: 8, hurry: 11, run: 14, drive: 20, fast: 30 }
export function driveDist(dv, tau, L) { const sp = DRIVE_SPD[dv.speed ?? 'drive'] ?? 20, A = dv.rolling ? 0 : Math.max(0.6, sp / 18)   /* pulls away at most 18 studs/s per second */
  const base = (t) => (t <= 0 ? (dv.rolling ? sp * t : 0) : A && t < A ? (sp * t * t) / (2 * A) : sp * (t - A / 2))   // pulls away, then at speed
  const d0 = base(tau); if (!dv.stops) return d0; if (dv.cont) return Math.min(L, d0); if (L <= 0) return 0
  // brakes evenly from the speed it has to a stop over its last stretch (4 studs, or half a short drive): the speed never jumps
  const D = Math.min(Math.max(4, (sp * sp) / 36), L / 2), Lb = L - D, accD = (sp * A) / 2, tb = A && Lb <= accD ? Math.sqrt((2 * A * Lb) / sp) : Lb / sp + A / 2, vb = A && tb < A ? (sp * tb) / A : sp
  if (tau <= tb) return Math.min(d0, L); const a = (vb * vb) / (2 * D), tp = Math.min(tau - tb, vb / a); return Lb + vb * tp - (a * tp * tp) / 2 }
/** seconds this drive needs to cover L studs and come to rest (stops) or reach its end (drives on) */
export function driveTime(dv, L) { let lo = 0, hi = 60; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (driveDist({ ...dv, stops: true, cont: false }, m, L) >= L - 0.02) hi = m; else lo = m } return hi }
