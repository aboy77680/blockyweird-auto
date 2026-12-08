// Movement styles (v3.8): every character moves like themselves. A style changes three things, nothing else:
//   walk   how they walk: stride (length), cadence (steps per second), bounce (studs up each step), lean (deg forward,
//          negative = leaning back), sway (hip roll, deg), twist (body turn against the stride), arms (swing size),
//          armOut (elbows out, deg), head (nod, deg), armL / armR (an arm held still while walking: a hand on the hip)
//   idle   the stance they hold when not acting: armL, armR, head, torso (same angles as Classic.pose)
//   lead   the pose they strike when they lead a line with a calm face (other feelings keep the engine's own poses)
// story.json: { "name": "brad", "outfit": "...", "acting": { "style": "swagger" } } or a custom style inline:
//   "acting": { "style": { "from": "swagger", "walk": { "cadence": 0.7 } } }
// Angles: an arm or leg is [forward, out] (out negative = across the body), head/torso are [nod or lean, turn, tilt].

export const STYLES = {
  normal: {},
  swagger: { why: 'the bully, the cool kid: leans back, rolls the shoulders, takes his time',
    walk: { stride: 1.05, cadence: 0.82, lean: -5, sway: 5, twist: 1.8, arms: 1.25, armOut: 14, head: -4 },
    idle: { armL: [78, -38], armR: [74, -42], head: [-7, 0, 5], torso: [-4, 0, 0] },            // arms crossed, chin up
    lead: { armR: [92, 4], armL: [74, -40], head: [-6, 0, 6], torso: [-3, -8, 0] } },          // one arm still crossed, the other jabs
  sassy: { why: 'the know-it-all sister, the diva: hips roll, a hand on the hip',
    walk: { stride: 0.9, cadence: 1.05, sway: 9, twist: 0.6, arms: 0.8, armR: [-8, 40], head: -3 },
    idle: { armR: [-8, 42], armL: [10, 8], head: [-4, 0, 11], torso: [0, 8, 3] },                // hand on hip, head tilted
    lead: { armL: [118, 22], armR: [-8, 42], head: [-6, 0, 12], torso: [0, 10, 3] } },         // a flick of the free hand
  bouncy: { why: 'the hyper kid, the baby: springs on every step, arms everywhere',
    walk: { stride: 1.15, cadence: 1.35, bounce: 0.32, arms: 1.45, armOut: 10, head: -2 },
    idle: { armL: [22, 18], armR: [22, 18], head: [-6, 0, 0], torso: [-3, 0, 0] },
    lead: { armL: [150, 28], armR: [150, 28], head: [-10, 0, 0], torso: [-5, 0, 0] } },
  shy: { why: 'the nervous one, the new kid: small steps, eyes down, hands together',
    walk: { stride: 0.6, cadence: 1.1, arms: 0.35, head: 13, lean: 4 },
    idle: { armL: [34, -22], armR: [34, -22], head: [14, 0, 7], torso: [5, 0, 0] },
    lead: { armL: [44, -18], armR: [62, -10], head: [9, 0, 8], torso: [4, 0, 0] } },
  proper: { why: 'the teacher, the principal, the butler: upright, hands behind the back',
    walk: { stride: 0.85, cadence: 0.9, arms: 0, armL: [-22, 8], armR: [-22, 8], lean: -2, head: -5 },
    idle: { armL: [-24, 9], armR: [-24, 9], head: [-6, 0, 0], torso: [-2, 0, 0] },
    lead: { armR: [82, 12], armL: [-24, 9], head: [-5, 0, 4], torso: [0, -6, 0] } },        // one finger up, the other hand stays behind
  old: { why: 'grandma, grandpa: hunched, short slow steps',
    walk: { stride: 0.5, cadence: 0.68, arms: 0.3, lean: 12, head: -8, sway: 3 },
    idle: { armL: [-18, 8], armR: [-18, 8], head: [-4, 0, 0], torso: [12, 0, 0] },
    lead: { armR: [86, 10], armL: [-18, 8], head: [-6, 0, 5], torso: [10, -5, 0] } },
  tough: { why: 'the silent giant, the gorilla dad, the coach: heavy steps, arms out from the body',
    walk: { stride: 0.8, cadence: 0.75, arms: 0.7, armOut: 24, lean: 3, twist: 1.4 },
    idle: { armL: [8, 26], armR: [8, 26], head: [-2, 0, 0], torso: [-3, 0, 0] },
    lead: { armL: [8, 26], armR: [96, 20], head: [0, 0, 0], torso: [2, -6, 0] } },
  sneaky: { why: 'the prankster, the spy: crouched, tiptoe, looks around',
    walk: { stride: 0.75, cadence: 1.2, lean: 14, arms: 0.4, armOut: 18, head: -10, bounce: 0.06 },
    idle: { armL: [48, 30], armR: [48, 30], head: [-4, 22, 0], torso: [10, 0, 0] },
    lead: { armR: [150, -8], armL: [48, 30], head: [-4, 15, 0], torso: [8, 0, 0] } },      // a finger to the lips
}
export const STYLE_NAMES = Object.keys(STYLES)

/** A style by name, or an inline { from, walk, idle, lead } over a named one. Unknown names fall back to normal. */
export function styleOf(s) {
  if (!s) return null
  if (typeof s === 'string') return STYLES[s] ? { name: s, ...STYLES[s] } : null
  const base = STYLES[s.from] ?? {}
  return { name: s.from ?? 'custom', walk: { ...(base.walk ?? {}), ...(s.walk ?? {}) }, idle: { ...(base.idle ?? {}), ...(s.idle ?? {}) }, lead: { ...(base.lead ?? {}), ...(s.lead ?? {}) } }
}
