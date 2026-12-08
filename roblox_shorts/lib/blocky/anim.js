// Authored animation (v3.8): the LLM writes how each character moves in a shot, keyed to the spoken words; the engine
// plays it. Measured from 5 Jie GamingStudio shorts (research/char-animation-study.md):
//   - one key pose per shot, about 1 shot in 4 has a second; the pose lands on the stressed word (±0.1 s)
//   - the snap speed carries the mood: angry 0.07-0.2 s with ~10° overshoot, calm 0.3-0.5 s with none; nothing settles
//   - holds are dead still (no sway): the camera gives the life; loops are a held pose plus ONE small fast wobble
//   - walking is the leg layer; the arms keep their own pose (stomping with arms locked out); the head looks on its own
//
// story.json, on a shot:  "act": { "<name>": [ key, key... ] }   (or one key, or just a gesture name)
// key = { "on": "<word in the line>" | <seconds after the shot starts>,
//         "pose": "<gesture>" | { "armL": [fwd, out], "armR": [...], "legL": [...], "legR": [...], "head": [nod, turn, tilt], "torso": [lean, turn, tilt] },
//         "ease": "snap" | "quick" | "smooth" | "cut",   (default: snap for angry/shock/joy gestures, quick otherwise)
//         "intensity": 0.3-1.3 (scales the angles), "mirror": true (the other hand),
//         "loop": "<loop>" | { "ch": "armR", "axis": 0, "amp": 10, "hz": 5 },
//         "look": "<name>" | <degrees>   (head turns to them / by that much, on its own),
//         "face": "<face name>",
//         "spin": <degrees> (the whole body turns over the ease), "drop": <studs> (kneel / crouch: the body lowers) }
// v3.8 open library: nothing here is a closed list. The agent invents its own gestures, loops and sequences in story.json
//   "gestures":  { "<name>": { "why": "...", "armR": [..], ..., "rise", "drop", "slide", "tilt", "snap": true } }
//   "loops":     { "<name>": { "ch": "torso", "axis": 0, "amp": 6, "hz": 5, "head": true, "why": "..." } }
//   "sequences": { "<name>": [ { "t": 0, <any key fields> }, { "t": 0.25, ... } ] }   (a move in steps: a jump, a slap, a sneak)
// plan-scene checks them, saves them to the shared library (library/anim.json) and every later story can use them by name.
// Whole-body keys (the engine keeps them sane: clamped, never under the floor, clips reported):
//   "rise": studs up (a jump, floating), "drop": studs down (kneel, crouch), "slide": [right, forward] studs (knocked
//   back, a lunge, a hop onto the sofa), "tilt": [forward, side] degrees for the whole body (falling, leaning, dizzy),
//   "spin": degrees the whole body turns.
//   "reach": { "armR": "<person | thing | piece>" } the hand goes to it (a slap, a hand on a shoulder, grabbing the door).
//   "seq": "<sequence>" plays a sequence from this key's moment.
// Angles: an arm or leg is [forward, out] (forward 0 = down, 90 = straight ahead, 150 = up at the face, negative =
// behind; out positive = sideways away from the body, negative = across it); head and torso are [nod or lean
// (positive = down / forward), turn, tilt].

const D = (d) => (d * Math.PI) / 180
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const REST = { armL: [0, 5], armR: [0, 5], legL: [0, 0], legR: [0, 0], head: [0, 0, 0], torso: [0, 0, 0] }
export const CHANNELS = Object.keys(REST)

