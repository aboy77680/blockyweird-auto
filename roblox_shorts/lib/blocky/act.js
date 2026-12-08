// Acting: what makes the people move like game characters instead of statues. Pure functions of time.
//   EMOTES       wave, point, cheer, laugh, dance, dance2, shrug, facepalm, clap, nod, no, think, cry, stomp, flex, bow,
//                scratch, salute, jacks, look: each a function of seconds since it started (wind-up, action, settle)
//   emotePose    one emote's pose at a moment
//   act          (engine, end of every frame) everyone on screen keeps moving: the speaker gestures on the words,
//                listeners turn to the speaker and nod, the others breathe, shift and look around; words like "hi",
//                "no", "haha", "?" start an emote by themselves; held poses keep breathing
//   smooth       (engine) a pose that jumps inside a shot eases over ~0.15 s instead of snapping (cuts still snap)
// Techniques from studying Roblox's animation player (keyframes + easing, 0.2 s cross-fades, idle variants) and the
// Roblox clones' emotes; numbers are ours.

import { collisions } from './check.js'
const D = (d) => (d * Math.PI) / 180
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const sm = (x) => { x = cl(x); return x * x * (3 - 2 * x) }
const back = (x) => { x = cl(x); const k = 1.7; return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2 }   // overshoot a little, then settle
/** 0 → 1 over `a` s (with a small overshoot), held, back to 0 over the last `r` s of `dur`. */
const env = (te, dur, a = 0.25, r = 0.3) => (te < 0 || te > dur ? 0 : Math.min(back(te / a), sm((dur - te) / r)))
const hash = (...n) => { let h = 2166136261; for (const v of n) { h ^= Math.floor(v * 1000) | 0; h = Math.imul(h, 16777619) } return ((h >>> 0) % 10000) / 10000 }

