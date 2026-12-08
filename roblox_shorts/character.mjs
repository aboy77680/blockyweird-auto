// Your own main character, saved once and used in every video (a channel mascot, a brand character).
//   node character.mjs save <name> <look.json> [logo.png]   check and save it (to ~/.config/roblox-shorts/characters/)
//   node character.mjs list                                  the saved characters
//   node character.mjs show <name>                           print one
// look.json: { "preset": "kid", "why": "...", "skin": "#f5d0a9", "body": "normal", "scale": 1,
//   "hair": { "style": "swept", "color": "#231d1c" }, "face": "smirk",
//   "top": { "kind": "hoodie", "color": "#2f7de8", "text": "RB", "ink": "#ffffff" }, "pants": { "kind": "jeans", "color": "#2b2f3c" },
//   "wear": ["cap", ["shades", "#111111"]], "logo": { "size": 1.1, "y": 0.15 } }
// Every field is optional; what you leave out comes from the preset. In story.json: { "name": "max", "character": "max", "why": "..." }.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

export const CHAR_DIR = path.join(os.homedir(), '.config', 'roblox-shorts', 'characters')
export const TOPS = ['tee', 'hoodie', 'zip', 'sweater', 'jacket', 'graphic', 'vest', 'stripes', 'denim', 'letter', 'tank', 'muscle', 'suit', 'school', 'blouse', 'chef', 'uniform', 'labcoat', 'scrubs', 'overalls', 'tracksuit', 'pilot', 'armor', 'spacesuit', 'onesie', 'argyle', 'fairisle', 'furvest']
export const PANTS = ['jeans', 'plain', 'shorts', 'skirt', 'cargo', 'ripped', 'stripe', 'track']
export const BODIES = ['normal', 'boy', 'girl', 'man', 'woman', 'r15', 'r15woman', 'muscle', 'chubby', 'skinny', 'old', 'baby']
const HEX = /^#[0-9a-f]{6}$/i

/** The problems with a look (empty = good). hairStyles / wearNames / faces come from the engine when known. */
export function checkLook(L, { hairStyles, wearNames, faces } = {}) {
  const bad = [], col = (v, what) => { if (v != null && !HEX.test(v)) bad.push(`${what} must be a colour like "#2f7de8"`) }
  col(L.skin, 'skin'); col(L.hair?.color, 'hair.color'); col(L.top?.color, 'top.color'); col(L.top?.ink, 'top.ink'); col(L.pants?.color, 'pants.color')
  if (L.top?.kind && !TOPS.includes(L.top.kind)) bad.push(`top.kind "${L.top.kind}": use ${TOPS.join(', ')}`)
  if (L.pants?.kind && !PANTS.includes(L.pants.kind)) bad.push(`pants.kind "${L.pants.kind}": use ${PANTS.join(', ')}`)
  if (L.body && !BODIES.includes(L.body)) bad.push(`body "${L.body}": use ${BODIES.join(', ')}`)
  if (L.scale != null && !(L.scale >= 0.4 && L.scale <= 1.4)) bad.push('scale is 0.4..1.4 (1 = a grown-up, 0.8 = a kid)')
  if (L.top?.text && String(L.top.text).length > 6) bad.push('top.text is up to 6 letters (a brand logo goes in logo.png)')
  if (hairStyles && L.hair?.style && !hairStyles.includes(L.hair.style)) bad.push(`hair.style "${L.hair.style}": use ${hairStyles.join(', ')}`)
  if (wearNames) for (const w of [].concat(L.wear ?? [])) { const n = Array.isArray(w) ? w[0] : w; if (!wearNames.includes(n)) bad.push(`wear "${n}": use ${wearNames.join(', ')}`) }
  if (faces && L.face && !faces.includes(L.face)) bad.push(`face "${L.face}": use ${faces.join(', ')}`)
  return bad
}

/** A saved character: { look, logo (file path or null) } or null. */
export function loadCharacter(name) {
  const f = path.join(CHAR_DIR, `${name}.json`); if (!fs.existsSync(f)) return null
  const look = JSON.parse(fs.readFileSync(f, 'utf8')), logo = path.join(CHAR_DIR, `${name}.logo.png`)
  return { look, logo: fs.existsSync(logo) ? logo : null }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('character.mjs')) {
  const [cmd, name, file, logo] = process.argv.slice(2)
  if (cmd === 'save' && name && file) {
    if (!/^[a-z0-9-]+$/i.test(name)) { console.error('name: letters, numbers and dashes only'); process.exit(1) }
    const look = JSON.parse(fs.readFileSync(file, 'utf8'))
    const faces = Object.keys(JSON.parse(fs.readFileSync(new URL('./faces/pack.json', import.meta.url), 'utf8').replace(/^﻿/, '')).faces ?? {}).concat(['shock', 'sweat', 'tear', 'shine', 'mad', 'cool', 'love', 'grin', 'smile', 'oh'])
    const bad = checkLook(look, { faces }); if (bad.length) { console.error('Fix these, then save again:\n  ' + bad.join('\n  ')); process.exit(1) }
    fs.mkdirSync(CHAR_DIR, { recursive: true }); fs.writeFileSync(path.join(CHAR_DIR, `${name}.json`), JSON.stringify(look, null, 1))
    if (logo) { if (!/\.png$/i.test(logo)) { console.error('the logo must be a .png (transparent background is best)'); process.exit(1) } fs.copyFileSync(logo, path.join(CHAR_DIR, `${name}.logo.png`)) }
    console.log(`saved "${name}"${logo ? ' with its logo' : ''}. Use it in story.json: { "name": "${name}", "character": "${name}", "why": "..." }. Check it: node render.mjs stills (it is in every shot it is cast in).`)
  } else if (cmd === 'list') { const all = fs.existsSync(CHAR_DIR) ? fs.readdirSync(CHAR_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : []; console.log(all.length ? all.join('\n') : 'no saved characters yet') }
  else if (cmd === 'show' && name) { const c = loadCharacter(name); console.log(c ? JSON.stringify(c, null, 1) : `no character "${name}"`) }
  else { console.log('node character.mjs save <name> <look.json> [logo.png] | list | show <name>'); process.exit(cmd ? 1 : 0) }
}