/** The gestures (end poses; the ease brings them in, the hold keeps them). `snap: true` = an emotional pose (snaps in by default). */
export const GESTURES = {
  // the hook and big moments
  bro_hook: { why: 'the narrator shouts the hook: both arms up and out, leaning in', snap: true, armL: [120, 60], armR: [120, 60], torso: [10, 0, 0] },
  tada: { why: 'ta-da, showing off something', snap: true, armL: [70, 65], armR: [70, 65] },
  arms_up: { why: 'a win, joy, cheering', snap: true, armL: [150, 30], armR: [150, 30], head: [-10, 0, 0], torso: [-4, 0, 0] },
  shock: { why: 'sees the impossible', snap: true, armL: [72, 62], armR: [72, 62], head: [-8, 0, 0], torso: [-6, 0, 0] },
  hands_on_head: { why: 'disbelief, "TOO SMALL!", panic', snap: true, armL: [165, 25], armR: [165, 25], head: [15, 0, 0] },
  head_grab_point: { why: 'one hand at the head, the other points at the cause', snap: true, armR: [150, -15], armL: [80, 40] },
  // authority, anger
  arms_crossed: { why: 'the strict parent, the boss, waiting', armL: [75, -55], armR: [75, -55], head: [10, -25, 8] },
  point_accuse: { why: 'pointing at someone: "you!", "NO"', snap: true, armR: [90, 10], head: [5, 10, 0] },
  rant_fist: { why: 'shaking a fist, yelling (pair with loop "shake")', snap: true, armR: [150, 55], armL: [70, -45], head: [-5, 0, 10] },
  hands_on_hips: { why: 'stern, annoyed (R6: arms angled out)', armL: [-8, 42], armR: [-8, 42], head: [-4, 0, 0] },
  stomp_arms: { why: 'storming off: arms locked out while the legs walk', snap: true, armL: [10, 25], armR: [10, 25] },
  // relaxed, cocky, sad
  hands_behind_head: { why: 'lazy, "doesn\'t care", cocky (comes in slow)', armL: [170, 35], armR: [170, 35], head: [-5, 0, 10] },
  slump: { why: 'defeat, "it went silent"', armL: [15, 45], armR: [15, 45], head: [25, 0, 0], torso: [10, 0, 0] },
  shrug: { why: 'no idea, "whatever"', armL: [20, 50], armR: [20, 50], head: [0, 0, 12] },
  facepalm: { why: 'embarrassed, can\'t believe it', armR: [160, -30], head: [20, 0, 0] },
  think: { why: 'thinking, plotting', armR: [130, -35], armL: [60, -40], head: [-6, 0, 10] },
  // cute, loving
  adore_chin: { why: 'adoring, sweet: hands together under the chin', armL: [120, -40], armR: [120, -40], head: [-5, 0, 8] },
  hug_self: { why: 'hugging a toy or a thing to the chest (pair with loop "sway")', armL: [75, -35], armR: [75, -35] },
  cute_lean: { why: 'cute, flirty lean', torso: [20, 0, 0], armL: [50, 15], armR: [50, 15], head: [0, 0, 12] },
  selfie: { why: 'phone up for a selfie', armR: [150, 15], armL: [20, 30], torso: [0, 0, 8], head: [0, 15, 12] },
  wave: { why: 'hello / bye (pair with loop "wave")', armR: [160, 30] },
  // doing things
  eat_at_face: { why: 'eating, drinking: both hands at the mouth', armL: [150, -25], armR: [150, -25], head: [-20, 0, 0] },
  hold_up: { why: 'holding a thing up to show it (beside the face: in any close-up)', armR: [118, 12] },
  give: { why: 'handing something over', armR: [90, 0], torso: [8, 0, 0] },
  shove: { why: 'pushing someone (both arms into them; loop "jitter")', snap: true, armL: [90, -10], armR: [90, -10], torso: [15, 0, 0] },
  throw_windup: { why: 'the wind-up before a throw (then key "throw_release" 0.15 s later)', armR: [160, 10] },
  throw_release: { why: 'the throw itself', snap: true, armR: [90, 0], torso: [10, 0, 0] },
  reach_down: { why: 'leaning over to reach the floor or the water', armR: [80, 0], torso: [60, 0, 0] },
  lean_back_pull: { why: 'pulling hard on something (a rope, a rod)', torso: [-15, 0, 0], armL: [120, -20], armR: [120, -20] },
  cast: { why: 'arms up to cast a rod or a spell', armL: [150, -10], armR: [150, -10] },
  kneel: { why: 'down on one knee to pick something up (uses drop)', torso: [30, 0, 0], armL: [55, 0], armR: [55, 0], legL: [80, 0], legR: [-20, 0], drop: 1.2 },
  type: { why: 'typing, writing at a desk (loop "scribble")', armL: [70, -10], armR: [70, -10], head: [25, 0, 0] },
  clutch: { why: 'grabbing something away and guarding it', snap: true, armL: [60, -45], armR: [60, -45], torso: [15, -30, 0], head: [15, 0, 0] },
  peek: { why: 'peeking, sneaking', torso: [14, 0, 10], head: [0, 20, 10], armL: [40, 20], armR: [40, 20] },
  salute: { why: 'yes sir', armR: [150, -40], head: [-5, 0, 0] },
  cane_stand: { why: 'very old: hunched over, one hand on the lower back, the other on a walking stick (has: walking stick)', armR: [38, 18], armL: [-40, -30], torso: [32, 0, 0], head: [-26, 0, 0] },   // a deep stoop with the head lifted to look ahead
  write_lap: { why: 'writing on paper on the lap or a table (loop "scribble")', armL: [52, -14], armR: [58, -20], head: [28, 0, 0], torso: [10, 0, 0] },
  rest: { why: 'arms down, neutral (to drop a pose)', ...REST },
}
export const GESTURE_NAMES = Object.keys(GESTURES)