/** Each emote: (te, k) → pose. te = seconds since it began, k = the 0..1 envelope. dur = default length; loop = keeps going. */
export const EMOTES = {
  wave: { dur: 2.1, f: (te, k) => ({ armR: [150 * k, 14 + 32 * k * (0.5 + 0.5 * Math.sin(te * 12.5))], head: [0, 0, -6 * k], torso: [0, -8 * k, 0] }) },
  point: { dur: 1.6, f: (te, k) => ({ armR: [92 * k, 2], head: [-3 * k, -6 * k, 0], torso: [4 * k, -10 * k, 0] }) },
  cheer: { dur: 2, lift: (te) => (te > 0.2 && te < 1.7 ? 0.38 * Math.abs(Math.sin((te - 0.2) * 6.5)) : 0), f: (te, k) => { const p = Math.abs(Math.sin(te * 6.5)); return { armL: [168 * k, 18 + 12 * p], armR: [168 * k, 18 + 12 * p], head: [-12 * k, 0, 0], torso: [-5 * k, 0, 0] } } },
  laugh: { dur: 1.9, f: (te, k) => { const s = Math.sin(te * 17); return { armL: [22 * k, 16 * k], armR: [22 * k, 16 * k], head: [(-14 + 4 * s) * k, 0, 3 * s * k], torso: [(-8 + 3 * s) * k, 0, 0] } } },
  dance: { dur: 3.2, loop: true, lift: (te) => 0.3 * Math.abs(Math.sin(te * 8)), f: (te, k) => { const s = Math.sin(te * 8); return { armL: [(90 + 60 * s) * k, 12], armR: [(90 - 60 * s) * k, 12], legL: [s > 0 ? 28 * s * k : 0, 4], legR: [s < 0 ? -28 * s * k : 0, 4], head: [0, 0, 8 * s * k], torso: [0, 10 * s * k, 0] } } },
  dance2: { dur: 3.2, loop: true, f: (te, k) => { const s = Math.sin(te * 5.5); return { armL: [12 * k, (95 + 25 * s) * k], armR: [12 * k, (95 - 25 * s) * k], legL: [0, 6 + 6 * Math.max(0, s)], legR: [0, 6 + 6 * Math.max(0, -s)], head: [0, 0, -10 * s * k], torso: [0, 18 * s * k, 4 * s * k] } } },
  shrug: { dur: 1.3, f: (te, k) => ({ armL: [28 * k, 34 * k], armR: [28 * k, 34 * k], head: [-4 * k, 0, 10 * k], torso: [0, 0, 0] }) },
  facepalm: { dur: 1.8, f: (te, k) => ({ armR: [148 * k, 6], head: [16 * k, -8 * k, 6 * k], torso: [8 * k, 0, 0] }) },
  clap: { dur: 1.8, f: (te, k) => { const b = -(22 + 12 * Math.abs(Math.sin(te * 11))) * k; return { armL: [64 * k, b], armR: [64 * k, b], head: [-4 * k, 0, 0] } } },   /* hands meet in front and beat */
  nod: { dur: 1.1, f: (te, k) => ({ head: [14 * k * Math.max(0, Math.sin(te * 11)), 0, 0] }) },
  no: { dur: 1.2, f: (te, k) => ({ head: [4 * k, 24 * k * Math.sin(te * 12), 0] }) },
  think: { dur: 2.2, f: (te, k) => ({ armR: [118 * k, 4], head: [-6 * k, 10 * k, 12 * k], torso: [0, -4 * k, 0] }) },
  cry: { dur: 2.2, f: (te, k) => { const s = Math.sin(te * 20); return { armL: [148 * k, 8], armR: [148 * k, 8], head: [(16 + 2 * s) * k, 0, 0], torso: [(8 + 2 * s) * k, 0, 0] } } },
  stomp: { dur: 1, f: (te, k) => { const up = te < 0.28 ? sm(te / 0.28) : te < 0.4 ? 1 - sm((te - 0.28) / 0.12) : 0; return { armL: [-8 * k, 10 * k], armR: [-8 * k, 10 * k], legR: [40 * up, 2], head: [12 * k, 0, 0], torso: [10 * k, 0, 0] } } },
  flex: { dur: 1.8, f: (te, k) => { const p = 6 * Math.sin(te * 9); return { armL: [(20 + p) * k, 82 * k], armR: [(20 + p) * k, 82 * k], head: [-6 * k, 0, 0], torso: [-4 * k, 0, 0] } } },
  bow: { dur: 1.6, f: (te, k) => ({ head: [12 * k, 0, 0], torso: [32 * k, 0, 0], armL: [6 * k, 2], armR: [6 * k, 2] }) },
  scratch: { dur: 1.8, f: (te, k) => ({ armR: [(160 + 6 * Math.sin(te * 16)) * k, 14 * k], head: [4 * k, 0, 14 * k] }) },
  salute: { dur: 1.6, f: (te, k) => ({ armR: [146 * k, 34 * k], head: [-4 * k, 0, 0] }) },
  jacks: { dur: 2.9, loop: true, lift: (te) => 0.32 * Math.abs(Math.sin(te * 4.4)), f: (te, k) => { const p = Math.abs(Math.sin(te * 4.4)); return { armL: [8, (12 + 150 * p) * k], armR: [8, (12 + 150 * p) * k], legL: [0, 4 + 16 * p * k], legR: [0, 4 + 16 * p * k] } } },
  look: { dur: 2.2, f: (te, k) => ({ head: [-2 * k, 38 * k * Math.sin(te * 2.9), 0], torso: [0, 8 * k * Math.sin(te * 2.9), 0] }) },
  // actions (studied from the family-comedy shorts: every shot is one visible verb from its line, never standing and talking)
  knock: { dur: 1.5, f: (te, k) => { const b = Math.max(0, Math.sin(te * 22)) * (te % 0.75 < 0.42 ? 1 : 0); return { armR: [(100 - 22 * b) * k, 4], torso: [7 * k, -6 * k, 0], head: [2 * k, 0, 0] } } },
  yell: { dur: 2.2, loop: true, lift: (te) => 0.12 * Math.abs(Math.sin(te * 9)), f: (te, k) => { const s = Math.sin(te * 19); return { armL: [(138 + 9 * s) * k, 34 * k], armR: [(138 - 9 * s) * k, 34 * k], head: [-12 * k, 9 * Math.sin(te * 8) * k, 0], torso: [-7 * k, 0, 0] } } },
  argue: { dur: 2.4, loop: true, f: (te, k) => { const s = Math.sin(te * 9), c = Math.sin(te * 9 + 2.1); return { armR: [(72 + 34 * s) * k, 10 * k], armL: [(48 + 28 * c) * k, 12 * k], head: [4 * k, 11 * Math.sin(te * 4.5) * k, 0], torso: [9 * k, 5 * Math.sin(te * 4.5) * k, 0] } } },
  carry: { dur: 2.4, loop: true, f: (te, k) => { const b = Math.sin(te * 7); return { armL: [(76 + 2 * b) * k, -7 * k], armR: [(76 - 2 * b) * k, -7 * k], torso: [-5 * k, 0, 0], head: [-3 * k, 0, 0] } } },
  holdup: { dur: 2.2, loop: true, f: (te, k) => ({ armR: [(166 + 3 * Math.sin(te * 6)) * k, 8 * k], head: [-7 * k, 0, 0], torso: [-3 * k, 0, 0] }) },
  lift: { dur: 2.4, loop: true, f: (te, k) => { const s = Math.sin(te * 26) * 1.5; return { armL: [(172 + s) * k, 14 * k], armR: [(172 - s) * k, 14 * k], legL: [0, 7 * k], legR: [0, 7 * k], head: [-10 * k, 0, 0], torso: [-5 * k, 0, 0] } } },
  recoil: { dur: 1.5, lift: (te) => (te < 0.28 ? 0.3 * Math.sin((te / 0.28) * Math.PI) : 0), f: (te, k) => ({ armL: [52 * k, 38 * k], armR: [52 * k, 38 * k], head: [-11 * k, 0, 0], torso: [-15 * k, 0, 0] }) },
  peek: { dur: 2.2, f: (te, k) => ({ armR: [148 * k, 30 * k], head: [2 * k, 26 * Math.sin(te * 2.6) * k, 0], torso: [11 * k, 9 * Math.sin(te * 2.6) * k, 0] }) },
  // interactions: what one person does to another (the other reacts by itself: recoils and slides back, takes, hugs back)
  push: { dur: 1.2, f: (te, k) => { const t = Math.min(1, te / 0.16), o = te < 0.16 ? t : Math.max(0.55, 1 - (te - 0.16) * 0.6); return { armL: [88 * o * k, -4], armR: [88 * o * k, -4], torso: [14 * o * k, 0, 0], head: [4 * k, 0, 0] } } },
  swing: { dur: 1.2, f: (te, k) => { const w = te < 0.22 ? te / 0.22 : 1, hit = te < 0.22 ? 0 : Math.min(1, (te - 0.22) / 0.1); return { armR: [(165 * w - 125 * hit) * k, 10], torso: [(-10 * w + 26 * hit) * k, (-18 * w + 30 * hit) * k, 0], head: [6 * hit * k, 0, 0] } } },
  give: { dur: 1.8, f: (te, k) => ({ armR: [82 * k, -6 * k], torso: [8 * k, 0, 0], head: [4 * k, 0, 0] }) },
  take: { dur: 1.8, f: (te, k) => ({ armL: [70 * k, -8 * k], armR: [70 * k, -8 * k], head: [6 * k, 0, 0] }) },
  hug: { dur: 2, f: (te, k) => ({ armL: [72 * k, -34 * k], armR: [72 * k, -34 * k], torso: [10 * k, 0, 0], head: [8 * k, 0, 10 * k] }) },
  highfive: { dur: 1.3, f: (te, k) => { const snap = te > 0.3 && te < 0.42 ? 12 : 0; return { armR: [(148 + snap) * k, 6], head: [-6 * k, 0, 0], torso: [-4 * k, -8 * k, 0] } } },
  jump: { dur: 1.3, lift: (te) => (te > 0.12 && te < 1.1 ? 0.95 * Math.abs(Math.sin((te - 0.12) * 6.4)) : 0), f: (te, k) => ({ armL: [150 * k, 22], armR: [150 * k, 22], legL: [18 * k, 4], legR: [18 * k, 4], head: [-8 * k, 0, 0] }) },
}
export const EMOTE_NAMES = Object.keys(EMOTES)

