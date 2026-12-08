// Genre profiles (v3.8): the pacing and the checks follow the story's genre (story.json "genre"), not comedy for all.
// Measured comedy numbers come from the reference shorts (research/directing-*.md); the other genres were set from the
// battle test (5 fresh agents: horror, sports, space, heist, pet) where comedy pacing fought the genre.
//   shot      seconds per shot the planner aims for (a line of `dur` s wants about dur / shot shots)
//   faceHold  seconds a face may hold on screen before the "frozen face" note (dread and grief hold longer)
//   onePlace  the most of the lines one place may hold (a match, a heist, a planet live in one venue)
//   ending    "question": end on a comment question; "any": a question or a warm last image is fine
//   wps       the slowest narration (words a second) before the pace note
export const GENRES = {
  comedy: { shot: 1.1, faceHold: 2.0, onePlace: 0.7, ending: 'question', wps: 3.2,
    premise: 'one rule or trait taken literally + its ironic reversal, sayable in 3 s',
    beats: 'hook (over the signature action) -> setup -> escalation x3, each bigger -> reversal -> payoff -> callback gag -> comment question' },
  horror: { shot: 2.0, faceHold: 4.5, onePlace: 1.0, ending: 'any', wps: 2.3,
    premise: 'a threat felt before it is seen; the reveal flips it; a last sting says it is not over',
    beats: 'calm -> first sign (a sound, eyes, a shadow) -> it comes closer -> investigation (held, slow) -> scare (a sudden cut) -> release (it was nothing) -> sting (it was something)' },
  heartfelt: { shot: 2.0, faceHold: 4.5, onePlace: 0.85, ending: 'any', wps: 2.3,
    premise: 'a bond, a loss or a fear, a return; the emotion carried by one object between them',
    beats: 'the bond (warm) -> the loss or the low point (quiet, held) -> waiting or searching -> the return -> the warm image (callback to the object)' },
  action: { shot: 0.9, faceHold: 2.0, onePlace: 1.0, ending: 'question', wps: 3.2,
    premise: 'an underdog, a stake, one big play that goes a way nobody expected',
    beats: 'stakes -> underdog -> setback -> the big play (one held wide that shows the whole move) -> the result -> twist' },
  adventure: { shot: 1.3, faceHold: 3.0, onePlace: 1.0, ending: 'question', wps: 2.8,
    premise: 'a strange world with one rule; the hero bends it; it bends back',
    beats: 'arrival (a wide of the world) -> the want -> obstacle or creature x3 -> the discovery -> twist' },
  heist: { shot: 1.4, faceHold: 3.0, onePlace: 1.0, ending: 'question', wps: 2.8,
    premise: 'a plan with one rule; the rule nearly fails; the twist steals the steal',
    beats: 'the target -> the crew and the guard (who sees what) -> the grab -> the near miss (held, the guard closes in) -> the escape -> twist' },
}
// the older story "kind" values map onto a genre
const KIND_TO_GENRE = { comedy: 'comedy', school: 'comedy', town: 'comedy', chant: 'comedy', own: 'comedy', scary: 'horror' }
export function genreOf(story = {}) { const g = story.genre ?? KIND_TO_GENRE[story.kind] ?? 'comedy'; return { name: GENRES[g] ? g : 'comedy', ...(GENRES[g] ?? GENRES.comedy) } }