/** Loops: a held pose plus one small fast wobble on one channel. */
export const LOOPS = {
  shake: { ch: 'armR', axis: 0, amp: 10, hz: 5, why: 'a shaking fist, trembling' },
  sway: { ch: 'torso', axis: 2, amp: 12, hz: 1.75, head: true, why: 'happy hug sway, rocking' },
  scribble: { ch: 'armR', axis: 0, amp: 8, hz: 5, why: 'writing, typing, cramming' },
  reel: { ch: 'armR', axis: 1, amp: 20, hz: 4, why: 'reeling a rod, winding' },
  jitter: { ch: 'torso', axis: 0, amp: 5, hz: 6, why: 'pushing, straining' },
  wave: { ch: 'armR', axis: 1, amp: 25, hz: 3, why: 'waving' },
  nod: { ch: 'head', axis: 0, amp: 8, hz: 3, why: 'nodding along' },
  laugh: { ch: 'torso', axis: 0, amp: 6, hz: 5, head: true, why: 'laughing, shaking with laughter' },
  scoop: { ch: 'torso', axis: 0, amp: 12, hz: 1.25, why: 'scooping, digging, bailing' },
}
export const LOOP_NAMES = Object.keys(LOOPS)

export const SEQUENCES = {
  jump: [{ t: 0, drop: 0.6, pose: { armL: [-20, 10], armR: [-20, 10] }, ease: 'quick' }, { t: 0.15, drop: 0, rise: 3, pose: { armL: [160, 20], armR: [160, 20], legL: [30, 0], legR: [10, 0] }, ease: 'quick' }, { t: 0.45, rise: 0, pose: { armL: [40, 20], armR: [40, 20], legL: [0, 0], legR: [0, 0] }, ease: 'quick' }],
  slap: [{ t: 0, pose: { armR: [80, 70], torso: [0, -25, 0] }, ease: 'quick' }, { t: 0.18, pose: { armR: [90, -30], torso: [0, 25, 0] }, ease: 'snap' }],
  knocked_back: [{ t: 0, slide: [0, -2.5], tilt: [-18, 0], pose: { armL: [60, 40], armR: [60, 40], head: [-15, 0, 0] }, ease: 'snap' }, { t: 0.35, tilt: [-6, 0], ease: 'smooth' }],
  turn_around: [{ t: 0, look: 0, pose: { head: [0, 70, 0], torso: [0, 25, 0] }, ease: 'quick' }, { t: 0.18, spin: 180, pose: { head: [0, 0, 0], torso: [0, 0, 0] }, ease: 'quick' }],   // standing: a glance over the shoulder, then the whole body turns
  look_back: [{ t: 0, pose: { head: [0, 80, 0], torso: [0, 35, 0], armL: [20, 25] }, ease: 'quick' }],   // seated (a chair keeps the body): head and shoulders turn round
    sneak: [{ t: 0, pose: { armL: [30, 12], armR: [30, 12], torso: [16, 0, 0], head: [-10, 0, 0] }, ease: 'smooth' }],
}
/** The agent's own animation (story.json or the shared library) joins the built-ins by name. Returns the names added. */
export function registerAnim(def = {}) {
  const added = []
  for (const [n, g] of Object.entries(def.gestures ?? {})) { GESTURES[n] = g; if (!GESTURE_NAMES.includes(n)) GESTURE_NAMES.push(n); added.push(n) }
  for (const [n, l] of Object.entries(def.loops ?? {})) { LOOPS[n] = l; if (!LOOP_NAMES.includes(n)) LOOP_NAMES.push(n); added.push(n) }
  for (const [n, q] of Object.entries(def.sequences ?? {})) { SEQUENCES[n] = q; added.push(n) }
  return added
}
/** Engine limits for whole-body keys (sanity, not style). */
export const BODY_LIMITS = { rise: [0, 14], drop: [0, 3], slide: 12, tilt: 95 }