/** Moves a story brings itself (story.json "moves"): any gesture the engine doesn't have, as keyframes. Each key:
 * { t: seconds, armL|armR: [forward, out], legL|legR: [forward, out], head: [down, turn, tilt], torso: [lean, twist, tilt], lift: studs }
 * (degrees; missing channels stay at rest). Rest keys at 0 and at dur are added, and keys ease into each other.
 * repeat: n plays the middle keys n times (a tap, a knock, a bark). Registered once per video by the director. */
export const MOVE_CHANNELS = ['armL', 'armR', 'legL', 'legR', 'head', 'torso', 'lift']
export function addMoves(moves = {}) {
  for (const [name, m] of Object.entries(moves)) {
    let keys = [...(m.keys ?? [])].sort((a, b) => a.t - b.t); const reps = Math.max(1, Math.min(12, m.repeat ?? 1))
    if (reps > 1 && keys.length) { const span = keys[keys.length - 1].t - keys[0].t + (m.gap ?? 0.12), one = keys; keys = []; for (let r = 0; r < reps; r++) for (const k of one) keys.push({ ...k, t: k.t + r * span }) }
    const end = (keys.at(-1)?.t ?? 0) + (m.settle ?? 0.3), dur = m.dur ?? end
    if (!keys.length || keys[0].t > 0) keys.unshift({ t: 0 }); if (keys.at(-1).t < dur) keys.push({ t: dur })
    const val = (k, ch, i) => (ch === 'lift' ? k.lift ?? 0 : (k[ch] ?? [])[i] ?? 0), size = (ch) => (ch === 'lift' ? 1 : ch === 'head' || ch === 'torso' ? 3 : 2)
    const used = MOVE_CHANNELS.filter((ch) => keys.some((k) => k[ch] != null))
    const at = (te) => { let j = 0; while (j < keys.length - 2 && keys[j + 1].t < te) j++; const a = keys[j], b = keys[j + 1] ?? a, u = b.t > a.t ? sm((te - a.t) / (b.t - a.t)) : 1; return [a, b, u] }
    EMOTES[name] = { dur, loop: !!m.loop, custom: true,
      lift: used.includes('lift') ? (te) => { const [a, b, u] = at(m.loop ? te % dur : te); return val(a, 'lift') * (1 - u) + val(b, 'lift') * u } : undefined,
      f: (te) => { const [a, b, u] = at(m.loop ? te % dur : te), out = {}; for (const ch of used) if (ch !== 'lift') out[ch] = Array.from({ length: size(ch) }, (_, i) => val(a, ch, i) * (1 - u) + val(b, ch, i) * u); return out } }
  }
}

