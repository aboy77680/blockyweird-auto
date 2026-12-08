// The shot plan: the directing is decided on paper before any scene code is written (SKILL.md step 5, playbook.md).
// Every beat in story.json carries its plan:
//   { "line": "Grandma hit mute. Dad kept yelling.", "place": "the garden",
//     "shots": [ { "on": 0,         "frame": "medium", "does": "Grandma points the remote at Dad and presses it" },
//                { "on": "yelling", "frame": "low",    "does": "Dad stomps toward the camera, arms waving, no sound" },
//                { "on": "yelling", "frame": "insert", "does": "the remote's red MUTE light blinking in her hand" } ] }
// on: the spoken word the shot starts on (0 = the start of the line). frame: medium | face | low | wide | top | insert.
// who: the character names (as in Classic({ name })) that must be on screen in it, or "thing" for an insert.
// does: what is visibly HAPPENING in the shot (an action, not "stands and talks").
// checkPlan() returns { errors, notes }; render.mjs prints them as PLAN: lines and refuses the video while errors remain.

import fs from 'node:fs'
const MOODS = (() => { try { return new Set(Object.keys(JSON.parse(fs.readFileSync(new URL('./faces/pack.json', import.meta.url), 'utf8').replace(/^\uFEFF/, '')).faces ?? {}).concat(['shock', 'sweat', 'tear', 'shine', 'mad', 'cool', 'love', 'grin', 'smile', 'oh'])) } catch { return new Set(['smile']) } })()
{ try { const fp = await import('./lib/blocky/facepair.js'); for (const k of Object.keys(fp.EXPR ?? {})) MOODS.add(k) } catch {} }   // the engine's own expressions (nervous, hungry, peek...) are faces too (node lists.mjs faces)
const FRAMES = ['medium', 'face', 'low', 'wide', 'top', 'insert', 'ots', 'two']
const NEED = { comedy: [2, 3], school: [2, 2], chant: [3, 3], town: [2, 3], scary: [0, 0], own: [0, 0] }
const IDLE = /^(?:(?:the|a|an|my|his|her|their|our)\s+)?(?:[\w'’]+\s+){0,3}(?:just\s+)?(?:stands?|is standing|talks?|is talking|speaks?|says?(?: it| the line)?|narrates?|looks? at (?:the )?camera|faces? (?:the )?camera|smiles?)(?:\s+(?:there|here|still|to (?:the )?camera|and (?:talks?|speaks?|smiles?)))*[.!]?$/i
const lineSet = (lines) => { const s = new Set(); for (const l of lines ?? []) { const m = String(l).match(/^(\d+)\s*-\s*(\d+)$/); if (m) for (let i = +m[1]; i <= +m[2]; i++) s.add(i); else if (+l) s.add(+l) } return s }

/** beats: [{ index, start, dur }] from the engine (BEATS). */
export function checkPlan(story, beats) {
  globalThis.__inserts = new Map()
  const errors = [], notes = [], B = story.beats ?? [], kind = story.kind ?? 'comedy'
  if (story.plan === false) return { errors, notes: ['shot plan check off (story.plan is false)'] }
  const total = beats.reduce((a, b) => a + (b.dur ?? 0), 0), all = []
  const missing = B.map((b, i) => (Array.isArray(b.shots) && b.shots.length ? 0 : i + 1)).filter(Boolean)
  if (missing.length === B.length) { errors.push('story.json has no shot plan. Read playbook.md, then give every beat "place" and "shots": [{ "on": word or 0, "frame": "medium|face|low|wide|top|insert", "does": "what visibly happens" }] BEFORE writing the scene (SKILL.md step 5).'); return { errors, notes } }
  if (missing.length) errors.push(`line(s) ${missing.join(', ')} have no "shots" plan`)
  const placeNames = new Set((story.places ?? []).map((p) => p.name))
  B.forEach((b, i) => {
    const n = i + 1, shots = Array.isArray(b.shots) ? b.shots : [], dur = beats[i]?.dur ?? b.seconds ?? 0
    const chant = kind === 'chant'   // a chant cuts on every shout (about 0.4 s apart) and may hold a plain line longer
    const GSHOT = { horror: 2.0, heartfelt: 2.0, action: 0.9, adventure: 1.3, heist: 1.4 }[story.genre] ?? 1.1   // genre.mjs: horror and heartfelt hold longer
    const want = Math.min(b.holds ?? 99, Math.max(1, Math.round(dur / (chant ? 1.9 : GSHOT))))   // the OG channel cuts every 0.8-1.0 s; never more than the line's words leave room for (holds, set when the shots are fitted to the voice)
    const most = chant ? Math.floor(dur / 0.4) + 1 : Math.max(1, Math.floor(dur / 0.6))
    if (shots.length > most) errors.push(`line ${n} is ${dur.toFixed(1)} s but plans ${shots.length} shots: too fast (the playbook holds each shot about a second; plan at most ${most})`)
    const thingShot = (q) => q && q.subject && ![].concat(q.who ?? []).includes(q.subject) && [].concat(q.has ?? []).some((h) => (typeof h === 'object' ? h?.thing : h) === q.subject)   // v3.8: a shot about a thing (a clock insert on a time jump)
    const opener = thingShot(shots[0]) ? shots[1] : shots[0]   // a time-jump insert may open a place; the wide comes right after it
    if (i > 0 && b.place && B[i - 1].place !== b.place && opener && opener.frame !== 'wide') errors.push(`line ${n} arrives in "${b.place}": its first shot must be "wide" (show where we are before the close shots)`)
    if (i === 0 && shots[0] && !['wide', 'medium'].includes(shots[0].frame)) errors.push(`line 1: open on a "wide" or "medium" shot that shows the place and the main person`)
    if (shots.length && shots.length < want) errors.push(`line ${n} is ${dur.toFixed(1)} s but plans ${shots.length} shot(s): the playbook cuts about once a second, plan at least ${want}`)
    if (shots.length && !b.place) errors.push(`line ${n} has no "place" (the name of one of story.json "places")`)
    else if (b.place && placeNames.size && !placeNames.has(b.place)) errors.push(`line ${n}: place "${b.place}" is not in story.json "places" (${[...placeNames].join(', ')})`)
    const words = String(b.line ?? '').toLowerCase().replace(/[^a-z0-9'’ ]/g, ' ').split(/\s+/)
    shots.forEach((s, k) => {
      const tag = `line ${n} shot ${k + 1}`
      if (!FRAMES.includes(s.frame)) errors.push(`${tag}: "frame" must be one of ${FRAMES.slice(0, 6).join(', ')}`)
      const does = String(s.does ?? '').trim()
      if (s.frame === 'insert' && !String(s.text ?? '').trim() && !String(s.thing ?? '').trim()) errors.push(`${tag}: an insert shows a real thing: "thing": a prop (gold star, trophy, clock, phone, slipper, cake...; props.js) with "owner": who has it. Use "text" only for a sign or note someone holds up in the story`)
      if (s.frame === 'insert' && s.text) { const key = String(s.text).trim().toLowerCase(); (globalThis.__inserts ??= new Map()); const seen = globalThis.__inserts.get(key); if (seen && seen !== tag) errors.push(`${tag}: the insert "${s.text}" repeats ${seen}: every insert shows something new`); else globalThis.__inserts.set(key, tag) }
      if (s.frame !== 'insert' && !thingShot(s) && !(Array.isArray(s.who) ? s.who.length : s.who)) errors.push(`${tag}: "who" must name the character(s) in the shot (the names you give them in Classic({ name })), e.g. "who": ["teacher", "kid"]`)
      if (s.face != null) { const names = typeof s.face === 'string' ? [s.face] : Object.values(s.face); for (const f of names) if (!MOODS.has(f)) errors.push(`${tag}: face "${f}" is not in the face pack (${[...MOODS].slice(0, 12).join(', ')}... see SKILL.md step 5)`) }
      if (!story.directed && does.length < 14 && !/\b(?:faints?|trips?|hides?|falls?|slips?|collapses?|storms? off|leaves|waves|cheers|laughs|cries|screams|dances|claps|shrugs|nods|points|salutes|bows|stomps|flexes|push(?:es)?|shoves|hits|slaps|smacks|whacks|swings|gives|hands|hugs|high-?fives)\b/i.test(does)) errors.push(`${tag}: "does" must say what visibly happens (an action someone does or something that changes), in a full phrase`)
      else if (!story.directed && IDLE.test(does)) errors.push(`${tag}: "${does}" is not a shot. What HAPPENS? (walks in, grabs, points, drops, hides, runs off, a thing appears / breaks / flies)`)
      if (k > 0 && s.on !== 0 && typeof s.on === 'string' && !words.includes(s.on.toLowerCase().replace(/[^a-z0-9'’]/g, ''))) errors.push(`${tag}: "on": "${s.on}" is not a word of the line`)
      if (k > 0 && (s.on === 0 || s.on == null)) errors.push(`${tag}: give "on" the spoken word this shot starts on`)
      if (k > 0 && typeof s.on === 'string') { const w = s.on.toLowerCase().replace(/[^a-z0-9'’]/g, ''), used = shots.slice(1, k + 1).filter((x) => String(x.on).toLowerCase().replace(/[^a-z0-9'’]/g, '') === w).length, said = words.filter((x) => x === w).length; if (said && used > said) errors.push(`${tag}: cuts on "${s.on}" ${used} times, but the line says it ${said} time(s): pick another word for this shot`) }
      all.push({ n, frame: s.frame, arrive: k === 0 && (i === 0 || (b.place && B[i - 1].place !== b.place)) })
    })
  })
  // the mix of framings (playbook.md section 3)
  if (all.length >= 6) {
    const faces = all.filter((s) => s.frame === 'face').length
    if (faces / all.length > 0.4) errors.push(`${faces} of ${all.length} planned shots are close-ups ("face"): keep close-ups for shock, fear and defeat (under 40 %), medium is the default`)
    for (let i = 2; i < all.length; i++) if (all[i].frame === all[i - 1].frame && all[i].frame === all[i - 2].frame && all[i].frame !== 'medium' && !(all[i].frame === 'wide' && [all[i], all[i - 1], all[i - 2]].some((q) => q.arrive))) { errors.push(`three "${all[i].frame}" shots in a row around line ${all[i].n}: vary the framing`); break }
    let run = 1; for (let i = 1; i < all.length; i++) { run = all[i].frame === all[i - 1].frame && !(all[i].frame === 'wide' && all[i].arrive) ? run + 1 : 1;   /* a wide that arrives somewhere new is the rule, not a repeat */ if (run >= 5) { errors.push(`five "${all[i].frame}" shots in a row around line ${all[i].n}: vary the framing (a wide when we arrive somewhere, a close-up on the shock, an insert of the thing)`); break } }
    if (!all.some((s) => s.frame === 'wide')) errors.push('no "wide" shot in the whole plan: the first shot in each place shows where we are')
  }
  // places: how many, and that they really differ (playbook.md section 5)
  const need = ['action', 'heist', 'adventure', 'horror'].includes(story.genre) ? 1 : (NEED[kind] ?? NEED.comedy)[total > 30 ? 1 : 0], places = story.places ?? []   // a match, a heist, a planet, a haunted house may live in one venue (genre.mjs)
  if (total > 15 && need > 1) {
    const used = new Set(B.map((b) => b.place).filter(Boolean)), looks = new Set(places.filter((p) => used.has(p.name)).map((p) => `${p.build}|${p.theme ?? ''}|${p.look ?? ''}`))
    if (used.size < need) errors.push(`the plan uses ${used.size} place(s); a ${total.toFixed(0)} s ${kind} story needs at least ${need} (a new place every 2-4 lines)`)
    else if (looks.size < need) errors.push(`${used.size} places but only ${looks.size} different build(s): two places built the same way look like one place. Use a different room kind, a kit, or outside (or give one a "look", e.g. "look": "pink bedroom with bunk beds", and build it that way)`)
    // the story must actually move: no place holds more than 60 % of the lines when 2+ are needed
    const count = {}; for (const b of B) if (b.place) count[b.place] = (count[b.place] ?? 0) + 1
    const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0]
    if (top && B.length >= 5 && top[1] / B.length > (story.genre ? ({ comedy: 0.7, heartfelt: 0.85 }[story.genre] ?? 1.01) : 0.7)) errors.push(`${top[1]} of ${B.length} lines happen in "${top[0]}": move more of the story to the other place(s)`)
  }
  // the plan and "places" agree on which line is where
  for (const p of places) for (const i of lineSet(p.lines)) { const b = B[i - 1]; if (b?.place && b.place !== p.name && !places.some((q) => q.name === b.place && lineSet(q.lines).has(i))) notes.push(`line ${i}: "places" says ${p.name}, the beat says ${b.place}`) }
  return { errors, notes }
}

/** After the check pass: does the scene show the shots the plan promised, with the people the plan put in them?
 * shotStarts: seconds where a shot starts; who: { frame: [names in that shot] }; frames: the shot start frames. */
export function checkPlanFilmed(story, beats, shotStarts, who = {}, frames = [], fps = 30) {
  const errors = []
  if (story.plan === false) return errors
  ;(story.beats ?? []).forEach((b, i) => { const planned = Array.isArray(b.shots) ? b.shots : [], bt = beats[i]; if (!planned.length || !bt) return
    const inLine = frames.map((f, k) => ({ f, t: shotStarts[k] })).filter((s) => s.t >= bt.start - 0.02 && s.t < bt.start + bt.dur - 0.02)
    if (inLine.length < planned.length) { errors.push(`PLAN: line ${i + 1} plans ${planned.length} shots but the scene shows ${inLine.length}: cut it with d.cut(${planned.slice(1).map((s) => `'${s.on}'`).join(', ')}) and film each planned shot`); return }
    // the people each planned shot names must really be in it (any filmed shot of the line counts, in order)
    const seen = new Set(inLine.flatMap((s) => who[s.f] ?? []))
    for (const [k, s] of planned.entries()) for (const name of [].concat(s.who ?? [])) if (name && name !== 'thing' && !seen.has(name)) errors.push(`PLAN: line ${i + 1} shot ${k + 1} plans "${name}" in the picture ("${String(s.does).slice(0, 60)}"), but ${name} is never on screen in that line. Show them (d.show + a shot aimed at them), or fix the plan.`) })
  return errors
}