/** Eases: seconds to reach the pose, and the overshoot (a fraction of the move). "cut" = there at once. */
export const EASES = { snap: [0.1, 0.1], quick: [0.2, 0], smooth: [0.45, 0], cut: [0, 0] }
const curve = (e, x) => { if (x >= 1) return 1; if (e === 'smooth') return 0.5 - 0.5 * Math.cos(Math.PI * x)
  const o = EASES[e]?.[1] ?? 0, k = 1 - Math.pow(1 - x, 3)   // expo-ish out
  return o ? k + o * Math.sin(Math.PI * x) * (x > 0.6 ? 1 : x / 0.6) : k }   // the overshoot peaks near the end and is gone at 1

/** A key's pose: the gesture's channels (scaled by intensity, mirrored if asked), with explicit channels on top. */
export function keyPose(key) {
  const g = typeof key.pose === 'string' ? GESTURES[key.pose] ?? {} : {}, raw = typeof key.pose === 'object' && key.pose ? key.pose : {}, k = key.intensity ?? 1, out = {}
  for (const ch of CHANNELS) { const v = raw[ch] ?? g[ch]; if (v) out[ch] = v.map((a, i) => (ch.startsWith('arm') && i === 1 ? a : a * k)) }
  if (key.mirror) { const m = (v) => v && [v[0], -(v[1] ?? 0), -(v[2] ?? 0)]; [out.armL, out.armR] = [out.armR, out.armL]; [out.legL, out.legR] = [out.legR, out.legL]; if (out.head) out.head = m(out.head); if (out.torso) out.torso = m(out.torso) }
  const mir = (v) => (key.mirror && v ? [-v[0], v[1] ?? 0] : v)
  return { pose: out, drop: key.drop ?? g.drop ?? 0, rise: key.rise ?? g.rise, slide: mir(key.slide ?? g.slide), tilt: key.tilt ?? g.tilt ? [(key.tilt ?? g.tilt)[0] ?? 0, ((key.tilt ?? g.tilt)[1] ?? 0) * (key.mirror ? -1 : 1)] : undefined, snap: !!g.snap }
}

/** Seconds (line time) a key lands: its word's start minus 0.05 s, or seconds after the shot start. */
export function keyTime(key, words, shotStart) {
  if (typeof key.on === 'number') return shotStart + key.on
  if (key.on == null) return shotStart
  const want = String(key.on).toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9']/g, '')
  const w = words.find((x) => x.start >= shotStart - 0.15 && String(x.word ?? x.text ?? '').toLowerCase().replace(/[^a-z0-9']/g, '') === want) ?? words.find((x) => String(x.word ?? x.text ?? '').toLowerCase().replace(/[^a-z0-9']/g, '') === want)
  return w ? Math.max(shotStart, w.start - 0.05) : shotStart
}

/** Play c's authored keys at line time `raw` (the shot started at shotStart). Called by the director every frame, after the
 * engine placed them. Returns true when it set a pose. look(c, target) gives the head turn in degrees toward a person. */