/** The pose of emote `name` te seconds after it began (null outside it), plus how far the body lifts. */
export function emotePose(name, te, dur) {
  const E = EMOTES[name]; if (!E) throw new Error(`emote: unknown "${name}". Use ${EMOTE_NAMES.join(', ')}.`)
  dur ??= E.dur; if (te < 0 || te > dur) return null
  if (E.custom) return { pose: E.f(te), lift: E.lift ? E.lift(te) : 0 }   // a story's own move: its keys already start and end at rest
  const k = env(te, dur, name === 'nod' || name === 'no' ? 0.12 : 0.25, 0.3)
  return { pose: E.f(te, k), lift: E.lift ? E.lift(te) * k : 0 }
}

// words that start an emote by themselves (the speaker's own words, or the narrator's for the person in the shot)
const SAY = [[/^(hi|hello|hey|bye|goodbye|welcome)$/, 'wave'], [/^(yes|yeah|yep|okay|ok|sure|right|exactly)$/, 'nod'], [/^(no|nope|never|nah)$/, 'no'],
  [/^(haha+|hahaha|lol|funny|hilarious)$/, 'laugh'], [/^(yay|woo+|wow|finally|won|win|yess+)$/, 'cheer'], [/^(look|there|that|this|you)$/, 'point'],
  [/^(hmm+|maybe|think|wonder|wait)$/, 'think'], [/^(ugh|seriously|really|why)$/, 'facepalm'], [/^(sorry|thanks|thank|please)$/, 'bow'], [/^(dance|party)$/, 'dance']]
const TELL = [[/^(wave[sd]?|waving)$/, 'wave'], [/^(point(s|ed|ing)?)$/, 'point'], [/^(cheer(s|ed|ing)?|celebrat\w*)$/, 'cheer'], [/^(laugh(s|ed|ing)?)$/, 'laugh'],
  [/^(danc\w*)$/, 'dance'], [/^(shrug\w*)$/, 'shrug'], [/^(nod\w*)$/, 'nod'], [/^(cr(y|ies|ied|ying)|sob\w*)$/, 'cry'], [/^(clap\w*)$/, 'clap'],
  [/^(bow(s|ed|ing)?)$/, 'bow'], [/^(stomp\w*|furious|angry|mad)$/, 'stomp'], [/^(think(s|ing)?|thought|wonder\w*)$/, 'think'], [/^(flex\w*|strong\w*)$/, 'flex'],
  [/^(salut\w*)$/, 'salute'], [/^(confus\w*|scratch\w*)$/, 'scratch'], [/^(look(s|ed|ing)?|search\w*)$/, 'look']]
const bare = (w) => String(w).toLowerCase().replace(/[^a-z]/g, '')

/** The emotes the words of a line start: [{ name, at }], at most one at a time. teller = narrated (only clear verbs). */
export function lineEmotes(words, teller) {
  const out = []; let free = 0
  for (const w of words) { const b = bare(w.word); if (w.start < free) continue
    const hit = (teller ? TELL : SAY).find(([re]) => re.test(b)); if (!hit) continue
    if (hit[1] === 'point' && !teller && out.length) continue   // "you/that" only points once
    out.push({ name: hit[1], at: Math.max(0, w.start - 0.15) }); free = w.start + EMOTES[hit[1]].dur }
  const last = words[words.length - 1]
  if (!teller && last && /\?\s*$/.test(String(last.word)) && last.start >= free) out.push({ name: 'shrug', at: Math.max(0, last.start - 0.2) })   // a question ends on a shrug
  return out
}

