// Ready-made characters for family-comedy stories (the recurring cast of the most-viewed shorts in this look: a silent
// giant dad, mom, a baby sibling, a bald principal, a bully, a Karen, robbers, cops…). cast('gorilla dad') returns the
// options for Classic(); a seed varies skin, colours and small details, so two "robbers" never look identical.
//   const dad = Classic(cast('gorilla dad', { name: 'dad', seed: 4 }))
// overrides: any Classic option (name, scale, skin, top, pants, hair, body, wear, face).

const pick = (r, a) => a[Math.floor(r() * a.length) % a.length]
const rng = (seed) => { let s = (seed || 1) * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
const SKIN = ['#f5d0a9', '#f2c9a1', '#f6d7b8', '#efc49c', '#f3cba6', '#eabf96']   // the OG channel's classic pale peach (measured 2026-11-22); give "skin" on a cast entry for any other tone
const HAIRC = ['#231d1c', '#3a2620', '#5b4636', '#b5651d', '#e9d18a', '#1f1c20']

const P = {
  // the family
  'kid': (r) => ({ scale: 0.8, top: { kind: 'hoodie', color: pick(r, ['#1c1c22', '#2f7de8', '#2e9c6a', '#c40808']) }, pants: { kind: 'jeans' }, hair: { style: pick(r, ['emo', 'swept', 'emo']), color: pick(r, HAIRC) } }),
  'brother': (r) => ({ scale: 0.85, top: { kind: pick(r, ['hoodie', 'tee', 'zip']), color: pick(r, ['#2f7de8', '#e2574c', '#7d5bd6']) }, pants: { kind: 'jeans' }, hair: { style: pick(r, ['emo', 'swept', 'slick']), color: pick(r, HAIRC) } }),
  'sister': (r) => ({ scale: 0.8, top: { kind: pick(r, ['tee', 'blouse', 'zip']), color: pick(r, ['#ff5fb0', '#f2b233', '#19b6a6']) }, pants: { kind: pick(r, ['skirt', 'jeans']), color: '#2b2f3c' }, hair: { style: pick(r, ['pigtails', 'ponytail', 'long']), color: pick(r, HAIRC) }, wear: [['bow', '#ff5fb0']] }),
  'baby sister': (r) => ({ body: 'baby', scale: 0.45, top: { kind: 'tee', color: '#ffb3d1' }, pants: { kind: 'shorts', color: '#ff7fb0' }, hair: { style: 'pigtails', color: pick(r, ['#e8c070', '#5b4636', '#231d1c']) }, wear: [['bow', '#ff5fb0'], 'pacifier'], face: 'cute' }),
  'baby brother': (r) => ({ body: 'baby', scale: 0.45, top: { kind: 'tee', color: '#9ad4ff' }, pants: { kind: 'shorts', color: '#3d6fd6' }, hair: { style: 'buzz', color: pick(r, HAIRC) }, wear: ['pacifier'], face: 'cute' }),
  'gorilla dad': (r) => ({ body: 'muscle', scale: 1.18, top: { kind: pick(r, ['tank', 'tank', 'muscle']), color: '#1c1c22' }, pants: { kind: 'plain', color: '#2b2f3c' }, hair: { style: pick(r, ['buzz', 'slick']), color: '#1f1c20' }, wear: [], face: 'cool' }),
  'dad': (r) => ({ top: { kind: pick(r, ['tee', 'zip', 'sweater']), color: pick(r, ['#2f5fa8', '#a8404c', '#5a5d63', '#1c1c22']) }, pants: { kind: 'jeans' }, hair: { style: pick(r, ['swept', 'slick']), color: pick(r, HAIRC) }, wear: r() < 0.4 ? ['moustache'] : [] }),
  'mom': (r) => ({ top: { kind: pick(r, ['blouse', 'sweater', 'zip']), color: pick(r, ['#f06aa8', '#7fd1c7', '#f2b233', '#b06bff']), inner: '#ffffff' }, pants: { kind: pick(r, ['jeans', 'skirt']), color: '#2b2f3c' }, hair: { style: pick(r, ['long', 'bob', 'bun', 'ponytail']), color: pick(r, HAIRC) } }),
  'grandma': (r) => ({ body: 'old', scale: 0.92, top: { kind: 'sweater', color: pick(r, ['#b06bff', '#7fd1c7', '#e2574c']), inner: '#ffffff' }, pants: { kind: 'skirt', color: '#5a5d63' }, hair: { style: 'bun', color: '#d8d8dc' }, wear: ['nerd', 'cane'] }),
  'grandpa': (r) => ({ body: 'old', scale: 0.95, top: { kind: 'sweater', color: pick(r, ['#8a5a2c', '#2f5aa8', '#5a5d63']), inner: '#d8d8dc' }, pants: { kind: 'plain', color: '#3a3340' }, hair: { style: 'bald' }, wear: [['moustache', '#e8e8ea'], 'nerd', 'cane'] }),
  // school
  'bald principal': (r) => ({ body: 'chubby', scale: 1.08, top: { kind: 'suit', color: pick(r, ['#5a5d63', '#2b2f3c', '#3a3340']), tie: pick(r, ['#d8322c', '#2f5aa8']) }, pants: { kind: 'plain', color: '#2b2f3c' }, hair: { style: 'bald' }, wear: ['nerd'] }),
  'teacher': (r) => ({ top: { kind: pick(r, ['sweater', 'blouse', 'suit']), color: pick(r, ['#2e9c6a', '#8a5a2c', '#2f5aa8']), inner: '#ffffff' }, pants: { kind: 'plain', color: '#3a3340' }, hair: { style: pick(r, ['slick', 'bald', 'bob']), color: pick(r, HAIRC) }, wear: ['nerd'] }),
  'bully': (r) => ({ body: pick(r, ['chubby', 'muscle']), scale: 0.95, top: { kind: pick(r, ['tank', 'letter', 'jacket']), color: pick(r, ['#c40808', '#1c1c22', '#f07a1a']), text: 'B', print: 'none' }, pants: { kind: 'jeans' }, hair: { style: pick(r, ['buzz', 'spiky', 'mohawk']), color: pick(r, HAIRC) }, face: 'smirk' }),
  'nerd': (r) => ({ body: 'skinny', scale: 0.82, top: { kind: 'school', color: '#1c2a4a', tie: '#c40808' }, pants: { kind: 'plain', color: '#2b2f3c' }, hair: { style: 'slick', color: pick(r, HAIRC) }, wear: ['nerd', 'backpack'] }),
  'lunch lady': (r) => ({ body: 'chubby', top: { kind: 'chef', color: '#f6f6f6', tie: '#2e9c6a' }, pants: { kind: 'plain', color: '#3a3340' }, hair: { style: 'bun', color: pick(r, HAIRC) } }),
  'janitor': (r) => ({ top: { kind: 'overalls', color: '#5a5f6a', inner: '#8a8f99' }, pants: { kind: 'plain', color: '#5a5f6a' }, hair: { style: 'buzz', color: pick(r, HAIRC) }, wear: [['cap', '#2f5aa8'], 'moustache'] }),
  // town
  'karen': (r) => ({ top: { kind: 'blouse', color: pick(r, ['#7fd1c7', '#f2b233', '#ff9ec7']) }, pants: { kind: 'plain', color: '#f4f4f4' }, hair: { style: 'bob', color: '#e9d18a' }, wear: ['shades', 'bag'], face: 'mad' }),
  'robber': (r) => ({ top: { kind: 'stripes', color: '#1c1c22', inner: '#f4f4f4' }, pants: { kind: 'plain', color: '#1c1c22' }, hair: { style: 'none' }, wear: [['beanie', '#1c1c22'], 'robbermask'], face: 'smirk' }),
  'cop': (r) => ({ top: { kind: 'uniform', color: '#1c2a4a' }, pants: { kind: 'plain', color: '#1c2a4a' }, hair: { style: 'buzz', color: pick(r, HAIRC) }, wear: [['pilotcap', '#1c2a4a', '#e2b53a'], 'shades'] }),
  'scientist': (r) => ({ body: 'skinny', top: { kind: 'labcoat', color: '#f4f6f8', inner: '#cfe3ff' }, pants: { kind: 'plain', color: '#3a3340' }, hair: { style: pick(r, ['afro', 'curly']), color: '#e8e8ea' }, wear: ['goggles'] }),
  'doctor': (r) => ({ top: { kind: pick(r, ['scrubs', 'labcoat']), color: pick(r, ['#19b6a6', '#f4f6f8']) }, pants: { kind: 'plain', color: '#19b6a6' }, hair: { style: pick(r, ['slick', 'bun']), color: pick(r, HAIRC) } }),
  'chef': (r) => ({ body: 'chubby', top: { kind: 'chef', color: '#f6f6f6', tie: '#d8322c' }, pants: { kind: 'stripe', color: '#22242c' }, hair: { style: 'none' }, wear: ['chefhat', 'moustache'] }),
  'pilot': (r) => ({ top: { kind: 'pilot', color: '#f6f6f6' }, pants: { kind: 'plain', color: '#1c2233' }, hair: { style: 'slick', color: pick(r, HAIRC) }, wear: ['pilotcap'] }),
  'bodybuilder': (r) => ({ body: 'muscle', scale: 1.15, top: { kind: 'muscle' }, pants: { kind: 'shorts', color: pick(r, ['#c40808', '#2f5aa8']) }, hair: { style: pick(r, ['buzz', 'slick', 'mohawk']), color: pick(r, HAIRC) } }),
  'rich guy': (r) => ({ top: { kind: 'suit', color: pick(r, ['#1c1c22', '#5a3a8a']), tie: '#f2c230' }, pants: { kind: 'plain', color: '#1c1c22' }, hair: { style: 'slick', color: pick(r, HAIRC) }, wear: ['shades', ['necklace', '#f2c230']] }),
  // townspeople (the dressed look of the top "In this town" stories)
  'ghost kid': (r) => ({ skin: '#b9bcc0', top: { kind: 'hoodie', color: '#1c1c22' }, pants: { kind: 'plain', color: '#1c1c22' }, hair: { style: pick(r, ['emo', 'messy']), color: '#2a2a30' }, wear: [['cap', '#1c1c22']], face: 'neutral' }),
  'farmer': (r) => ({ top: { kind: 'overalls', color: pick(r, ['#3d6fd6', '#2f5aa8']), inner: pick(r, ['#c8392f', '#e2574c']) }, pants: { kind: 'jeans' }, hair: { style: pick(r, ['messy', 'buzz']), color: pick(r, HAIRC) }, wear: ['strawhat'] }),
  'old lady': (r) => ({ body: 'old', scale: 0.92, top: { kind: 'argyle', color: pick(r, ['#9aa0a8', '#c9a0d8', '#7fa8c9']), inner: pick(r, ['#5a5d63', '#8a5a9a']) }, pants: { kind: 'skirt', color: '#3a3340' }, hair: { style: 'bun', color: '#e2e2e6' }, wear: ['glasses'] }),
  'old man': (r) => ({ body: 'old', scale: 0.95, top: { kind: 'argyle', color: pick(r, ['#8a5a2c', '#5a6a8a']), inner: '#3a3340' }, pants: { kind: 'plain', color: '#4a4540' }, hair: { style: 'bald' }, wear: [['fedora', '#4a4540'], 'glasses'] }),
  'coach': (r) => ({ body: pick(r, ['chubby', 'normal']), top: { kind: 'zip', color: pick(r, ['#c8392f', '#2f5aa8']), inner: '#ffffff' }, pants: { kind: 'stripe', color: '#22242c' }, hair: { style: 'buzz', color: pick(r, HAIRC) }, wear: [['cap', '#c8392f'], 'moustache', 'nametag'] }),
  'mailman': (r) => ({ top: { kind: 'uniform', color: '#2f5aa8' }, pants: { kind: 'plain', color: '#22305a' }, hair: { style: 'swept', color: pick(r, HAIRC) }, wear: [['cap', '#2f5aa8'], 'bag'] }),
  'nurse': (r) => ({ top: { kind: 'scrubs', color: pick(r, ['#ff9ec7', '#7fd1c7']) }, pants: { kind: 'plain', color: '#7fd1c7' }, hair: { style: pick(r, ['bun', 'ponytail']), color: pick(r, HAIRC) }, wear: ['nametag'] }),
  'businessman': (r) => ({ top: { kind: 'suit', color: pick(r, ['#2b2f3c', '#3a4a6a']), tie: pick(r, ['#c8392f', '#2f5aa8', '#f2c230']) }, pants: { kind: 'plain', color: '#22242c' }, hair: { style: 'slick', color: pick(r, HAIRC) }, wear: [['bag', '#4a3020']] }),
  'skater': (r) => ({ scale: 0.88, top: { kind: pick(r, ['plaid', 'tee']), color: pick(r, ['#c8392f', '#2e9c6a', '#1c1c22']), inner: '#1c1c22' }, pants: { kind: 'shorts', color: '#5a5f6a' }, hair: { style: pick(r, ['emo', 'spiky']), color: pick(r, HAIRC) }, wear: [['beanie', pick(r, ['#1c1c22', '#c8392f'])]] }),
  'goth': (r) => ({ skin: pick(r, ['#e8d8d0', '#d9c4b8']), top: { kind: 'jacket', color: '#1c1c22', print: 'none' }, pants: { kind: 'plain', color: '#1c1c22' }, hair: { style: pick(r, ['emo', 'bob']), color: '#1a1a1e' }, wear: ['headphones'] }),
  'gamer': (r) => ({ body: pick(r, ['normal', 'chubby']), scale: 0.86, top: { kind: 'hoodie', color: pick(r, ['#7d5bd6', '#19b6a6', '#1c1c22']) }, pants: { kind: 'jeans' }, hair: { style: 'messy', color: pick(r, HAIRC) }, wear: ['headphones', 'glasses'] }),
  'cheerleader': (r) => ({ scale: 0.85, top: { kind: 'letter', color: pick(r, ['#c8392f', '#2f5aa8']), text: pick(r, ['A', 'W', 'S']) }, pants: { kind: 'skirt', color: '#f4f4f4' }, hair: { style: 'ponytail', color: pick(r, HAIRC) }, wear: [['bow', '#f4f4f4']] }),
  'runner': (r) => ({ body: 'skinny', top: { kind: 'tank', color: pick(r, ['#c8392f', '#f2c230', '#2f5aa8']) }, pants: { kind: 'shorts', color: '#22242c' }, hair: { style: pick(r, ['buzz', 'ponytail']), color: pick(r, HAIRC) }, wear: ['headband'] }),
  // Gen Z / Gen Alpha (the dressed, textured avatars of the top stories)
  'cozy girl': (r) => ({ scale: 0.86, top: { kind: 'fairisle', color: pick(r, ['#8a6a4e', '#c9b49a', '#6a7a8a']), inner: pick(r, ['#3a2a20', '#f1e8d8']) }, pants: { kind: 'ripped', color: '#3e5a8a', shoes: 'sneakers' }, hair: { style: 'fluffy', color: pick(r, ['#5a3a26', '#2a1e1a', '#8a5a3a']) }, freckles: true, lashes: true }),
  'cozy boy': (r) => ({ scale: 0.88, top: { kind: 'fairisle', color: pick(r, ['#2f4a6a', '#5a3a2a']), inner: '#f1e8d8' }, pants: { kind: 'ripped', color: '#4a6a9a', shoes: 'sneakers' }, hair: { style: 'curlymop', color: pick(r, ['#2a1e1a', '#5a3a26']) }, freckles: r() < 0.5 }),
  'track kid': (r) => { const c = pick(r, ['#b8282c', '#1c2a5a', '#1c1c22', '#2e7d4a']); return { scale: 0.86, top: { kind: 'tracksuit', color: c, long: true }, pants: { kind: 'track', color: c, shoes: 'sneakers' }, hair: { style: pick(r, ['curlymop', 'wolf']), color: pick(r, ['#1f1a18', '#e8c070']) } } },
  'drip teen': (r) => ({ top: { kind: 'tracksuit', color: '#1c1c22', long: true }, pants: { kind: 'track', color: '#1c1c22', shoes: 'sneakers' }, hair: { style: 'manbun', color: pick(r, ['#1f1a18', '#3a2a20']) }, wear: ['shades', ['necklace', '#e6e6ea']] }),
  'e-boy': (r) => ({ skin: pick(r, ['#f0d2bc', '#d9b090']), top: { kind: 'graphic', color: '#1c1c22', text: pick(r, ['', '404', 'NO']) }, pants: { kind: 'cargo', color: '#2b2f3c', shoes: 'sneakers' }, hair: { style: 'wolf', color: pick(r, ['#1a1a1e', '#3a2a20']) }, wear: [['necklace', '#e6e6ea'], 'headphones'] }),
  'e-girl': (r) => ({ scale: 0.86, top: { kind: 'graphic', color: pick(r, ['#1c1c22', '#ff7fb0']), text: pick(r, ['', '<3']), ink: '#ffffff' }, pants: { kind: pick(r, ['skirt', 'cargo']), color: '#1c1c22', shoes: 'sneakers' }, hair: { style: pick(r, ['pigtails', 'fluffy']), color: pick(r, ['#1a1a1e', '#ff8fc8', '#f2f2f2']) }, lashes: true, wear: ['headphones'] }),
  'gen alpha kid': (r) => ({ scale: 0.74, top: { kind: 'graphic', color: pick(r, ['#2f7de8', '#f2b233', '#7d5bd6', '#19b6a6']), text: pick(r, ['GG', 'W', 'SKIBI', '']) }, pants: { kind: 'cargo', color: pick(r, ['#5a5f6a', '#2b2f3c']), shoes: 'sneakers' }, hair: { style: pick(r, ['fluffy', 'curlymop', 'spiky']), color: pick(r, ['#2a1e1a', '#e8c070', '#5a3a26']) }, wear: ['headphones'] }),
  'flannel dad': (r) => ({ top: { kind: 'plaid', color: pick(r, ['#a8282c', '#2f5a3a', '#3a4a8a']), inner: '#1c1c22' }, pants: { kind: 'jeans' }, hair: { style: 'wolf', color: pick(r, ['#3a2a20', '#5a3a26']) }, stubble: true, wear: ['glasses'] }),
  'straw hat kid': (r) => ({ scale: 0.86, top: { kind: 'plaid', color: pick(r, ['#2f4a8a', '#8a2f2f']), inner: '#d8c8a8' }, pants: { kind: 'jeans', shoes: 'sneakers' }, hair: { style: 'messy', color: '#1f1a18' }, wear: ['strawhat'] }),
  // costumes, onesies, uniforms and outerwear (the Avatar RBX catalogue's range), drawn in our own look; full size
  // (adults) unless the story gives a scale: cast('cat kid', { name: 'mia', scale: 0.8 }) for a child
  'cat kid': (r) => { const c = pick(r, ['#f2a33a', '#8d93a3', '#16161c', '#f4f1e8']); return { top: { kind: 'onesie', color: c, inner: '#f4e9d8' }, pants: { kind: 'plain', color: c }, hair: { style: 'none' }, wear: [['animalhood', 'cat', c, '#ffb7d0'], ['tail', 'cat', c, '#f4e9d8']], face: 'cute' } },
  'fox kid': (r) => ({ top: { kind: 'onesie', color: '#e8742c', inner: '#f4e9d8' }, pants: { kind: 'plain', color: '#e8742c' }, hair: { style: 'none' }, wear: [['animalhood', 'fox', '#e8742c', '#f4e9d8'], ['tail', 'fox', '#e8742c', '#f4f4f4']] }),
  'shark kid': (r) => ({ top: { kind: 'onesie', color: '#5a8ab8', inner: '#f4f4f4' }, pants: { kind: 'plain', color: '#5a8ab8' }, hair: { style: 'none' }, wear: [['animalhood', 'shark', '#5a8ab8', '#f4f4f4'], ['tail', 'shark', '#5a8ab8']] }),
  'dino kid': (r) => { const c = pick(r, ['#4fae44', '#2e9c6a', '#7d5bd6']); return { top: { kind: 'onesie', color: c, inner: '#f2d23a' }, pants: { kind: 'plain', color: c }, hair: { style: 'none' }, wear: [['animalhood', 'dino', c, '#f2a33a'], ['tail', 'dino', c]] } },
  'panda kid': (r) => ({ top: { kind: 'onesie', color: '#16161c', inner: '#f4f4f4' }, pants: { kind: 'plain', color: '#16161c' }, hair: { style: 'none' }, wear: [['animalhood', 'panda', '#f4f4f4', '#16161c'], ['tail', 'panda', '#16161c']] }),
  'bear kid': (r) => ({ top: { kind: 'onesie', color: '#8a5a2c', inner: '#e8c8a0' }, pants: { kind: 'plain', color: '#8a5a2c' }, hair: { style: 'none' }, wear: [['animalhood', 'bear', '#8a5a2c', '#e8c8a0'], ['tail', 'bear', '#8a5a2c']] }),
  'bunny kid': (r) => ({ top: { kind: 'onesie', color: '#f4f1e8', inner: '#ffd6e6' }, pants: { kind: 'plain', color: '#f4f1e8' }, hair: { style: 'none' }, wear: [['animalhood', 'bunny', '#f4f1e8', '#ffb7d0'], ['tail', 'bunny', '#f4f4f4']] }),
  'cow kid': (r) => ({ top: { kind: 'onesie', color: '#f4f4f4', inner: '#ffd6e6', pattern: 'spots' }, pants: { kind: 'plain', color: '#f4f4f4' }, hair: { style: 'none' }, wear: [['animalhood', 'cow', '#f4f4f4', '#ffd6e6']] }),
  'penguin kid': (r) => ({ top: { kind: 'onesie', color: '#1c1c22', inner: '#f4f4f4' }, pants: { kind: 'plain', color: '#1c1c22' }, hair: { style: 'none' }, wear: [['animalhood', 'penguin', '#1c1c22', '#f4f4f4']] }),
  'tiger kid': (r) => ({ top: { kind: 'onesie', color: '#f28a2c', inner: '#f4e9d8', pattern: 'stripes', stripe: '#1c1c22' }, pants: { kind: 'plain', color: '#f28a2c' }, hair: { style: 'none' }, wear: [['animalhood', 'cat', '#f28a2c', '#f4e9d8'], ['tail', 'cat', '#f28a2c', '#1c1c22']] }),
  'ninja': (r) => { const c = pick(r, ['#1c1c22', '#2f3a6a', '#8a1c24']); return { top: { kind: 'gi', color: c, belt: '#c8392f' }, pants: { kind: 'plain', color: c }, hair: { style: pick(r, ['spiky', 'emo']), color: '#1f1c20' }, wear: [['ninjamask', c], ['headband', '#c8392f']], face: 'determined' } },
  'karate kid': (r) => ({ top: { kind: 'gi', color: '#f4f4f4', belt: pick(r, ['#16161c', '#c8392f', '#f2a33a', '#2f7de8']) }, pants: { kind: 'plain', color: '#f4f4f4' }, hair: { style: pick(r, ['buzz', 'spiky', 'ponytail']), color: pick(r, HAIRC) }, wear: [['headband', '#c8392f']], face: 'determined' }),
  'knight': (r) => ({ body: 'muscle', top: { kind: 'armor', color: '#9aa0a8', inner: pick(r, ['#c8392f', '#2f5aa8', '#f2c230']) }, pants: { kind: 'plain', color: '#7a8088' }, hair: { style: 'none' }, wear: [['knighthelm', '#b8bec6', pick(r, ['#c8392f', '#2f5aa8'])], ['cape', pick(r, ['#c8392f', '#2f5aa8'])], ['sword']] }),
  'viking': (r) => ({ body: 'muscle', scale: 1.08, top: { kind: 'furvest', color: '#6b4a34', inner: '#5a6a4a' }, pants: { kind: 'plain', color: '#4a4036' }, hair: { style: 'long', color: pick(r, ['#c9762c', '#e8c070', '#5a3a26']) }, wear: [['vikinghelm'], ['beard', pick(r, ['#c9762c', '#e8c070'])]] }),
  'astronaut': (r) => ({ top: { kind: 'spacesuit', color: '#f4f4f4', accent: pick(r, ['#2f5aa8', '#c8392f']) }, pants: { kind: 'plain', color: '#e8e8ea' }, hair: { style: 'buzz', color: pick(r, HAIRC) }, wear: [['spacehelmet'], ['backpack', '#f4f4f4', '#9aa3ad']] }),
  'pirate': (r) => ({ top: { kind: 'trench', color: pick(r, ['#8a1c24', '#2f3a6a', '#1c1c22']), inner: '#f4f1e8' }, pants: { kind: 'plain', color: '#3a3340' }, hair: { style: 'long', color: pick(r, HAIRC) }, wear: [['tricorn'], ['eyepatch'], ['sword']], face: 'smirk' }),
  'firefighter': (r) => ({ top: { kind: 'firecoat', color: '#c9a46a' }, pants: { kind: 'plain', color: '#c9a46a' }, hair: { style: 'buzz', color: pick(r, HAIRC) }, wear: [['firehelmet', '#c8392f']] }),
  'mechanic': (r) => ({ top: { kind: 'overalls', color: '#2f5aa8', inner: '#9aa3ad' }, pants: { kind: 'plain', color: '#2f5aa8' }, hair: { style: 'messy', color: pick(r, HAIRC) }, wear: [['cap', '#c8392f'], ['hammer']] }),
  'football player': (r) => { const c = pick(r, ['#c8392f', '#2f5aa8', '#2e9c6a', '#f2c230']); return { top: { kind: 'letter', color: c, text: String(2 + Math.floor(r() * 22)), print: 'none' }, pants: { kind: 'shorts', color: '#f4f4f4', shoes: 'sneakers' }, hair: { style: pick(r, ['buzz', 'spiky', 'swept']), color: pick(r, HAIRC) } } },
  'tennis player': (r) => ({ top: { kind: 'polo', color: '#f4f4f4', inner: '#f4f4f4', accent: '#2e9c6a' }, pants: { kind: pick(r, ['skirt', 'shorts']), color: '#f4f4f4', shoes: 'sneakers' }, hair: { style: pick(r, ['ponytail', 'swept']), color: pick(r, HAIRC) }, wear: [['visor', '#f4f4f4']] }),
  'ballerina': (r) => ({ top: { kind: 'leotard', color: '#ff9ec7' }, pants: { kind: 'plain', color: '#ffd6e6' }, hair: { style: 'bun', color: pick(r, HAIRC) }, wear: [['tutu', '#ff9ec7']] }),
  'school kid': (r) => ({ scale: 0.82, top: { kind: 'school', color: pick(r, ['#1c2a4a', '#3a2a5a', '#2e4a3a']), tie: '#c8392f' }, pants: { kind: pick(r, ['plain', 'skirt']), color: '#3a3d42', shoes: '#22242c' }, hair: { style: pick(r, ['swept', 'bob', 'ponytail', 'slick']), color: pick(r, HAIRC) }, wear: [['backpack', pick(r, ['#c8392f', '#2f7de8', '#f2c230'])]] }),
  'steampunk': (r) => ({ top: { kind: 'suit', color: '#6b4a34', inner: '#f4f1e8', tie: '#c9a23a' }, pants: { kind: 'plain', color: '#3a3340' }, hair: { style: 'slick', color: pick(r, HAIRC) }, wear: [['tophat', '#3a2a20', '#16161c'], ['goggles', '#c9a23a', '#f2a33a', 0.2]] }),   // brass goggles on the hat band
  'goth girl': (r) => ({ top: { kind: 'corset', color: '#16161c', inner: '#16161c', accent: '#8a1c24' }, pants: { kind: 'skirt', color: '#16161c', shoes: '#16161c' }, hair: { style: pick(r, ['long', 'bob']), color: '#16161c' }, wear: [['necklace', '#9aa0a8']] }),
  'y2k girl': (r) => ({ top: { kind: 'tee', color: pick(r, ['#ff9ec7', '#bfe3ff', '#e8b8ff']), print: 'stars', crop: true }, pants: { kind: 'cargo', color: pick(r, ['#bfe3ff', '#f4f4f4']), shoes: 'sneakers' }, hair: { style: pick(r, ['pigtails', 'fluffy']), color: pick(r, ['#e9d18a', '#ff9ec7', '#16161c']) }, wear: [['shades', '#ff5fb0'], ['clips']] }),
  'techwear': (r) => ({ top: { kind: 'techwear', color: '#1c1c22', accent: pick(r, ['#d8322c', '#2f7de8', '#2e9c6a']) }, pants: { kind: 'cargo', color: '#22242c', shoes: '#16161c' }, hair: { style: pick(r, ['wolf', 'emo']), color: '#16161c' }, wear: [['bag', '#2a2c30']] }),
  'puffer kid': (r) => { const c = pick(r, ['#f2c230', '#c8392f', '#2f7de8', '#1c1c22', '#2e9c6a']); return { top: { kind: 'puffer', color: c }, pants: { kind: 'jeans' }, hair: { style: pick(r, ['curlymop', 'swept', 'bob']), color: pick(r, HAIRC) }, wear: [['beanie', pick(r, ['#f4f4f4', '#1c1c22', '#c8392f'])]] } },
  'windbreaker': (r) => ({ top: { kind: 'windbreaker', color: pick(r, ['#2f3a6a', '#7d5bd6', '#2e9c6a']), inner: pick(r, ['#f4f4f4', '#ff9ec7']), accent: pick(r, ['#f2c230', '#19b6a6']) }, pants: { kind: 'track', color: '#22242c', shoes: 'sneakers' }, hair: { style: pick(r, ['swept', 'messy', 'ponytail']), color: pick(r, HAIRC) } }),
  'bomber': (r) => ({ top: { kind: 'bomber', color: pick(r, ['#3a4a2a', '#1c1c22', '#8a1c24']) }, pants: { kind: 'jeans' }, hair: { style: pick(r, ['slick', 'swept', 'buzz']), color: pick(r, HAIRC) }, wear: [['shades']] }),
  'trench coat': (r) => ({ top: { kind: 'trench', color: '#c9a46a', inner: '#f4f1e8' }, pants: { kind: 'plain', color: '#3a3340' }, hair: { style: pick(r, ['slick', 'bob', 'swept']), color: pick(r, HAIRC) }, wear: [['fedora', '#5a4a3a']] }),
  'christmas kid': (r) => ({ scale: 0.82, top: { kind: 'xmas', color: pick(r, ['#c8392f', '#2e7a3a']), accent: pick(r, ['#2e9c6a', '#c8392f']) }, pants: { kind: 'jeans' }, hair: { style: pick(r, ['swept', 'curlymop', 'pigtails']), color: pick(r, HAIRC) }, wear: [['beanie', '#c8392f']] }),
  'alien': (r) => ({ skin: pick(r, ['#7fbf6a', '#6fc7e8', '#b06bff']), top: { kind: 'uniform', color: '#5a5d63' }, pants: { kind: 'plain', color: '#5a5d63' }, hair: { style: 'none' }, wear: ['antlers'] }),
}

// Every video gets its own cast. Many people use this skill, and a preset that always came out the same made every
// video's "kid" or "mom" the same person. So the seed mixes the preset, the character's own name and the video's seed
// (story.json "seed", else made from its title and first line), and everyday presets get restyled from wide pools:
// top kind and colour, hair style (within the preset's own short-hair or long-hair set), pants, a small accessory.
// Uniform presets (cop, doctor, chef, robber...) keep their uniform and only vary the person. Same video, same name:
// the same character in every scene. Anything given in overrides always wins.
const EVERYDAY = new Set(['kid', 'brother', 'sister', 'dad', 'mom', 'teacher', 'bully', 'coach', 'skater', 'gamer', 'cozy girl', 'cozy boy', 'track kid', 'drip teen', 'e-boy', 'e-girl', 'gen alpha kid', 'flannel dad', 'straw hat kid', 'runner', 'karen', 'businessman', 'rich guy', 'goth', 'grandma', 'grandpa', 'old lady', 'old man'])
const TOPS = ['tee', 'tee', 'hoodie', 'hoodie', 'zip', 'sweater', 'jacket', 'graphic', 'vest', 'stripes', 'denim', 'letter']
const CLOTHES = ['#d8322c', '#e2574c', '#f07a1a', '#f2b233', '#f2d23a', '#7cc242', '#2e9c6a', '#19b6a6', '#3ab0e8', '#2f7de8', '#2f5aa8', '#1c2a5a', '#7d5bd6', '#b06bff', '#ff5fb0', '#ff9ec7', '#f4f4f4', '#9aa0a8', '#5a5d63', '#1c1c22', '#8a5a2c', '#c9a878', '#a8282c', '#2f5a3a']
const LEGS_ = ['#2b2f3c', '#1c1c22', '#3e5a8a', '#4a6a9a', '#5a5f6a', '#6b4a34', '#c9b49a', '#f4f4f4', '#22305a']
const LONG = ['long', 'bob', 'bun', 'ponytail', 'pigtails', 'fluffy'], SHORT = ['swept', 'messy', 'slick', 'spiky', 'emo', 'wolf', 'curlymop', 'curly', 'afro', 'buzz', 'manbun', 'mohawk']
const EXTRA = [['cap'], ['beanie'], ['glasses'], ['headphones'], ['backpack'], ['bag'], ['necklace'], ['bucket'], ['shades'], ['scarf']]
const videoSeed = () => { if (globalThis.FK_VIDEO_SEED != null) return globalThis.FK_VIDEO_SEED; const s = globalThis.FK_STORY; return s ? (s.seed ?? (50 + [...String(s.title ?? '') + String(s.beats?.[0]?.line ?? '')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 7))) : 0 }
function restyle(o, r, key) {
  if (!EVERYDAY.has(key)) return o
  const old = o.body === 'old' || key.startsWith('grand') || key.startsWith('old'), top = { ...(o.top ?? {}) }, pants = { ...(o.pants ?? {}) }, hair = { ...(o.hair ?? {}) }
  const fem = LONG.includes(hair.style) || pants.kind === 'skirt'
  if (r() < 0.45 && !['suit', 'tracksuit', 'fairisle', 'argyle', 'overalls'].includes(top.kind)) top.kind = pick(r, fem ? TOPS.filter((k) => !['letter', 'denim'].includes(k)).concat('blouse') : TOPS)   // a mom, a sister, a Karen stay readable as women: no varsity letter tee
  const PAL = globalThis.FK_STYLE?.palette?.length ? globalThis.FK_STYLE.palette : CLOTHES, TOPK = globalThis.FK_STYLE?.tops?.length ? globalThis.FK_STYLE.tops : null; if (TOPK && !['suit', 'chef', 'uniform', 'labcoat', 'scrubs', 'overalls', 'pilot', 'armor', 'spacesuit'].includes(top.kind)) top.kind = pick(r, TOPK)   // the taste's wardrobe
  if (r() < 0.7) { top.color = pick(r, PAL); if (top.kind === 'letter' && !top.text) top.text = 'ABCDEGKMRSTW'[Math.floor(r() * 12)] }
  if (r() < 0.5 && pants.kind !== 'skirt') pants.color = pick(r, LEGS_)
  if (!old && hair.style && !['bald', 'none'].includes(hair.style) && r() < 0.6) hair.style = pick(r, LONG.includes(hair.style) ? ((o.scale ?? 1) < 0.9 ? LONG : LONG.filter((h) => h !== 'pigtails')) : SHORT)
  const wear = [...(o.wear ?? [])]; if (r() < 0.35 && wear.length < 2) { const w = pick(r, EXTRA); if (!wear.some((x) => [].concat(x)[0] === w[0])) wear.push(w[0] === 'cap' || w[0] === 'beanie' || w[0] === 'bucket' ? [w[0], pick(r, CLOTHES)] : w[0]) }
  return { ...o, top, pants, hair, wear }
}

/** Every preset name. */
export const CAST = Object.keys(P)

/** Options for Classic() for a preset: cast('karen', { name: 'karen', seed: 3 }). */
export function cast(name, overrides = {}) {
  const f = P[String(name).toLowerCase()]
  if (!f) throw new Error(`cast: unknown "${name}". Use ${CAST.join(', ')}.`)
  const key = String(name).toLowerCase(), who = key + '|' + (overrides.name ?? '')
  const seed = ((overrides.seed ?? [...who].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 99991, 7)) + videoSeed() * 7919) % 99991 || 1, r = rng(seed)   // a seed given in a scene still changes from video to video
  const base = { skin: pick(r, SKIN), ...restyle(f(r), rng(seed * 13 + 5), key), name: overrides.name ?? String(name).replace(/\s+/g, ''), seed }
  if (!base.body && !overrides.body) { const r2 = rng(seed * 17 + 3), longHair = ['long', 'bob', 'bun', 'ponytail', 'pigtails', 'fluffy'].includes(base.hair?.style); base.body = r2() < 0.45 && !longHair ? 'normal' : longHair ? pick(r2, (base.scale ?? 1) < 0.9 ? ['girl', 'r15woman'] : ['woman', 'r15woman', 'girl']) : pick(r2, (base.scale ?? 1) < 0.9 ? ['boy', 'r15'] : ['man', 'r15', 'boy']) }   // body shapes vary too (same height): classic, a waist, broad shoulders, the jointed body with hands
  return { ...base, ...overrides, seed, hair: { seed, ...(base.hair ?? {}), ...(overrides.hair ?? {}) } }
}