export function playAuthored(c, keys, { raw, words = [], shotStart, look, locate }) {
  if (!keys?.length || !c.joints) return false
  const flat = keys.flatMap((k) => { const at = keyTime(k, words, shotStart), q = k.seq ? SEQUENCES[k.seq] : null
    if (!q) return [{ ...k, at }]
    return q.map((st) => { const { t = 0, ...rest } = st; return { ...rest, ...(k.mirror ? { mirror: true } : {}), ...(k.intensity ? { intensity: k.intensity } : {}), ...(k.face && !t ? { face: k.face } : {}), ...(k.look !== undefined && !t ? { look: k.look } : {}), at: at + t } }) })
  const ks = flat.map((k) => ({ ...k, ...keyPose(k) })).sort((a, b) => a.at - b.at)
  let spinLift = 0, cur = { ...REST, ...(c.walking ? {} : {}) }, drop = 0, rise = 0, slide = [0, 0], tilt = [0, 0], reach = {}, face = null, loop = null, lookAt = null, spin = 0, any = false
  // v3.8 an act that lowers or bends the body (a kneel, a crouch, a bow) never plays on top of a walk: it waits until they
  // have arrived, then eases in from that moment (it lurched mid-step)
  const arrivedAt = c.walking ? null : c.arriveSince != null ? raw - c.arriveSince : null
  for (const k of ks) {
    if (raw < k.at) break
    const bends = (k.drop ?? 0) > 0.3 || Math.abs(k.pose?.torso?.[0] ?? 0) > 20
    if (bends && c.walking) continue
    const kat = bends && arrivedAt != null ? Math.max(k.at, arrivedAt) : k.at
    any = true
    const e = k.ease ?? (k.snap ? 'snap' : 'quick'), [dur] = EASES[e] ?? EASES.quick, x = dur ? cl((raw - kat) / dur) : 1, f = curve(e, x)
    const next = { ...cur }
    for (const ch of CHANNELS) { const to = k.pose[ch]; if (!to) continue; const from = cur[ch] ?? REST[ch]; next[ch] = to.map((v, i) => (from[i] ?? 0) + (v - (from[i] ?? 0)) * f) }
    cur = next; drop = drop + ((k.drop ?? 0) - drop) * f
    if (k.rise !== undefined) rise = rise + (k.rise - rise) * f
    if (k.slide) slide = [slide[0] + (k.slide[0] - slide[0]) * f, slide[1] + (k.slide[1] - slide[1]) * f]
    if (k.tilt) tilt = [tilt[0] + (k.tilt[0] - tilt[0]) * f, tilt[1] + (k.tilt[1] - tilt[1]) * f]
    if (k.reach !== undefined) { if (!k.reach) reach = {}; else for (const [ch, tg] of Object.entries(k.reach)) reach[ch] = { tg, f } }
    if (k.face) face = k.face
    if (k.loop !== undefined) loop = k.loop ? (typeof k.loop === 'string' ? LOOPS[k.loop] : k.loop) : null
    if (k.look !== undefined) lookAt = k.look
    if (k.spin) { const sd = Math.max(dur, Math.abs(k.spin) / 600), sx = cl((raw - k.at) / sd), sf = sx * sx * (3 - 2 * sx); spin += k.spin * sf   // v3.8: a spin takes long enough to see (a full turn ~0.6 s; in the snap time it fit in a few frames and looked like nothing)
      if (sx > 0 && sx < 1) { const w = Math.sin(sx * Math.PI); cur.armL = [10, 70 * w]; cur.armR = [10, 70 * w]; spinLift = Math.max(spinLift, 0.35 * w) } }   // arms fly out and the body hops while it turns
  }
  if (!any) return false
  // the walk owns the legs: a character walking keeps its stride, the arms and head take the authored pose
  const pose = c.walking || c.sitting || c.lying ? Object.fromEntries(Object.entries(cur).filter(([ch]) => !ch.startsWith('leg'))) : cur   // walking, sitting or lying keep their legs
  if (lookAt != null) { const yaw = typeof lookAt === 'number' ? lookAt : look?.(c, lookAt) ?? 0; pose.head = [(pose.head?.[0] ?? 0), cl(yaw, -60, 60), (pose.head?.[2] ?? 0)] }
  if (loop) { const L = typeof loop === 'string' ? LOOPS[loop] : loop, w = Math.sin(raw * Math.PI * 2 * (L.hz ?? 4)) * (L.amp ?? 8), ch = L.ch ?? 'armR', ax = L.axis ?? 0
    const v = (pose[ch] ?? REST[ch]).slice(); v[ax] = (v[ax] ?? 0) + w; pose[ch] = v
    if (L.head) { const h = (pose.head ?? REST.head).slice(); h[ax] = (h[ax] ?? 0) + w * 0.8; pose.head = h } }
  // reach: the arm points at its target (R6: shoulder angles from where the target is, in the body's own frame)
  for (const [ch, { tg, f }] of Object.entries(reach)) { const P = locate?.(tg); const arm = c.parts?.[ch]?.parent; if (!P || !arm || !ch.startsWith('arm')) continue
    c.root.updateMatrixWorld(true); const s0 = c.root.worldToLocal(arm.getWorldPosition(P.clone())), t0 = c.root.worldToLocal(P.clone()), v = t0.sub(s0), L = v.length() || 1
    const out = (Math.asin(Math.max(-1, Math.min(1, (ch === 'armL' ? v.x : -v.x) / L))) * 180) / Math.PI, fwd = (Math.atan2(v.z, -v.y) * 180) / Math.PI, from = pose[ch] ?? REST[ch]
    pose[ch] = [from[0] + (fwd - from[0]) * f, (from[1] ?? 0) + (out - (from[1] ?? 0)) * f]
    for (const k of [`${ch} in ${tg}`, `hand${ch.slice(3)} in ${tg}`]) { const a = (c.allow ??= []); if (!a.includes(`${c.name}: ${k}`)) a.push(`${c.name}: ${k}`) } }
  c.pose(pose)
  if ((pose.legL && Math.abs(pose.legL[0]) > 25) || (pose.legR && Math.abs(pose.legR[0]) > 25)) c.airborne = true   // a kick or a kneel lifts a foot on purpose: not "floating"
  if (spin) c.root.rotation.y += D(spin)
  if (spinLift) { c.root.position.y += spinLift * c.root.scale.x; c.airborne = true }
  // whole-body motion, inside the engine's limits (BODY_LIMITS): never under the floor, never flung across the room
  { const sc = c.root.scale.x, r0 = cl(rise, ...BODY_LIMITS.rise), m = Math.hypot(slide[0], slide[1]), k0 = m > BODY_LIMITS.slide ? BODY_LIMITS.slide / m : 1, sx = slide[0] * k0, sz = slide[1] * k0
    if (sx || sz) { const y = c.root.rotation.y; c.root.position.x += (-sx * Math.cos(y) + sz * Math.sin(y)) * sc; c.root.position.z += (sx * Math.sin(y) + sz * Math.cos(y)) * sc }   // right = -x in the body's frame (R6 faces +z)
    if (r0) { c.root.position.y += r0 * sc; c.airborne = true }
    if (tilt[0] || tilt[1]) { c.root.rotation.order = 'YXZ'; c.root.rotation.x = D(cl(tilt[0], -BODY_LIMITS.tilt, BODY_LIMITS.tilt)); c.root.rotation.z = D(cl(tilt[1], -BODY_LIMITS.tilt, BODY_LIMITS.tilt)); c.touching = true } }
  if (drop && !c.sitting && !c.walking) { c.root.position.y -= cl(drop, ...BODY_LIMITS.drop) * c.root.scale.x; c.touching = true }   // R6 has no knees: lowering a walking body only sinks the feet into the floor
  if (face) c.setFace(face)
  // an authored pose may rest an arm on the character's own body (arms crossed, hugging a thing) and reach whoever they look at (a shove, a hand-over)
  { const a = (c.allow ??= []), add = (x) => { if (!a.includes(x)) a.push(x) }
    for (const k of ['armL in torso', 'armR in torso', 'handL in torso', 'handR in torso', 'armL in legL', 'armR in legR', 'handL in legL', 'handR in legR']) add(`${c.name}: ${k}`)
    if (typeof lookAt === 'string') for (const k of ['armL', 'armR', 'handL', 'handR', 'torso']) add(`${c.name}: ${k} in ${lookAt}`) }
  c.authored = true   // holds are dead still: the engine's own acting and sway leave this character alone (act.js busy); NOT c.still, which also turned off the face-the-camera safeguard (a back to the lens for a frame)
  return true
}

/** Degrees c's head turns (in its own frame) to look at o. */
export function yawTo(c, o) {
  if (!o || o === c) return 0
  const yaw = c.root.rotation.y, dx = o.root.position.x - c.root.position.x, dz = o.root.position.z - c.root.position.z
  const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw)
  return (Math.atan2(lx, lz) * 180) / Math.PI
}