// set the parts of a pose the scene didn't set itself (the scene always wins)
function apply(c, pose, w = 1) {
  const P = c.posed ?? {}, J = c.joints, set = {}
  for (const k of Object.keys(pose)) if (!P[k]) set[k] = pose[k]
  for (const k of ['armL', 'armR']) if (set[k]) (c.autoArms ??= new Set()).add(k)
  if (set.torso) c.autoTorso = true
  if (w >= 1) { c.pose(set); return }
  const cur = { armL: J.sh.L, armR: J.sh.R, legL: J.hip.L, legR: J.hip.R }
  for (const [k, a] of Object.entries(set)) { const g = cur[k]; if (!g) continue; const mir = k === 'armR' || k === 'legR' ? -1 : 1
    g.rotation.x = g.rotation.x * (1 - w) + -D(a[0] ?? 0) * w; g.rotation.z = g.rotation.z * (1 - w) + mir * D(a[1] ?? 0) * w }
  if (set.head) { const n = J.neck.rotation; n.set(n.x * (1 - w) + D(set.head[0] ?? 0) * w, n.y * (1 - w) + D(set.head[1] ?? 0) * w, n.z * (1 - w) + D(set.head[2] ?? 0) * w) }
  if (set.torso) { const b = J.body.rotation; b.set(b.x * (1 - w) + D(set.torso[0] ?? 0) * w, b.y * (1 - w) + D(set.torso[1] ?? 0) * w, b.z * (1 - w) + D(set.torso[2] ?? 0) * w) }
  c.pose({})   // re-run the arm slide-out for the new arm angles
}
const lift = (c, y) => { if (y > 0.01) { c.root.position.y += y * c.root.scale.x; c.airborne = true } }

/** Play emote `name` on c, started `te` seconds ago (used by d.emote). Returns false outside it. */
export function playEmote(c, name, te, dur) {
  const e = emotePose(name, te, dur); if (!e) return false
  const en = c.acting?.energy; if (en && en !== 1) { for (const v of Object.values(e.pose)) if (Array.isArray(v)) for (let i = 0; i < v.length; i++) v[i] *= en; e.lift *= en }   // this character's own energy
  if (c.mirror) { const m = (v) => v && [v[0], -(v[1] ?? 0), -(v[2] ?? 0)], P = e.pose; e.pose = { ...P, armL: P.armR, armR: P.armL, legL: P.legR, legR: P.legL, head: m(P.head), torso: m(P.torso) } }   // filmed from their left: the act plays with the hand the lens can see
  c.pose(e.pose); lift(c, e.lift); c.emoting = name; return true
}

/** (engine) everyone on screen keeps acting. env = update()'s env; called by d.done() before the checks. */
export function act(env, cast, state, shotU = env.raw, shotN = 0) {
  const { globalT: t, raw, words = [], index = 0 } = env, camera = env.camera
  const vis = cast.filter((c) => c.root.visible && c.joints?.neck), speaker = vis.find((c) => c.talking)
  const busy = (c) => c.airborne || c.walking || c.touching || c.riding || c.sitting || c.emoting || c.still || c.authored
  // the beat of the voice: a pulse on every spoken word, bigger for longer words
  let beat = 0; for (const w of words) { const x = raw - w.start; if (x < 0 || x > 1.2) continue; const amp = cl(bare(w.word).length / 5, 0.35, 1); beat = Math.max(beat, amp * (x < 0.09 ? sm(x / 0.09) : Math.exp(-(x - 0.09) / 0.3))) }
  // word-started emotes: the speaker's own words, or (nobody speaking on screen) the narrator's verbs for the person in the middle of the shot
  const key = `${index}:${words.length}`, cache = (state.lineEmotes ??= {})
  // the lead: whoever speaks; in a narrated line, the person in the middle of the shot acts along with the narration
  let who = speaker, list
  if (speaker) list = cache['s' + key] ??= lineEmotes(words, false)
  else if (words.length && vis.length && camera) { list = cache['n' + key] ??= lineEmotes(words, true).concat(lineEmotes(words, false)).sort((a, b) => a.at - b.at).filter((e, i, a) => !i || e.at >= a[i - 1].at + EMOTES[a[i - 1].name].dur)
    let best = 1e9; for (const c of vis) { const q = c.parts.torso.getWorldPosition(c.root.position.clone()).project(camera); const sc = Math.abs(q.x) + Math.abs(q.y) * 0.5 + (q.z > 1 ? 9 : 0); if (sc < best && sc < 1.6) { best = sc; who = c } } }
  const lead = who
  if (who && list && !busy(who)) for (const e of list) { const te = raw - e.at; const p = emotePose(e.name, te); if (p) { apply(who, p.pose); if (!who.posed?.legL && !who.posed?.legR) lift(who, p.lift); who.emoting = e.name; break } }

  for (const c of vis) { c.autoArms = new Set(); c.autoTorso = false; c.added = [] }
  // faces stay alive: everyone blinks on their own rhythm, and a held expression drifts between close variants (never one frozen face)
  const DRIFT = { happy: ['grin', 'smile'], grin: ['happy', 'laugh'], smile: ['happy', 'grin'], mad: ['angry', 'teeth'], angry: ['mad', 'shout'], shock: ['scream', 'oh'], scream: ['shock', 'shout'], oh: ['shock', 'stare'], worried: ['sweat', 'scared'], sweat: ['worried', 'scared'], smirk: ['cool', 'wink'], sad: ['frown', 'cry'], frown: ['sad', 'mad'], determined: ['teeth', 'mad'], stare: ['oh', 'shock'], bored: ['neutral', 'squint'], neutral: ['smile', 'oh'], sleep: ['sleep'], cute: ['love', 'happy'], love: ['cute', 'happy'] }
  for (const c of vis) { const s0 = (c.seed ?? 1) * 1.37, per = 2.1 + ((c.seed ?? 1) % 7) * 0.12
    if (globalThis.FK_BLINK === true && !['sleep', 'cool', 'blank', 'xd'].includes(c.face))   /* v3.8: no timed blinking by default (the inspiration shorts never blink); FK_BLINK = true brings it back */ c.blink?.(((t + s0) % per) < 0.12); else c.blink?.(false)
    // a held face cycles base -> variant -> base -> other variant, a change about every 0.8-1.3 s on each character's own clock (OG faces never sit still)
    const alts = DRIFT[c.face]; if (alts && globalThis.FK_FACE_DRIFT === true && !c.talking)   /* v3.8: a face never drifts by itself: it changes only when the story says (a word, a shot), then holds */ { const step = Math.floor((t + s0 * 0.7) / (0.8 + ((c.seed ?? 1) % 5) * 0.12)) % 4; if (step === 1) c.setFace(alts[0]); else if (step === 3) c.setFace(alts[1] ?? alts[0]) } }
  for (const w of [who]) if (w && w.emoting) w.autoArms = new Set(['armL', 'armR'].filter((k) => !w.posed?.[k]))
  for (const c of vis) {
    if (busy(c)) continue
    const s = c.seed ?? 1, P = c.posed ?? {}, J = c.joints, add = (g, ax, v) => { g.rotation[ax] += v; c.added.push([g, ax, v]) }
    // held poses keep a tiny sway (never frozen, never fidgety)
    const br = Math.sin(t * 1.9 + s), br2 = Math.sin(t * 1.3 + s * 2)
    if (P.armL) add(J.sh.L, 'x', -D(2 * br)); if (P.armR) add(J.sh.R, 'x', -D(2 * br2))
    if (P.head) { add(J.neck, 'y', D(2 * br2)); add(J.neck, 'x', D(1.2 * br)) }
    if (P.torso) add(J.body, 'x', D(1.2 * br))
    // a pose set by the scene still ACTS when this person leads the shot or speaks: the posed arm pumps on the words, the head nods, the body leans in (the OG characters never hold a frozen pose while the line plays)
    if ((c === lead || c.talking) && !c.still) { const bt = beat * (0.7 + 0.3 * Math.sin(t * 3.1 + s)), sw = Math.sin(t * 2.4 + s)
      if (P.armR) { add(J.sh.R, 'x', -D(16 * bt + 4 * sw)); add(J.sh.R, 'z', D(6 * bt)) } if (P.armL) { add(J.sh.L, 'x', -D(10 * bt - 4 * sw)) }
      add(J.neck, 'x', D(7 * bt)); add(J.neck, 'y', D(5 * Math.sin(t * 1.7 + s))); add(J.body, 'x', D(3 * bt)); add(J.body, 'y', D(4 * Math.sin(t * 1.1 + s))) }
    // snap, then hold: one big pose per shot, picked from the face, reached in ~0.18 s with a little overshoot
    const fam = familyOf(c.face), te = Math.max(0, shotU), k = back(te / 0.18), sway = (a) => a * Math.sin(t * 1.6 + s), react = fam !== 'neutral'
    if (globalThis.FK_DIRECTED !== true && (c === lead || react)) {   // v3.8 directed: poses are the agent's (story "act"); the engine only keeps people alive in their own style's idle
      const pose = fam === 'neutral' && c.style?.lead ? (selfTouch(c), c.style.lead) : familyPose(fam, hash(s, index, shotN))   // a calm lead strikes the character's own pose (style.js)
      const look = lead && c !== lead ? lookAt(c, vis, lead) : lookAt(c, vis, null) * 0.3
      const sc = (a) => a && [a[0] * k + sway(2), (a[1] ?? 0) * k]
      apply(c, { armL: sc(pose.armL ?? [3, 6]), armR: sc(pose.armR ?? [3, 6]), head: [(pose.head?.[0] ?? 0) * k + 3 * beatOf(c, speaker, beat) + sway(1.5), look + (pose.head?.[1] ?? 0) * k, (pose.head?.[2] ?? 0) * k + sway(2)], torso: [(pose.torso?.[0] ?? 0) * k + sway(1), (pose.torso?.[1] ?? 0) * k + (lead && c !== lead ? cl(look * 0.25, -12, 12) : 0), (pose.torso?.[2] ?? 0) * k] })
    } else if (lead) {
      // listening: turn to whoever talks (or whoever the story is about), held
      const yaw = lookAt(c, vis, lead)
      const I = stance(c)
      apply(c, { head: [I.head[0] + sway(1.5), yaw + I.head[1], I.head[2] + sway(2)], torso: [I.torso[0], cl(yaw * 0.25, -12, 12) + I.torso[1], I.torso[2] + sway(1)], armL: [I.armL[0] + sway(2), I.armL[1]], armR: [I.armR[0] - sway(2), I.armR[1]] })
    } else { const I = stance(c); apply(c, { head: [I.head[0] + sway(1.5), I.head[1] + sway(3), I.head[2]], torso: [I.torso[0] + sway(1), I.torso[1], I.torso[2]], armL: [I.armL[0] + sway(2), I.armL[1]], armR: [I.armR[0] - sway(2), I.armR[1]] }) }
  }
}
// a style's own poses (arms crossed, a hand on the hip, hands behind the back) rest the arms on the character's own body:
// that is the pose, not a clip, so the self-contact is allowed (an arm in someone ELSE is still caught)
const SELF_OK = ['armL in torso', 'armR in torso', 'handL in torso', 'handR in torso', 'armL in legL', 'armR in legR', 'handL in legL', 'handR in legR']
export const selfTouch = (c) => { if (!c.style) return; const a = (c.allow ??= []); for (const k of SELF_OK) { const x = `${c.name}: ${k}`; if (!a.includes(x)) a.push(x) } }
// the stance someone holds when not acting: their style's idle (style.js), else arms down
const stance = (c) => { selfTouch(c); const I = c.style?.idle ?? {}; return { armL: I.armL ?? [0, 5], armR: I.armR ?? [0, 5], head: [I.head?.[0] ?? 0, I.head?.[1] ?? 0, I.head?.[2] ?? 0], torso: [I.torso?.[0] ?? 0, I.torso?.[1] ?? 0, I.torso?.[2] ?? 0] } }
const beatOf = (c, speaker, beat) => (c === speaker ? beat : 0)

// the face says how the body reacts (the game look: one big pose per shot)
const FAMILY = {}
for (const [fam, faces] of Object.entries({ shock: 'shock scream scared stare oh freezing', happy: 'happy grin epic laugh xd star love cute shine lash',
  angry: 'angry mad sharp teeth shout determined fang fangs', sad: 'sad cry tear frown', worried: 'worried sweat dizzy spiral', smug: 'smirk cool wink tongue cat buck' })) for (const f of faces.split(' ')) FAMILY[f] = fam
/** The emotion family of a face: shock, happy, angry, sad, worried, smug or neutral. */
const PAIR_FAMILY = { happy: 'happy', cute: 'happy', love: 'happy', angry: 'angry', scared: 'shock', sad: 'sad', smug: 'smug', confused: 'worried', crazy: 'worried', dead: 'shock' }
/** The family of a face pair ("Eyes+mouth"): from its eyes' mood in the face catalogue (v3.8). */
const pairFamily = (face) => { const cat = globalThis.FK_FACEPACK?.cat, e = cat && typeof face === 'string' ? cat.eyes[face.split('+')[0]] : null; return e ? PAIR_FAMILY[e.mood] ?? 'neutral' : null }
export const familyOf = (face) => FAMILY[face] ?? pairFamily(face) ?? 'neutral'
function familyPose(fam, r) {
  const pick = (...o) => o[Math.floor(r * o.length) % o.length]
  switch (fam) {
    case 'shock': return { armL: [72, 62], armR: [72, 62], head: [-8, 0, 0], torso: [-6, 0, 0] }                                   // arms flung up and out
    case 'happy': return pick({ armL: [148, 30], armR: [148, 30], head: [-10, 0, 0], torso: [-4, 0, 0] }, { armR: [152, 14], armL: [10, 10], head: [-6, 0, 6] })   // V up / one arm up
    case 'angry': return pick({ armR: [92, 4], armL: [-4, 6], torso: [8, -8, 0], head: [6, 0, 0] }, { armL: [92, 4], armR: [-4, 6], torso: [8, 8, 0], head: [6, 0, 0] })      // jabbing a finger, leaning in
    case 'sad': return { armL: [146, 8], armR: [146, 8], head: [16, 0, 0], torso: [8, 0, 0] }                                       // hands to face
    case 'worried': return { armL: [165, 26], armR: [165, 26], head: [4, 0, 0] }                                                    // hands on head
    case 'smug': return { armR: [-8, 42], armL: [12, 8], head: [-4, 0, 10], torso: [0, 8, 0] }                                       // hand on hip, head tilted
    default: return pick({ armR: [76, 16], head: [0, 0, 4] }, { armL: [38, 52], armR: [38, 52], head: [-3, 0, 0] }, { armR: [92, 4], torso: [4, -8, 0] }, { armL: [64, 16], head: [0, 0, -4] })   // explain / present / point
  }
}

// degrees of head turn for c to look at the speaker (0 when there's nobody else to look at)
function lookAt(c, vis, speaker) {
  const o = speaker && speaker !== c ? speaker : vis.find((x) => x !== c && x.root.position.distanceTo(c.root.position) < 14); if (!o) return 0
  const yaw = c.root.rotation.y, dx = o.root.position.x - c.root.position.x, dz = o.root.position.z - c.root.position.z
  const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw)
  return cl((Math.atan2(lx, lz) * 180) / Math.PI, -50, 50)
}

/** (engine) A pose that jumps inside one shot eases out over ~0.15 s (inertialization). Cuts and non-consecutive frames snap. */
export function smooth(cast, state, t, fps, cut) {
  const mem = (state.inertia ??= {}), dt = 1 / (fps || 30), decay = Math.exp(-dt / 0.05)   // ~0.15 s: poses snap, like the game
  for (const c of cast) { const J = c.joints; if (!J?.neck || !c.root.visible || c.authored) { delete mem[c.name]; continue }   // authored poses (anim.js) keep their own timing: a snap stays a snap
    const gs = [J.sh.L, J.sh.R, J.neck, J.body], tgt = []   // not the legs: their angle sets where the feet touch the ground
    for (const g of gs) tgt.push(g.rotation.x, g.rotation.y, g.rotation.z)
    const m = mem[c.name], fresh = !m || cut || Math.abs(t - m.t - dt) > dt * 0.5 || c.airborne || (c.root.position.distanceTo(m.pos) > 1.5)
    if (fresh) { mem[c.name] = { t, tgt, d: tgt.map(() => 0), off: tgt.map(() => 0), out: tgt.slice(), pos: c.root.position.clone() }; continue }
    const off = m.off, out = []
    for (let i = 0; i < tgt.length; i++) { const dl = tgt[i] - m.tgt[i]
      if (Math.abs(dl) > 0.3 && Math.abs(dl) > 2.5 * Math.abs(m.d[i]) + 0.1) off[i] = m.out[i] - tgt[i]   // a snap: start easing from where it was
      else off[i] *= decay
      if (Math.abs(off[i]) < 1e-3) off[i] = 0; out.push(tgt[i] + off[i]); m.d[i] = dl }
    gs.forEach((g, j) => g.rotation.set(out[j * 3], out[j * 3 + 1], out[j * 3 + 2]))
    c.pose({})   // keep the arm slide-out in step with the eased arms
    Object.assign(m, { t, tgt, out, pos: c.root.position.clone() })
  }
}

/** (engine) An arm the acting layer moved must never hit anyone: if it does, it drops back to the side. */
export function unclip(cast) {
  const vis = cast.filter((c) => c.root.visible && c.joints?.neck)
  for (let pass = 0; pass < 2; pass++) { const iss = collisions(vis, -1e9); if (!iss.length) return
    for (const x of iss) { const m = /^(\S+): (\S+) in (\S+)$/.exec(x); if (!m) continue
      for (const name of [m[1], m[3]]) { const c = vis.find((v) => v.name === name); if (!c?.autoArms?.size && !c?.autoTorso && !c?.added?.length) continue
        for (const [g, ax, v] of c.added ?? []) g.rotation[ax] -= v; c.added = []
        if (c.autoTorso) { c.joints.body.rotation.set(0, 0, 0); c.autoTorso = false }
        for (const k of c.autoArms ?? []) { const g = k === 'armL' ? c.joints.sh.L : c.joints.sh.R; g.rotation.set(-D(4), 0, (k === 'armL' ? 1 : -1) * D(8)) }
        c.autoArms?.clear(); c.pose({}) } } }
  // still touching after that: extras (the crowd) drop both arms to their sides, whatever pose they were given
  for (const x of collisions(vis, -1e9)) { const m = /^(\S+): (\S+) in (\S+)$/.exec(x); if (!m) continue
    for (const name of [m[1], m[3]]) { const c = vis.find((v) => v.name === name); if (!c || !(c.root.userData.extra || /^someone|^npc/.test(c.name))) continue; c.joints.sh.L.rotation.set(-D(3), 0, D(6)); c.joints.sh.R.rotation.set(-D(3), 0, -D(6)) } }
}
