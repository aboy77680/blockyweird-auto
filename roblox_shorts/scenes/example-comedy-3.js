// EXAMPLE (comedy): "My dad SHRINKS every time he brags!", made by an agent with this skill and kept because it came out right:
// several places, a prop that carries the gag in every shot, reactions, playbook pace. Copy its shape, never its story.
// Its shot plan: scenes/example-comedy-3.plan.json
// EDITED
import {
  setThree, T, Classic, world, indoor, life, grade, renderShot,
  loadFonts, loadMouth, direct, captions, box, texturize,
} from '../lib/blocky/index.js'

const ROOM = 300
const YARD = 0
const DAD_SIZE = 1.12
const SMALL = 0.68
const SMALLER = 0.39
const POCKET_SIZE = 0.155

export default {
  async create({ THREE, scene }) {
    setThree(THREE)
    await loadFonts()
    const neighborhood = world({ kind: 'suburb', theme: 'pastel', seed: 3517149 })
    scene.add(neighborhood.root)
    scene.fog = neighborhood.fog
    const street = life(neighborhood, { seed: 7149, stage: [[YARD, 1, 11]] })
    scene.add(street.root)
    scene.add(indoor({ kind: 'living', at: [ROOM, 0, 0], seed: 529, wall: '#e9c797' }))

    const make = (name, skin, top, pants, hair, scale, seed) => {
      const character = Classic({ name, skin, top, pants, hair, scale, seed })
      scene.add(character.root)
      return character
    }
    const dad = make('dad', '#d5a275', { kind: 'tee', color: '#e78828' },
      { kind: 'jeans', color: '#334963' }, { style: 'swept', color: '#352018' }, DAD_SIZE, 7141)
    dad.wear('moustache', '#40271e')
    const mom = make('mom', '#a97354', { kind: 'zip', color: '#167d73', inner: '#edcf88' },
      { kind: 'plain', color: '#261f46' }, { style: 'bun', color: '#281b21' }, 1.05, 7142)
    mom.wear('glasses', '#ffd66a')
    const kid = make('kid', '#c78d69', { kind: 'jacket', color: '#6b44bc', print: 'stars' },
      { kind: 'shorts', color: '#333668' }, { style: 'messy', color: '#2e2024' }, 0.85, 7143)
    kid.wear('headphones', '#9957e9', '#e6c6ff')
    const pocket = new T.Group()
    pocket.position.set(0.48, -0.52, 0.57)
    box(pocket, 0.97, 0.62, 0.12, '#12675f', 0, 0, 0.34)
    box(pocket, 1.01, 0.10, 0.14, '#51b8a5', 0, 0.32, 0.34)
    for (const side of [-1, 1]) box(pocket, 0.11, 0.62, 0.38, '#12675f', side * 0.43, 0, 0.17)
    box(pocket, 0.91, 0.08, 0.39, '#12675f', 0, -0.34, 0.17)
    texturize(pocket)
    mom.parts.torso.add(pocket)
    return { mouth: await loadMouth(), dad, mom, kid, street, pocket, mood: neighborhood.mood,
      cast: [dad, mom, kid, ...street.people] }
  },

  update(env) {
    const { state, index, raw } = env
    const { dad, mom, kid, pocket, street } = state
    const d = direct(env, state.cast)
    const inside = index < 3
    const x = inside ? ROOM : YARD
    street.root.visible = !inside
    if (!inside) street.step(env.globalT)
    const showDad = (size, face, z = 1) => {
      dad.root.scale.setScalar(size)
      const sleeve = size < 0.8 && size > 0.2 ? (size < 0.5 ? 1.87 : 1.62) : 1
      for (const arm of [dad.parts.armL, dad.parts.armR]) {
        arm.scale.y = sleeve
        arm.position.y = -0.5 - (sleeve - 1)
      }
      d.show(dad, x, 0, z, -5, face)
    }
    const shrink = (word, before, after) => {
      const elapsed = raw - d.at(word)
      const fraction = Math.min(1, Math.max(0, (elapsed - 0.06) / 0.25))
      showDad(before + (after - before) * fraction, 'shock')
      dad.pose({ armL: [24, 42], armR: [24, 42], head: [15, 0, 0] })
      d.burst('sparkle', word, [x, before * 2.5, 1], { size: 1.4, spread: 1.1, color: '#ffda67' })
      d.cam([x + (inside ? 2.2 : 5.6), before * 3.6, 1 + before * 10],
        [x, before * 2.55, 1], 44)
    }
    const stageMom = (face) => d.show(mom, YARD - 1.3, 0, -4.4, 9, face)

    if (index === 0) {
      const shot = d.cut('shrinks', 'found')
      if (shot === 0) {
        showDad(DAD_SIZE, 'cool')
        d.walkTo(dad, [ROOM - 2.3, 1.9], [ROOM, 1.6], 'cool', 4, 0)
        d.cam([ROOM + 2.8, 4.5, 13.5], [ROOM - 0.7, 2.9, 1.5], 48)
      } else if (shot === 1) {
        shrink('shrinks', DAD_SIZE, SMALL)
      } else {
        showDad(SMALL, 'shock')
        dad.pose({ head: [22, 0, 0], armL: [58, 20], armR: [58, 20] })
        d.shot('face', dad, { side: -15 })
      }
    } else if (index === 1) {
      const shot = d.cut('muscles', 'could')
      showDad(DAD_SIZE, 'smirk')
      d.talk(dad)
      dad.pose(shot < 2 ? { armL: [112 + shot * 25, 38], armR: [112 + shot * 25, 38] }
        : { armL: [85, 29], armR: [169, 18], head: [-13, 0, 0] })
      d.shot(['medium', 'low', 'wide'][shot], dad, { side: [-19, 22, -12][shot], lens: shot === 2 ? 37 : undefined })
    } else if (index === 2) {
      const shot = d.cut('longer', 'blamed')
      if (shot === 0) shrink('poof', DAD_SIZE, SMALL)
      else {
        showDad(SMALL, shot === 1 ? 'oh' : 'sweat')
        const swing = 18 * Math.sin(d.u * 12)
        dad.pose(shot === 1 ? { armL: [22 + swing, 17], armR: [22 - swing, 17] }
          : { armL: [63, 35], armR: [94, 16], head: [20, 0, 0] })
        d.shot(shot === 1 ? 'wide' : 'medium', dad, { side: shot === 1 ? -20 : 21 })
      }
    } else if (index === 3) {
      const shot = d.cut('still', 'block')
      if (shot === 0) {
        stageMom('oh')
        showDad(SMALL, 'smirk')
        d.walkTo(dad, [YARD, 4], [YARD, 1], 'smirk', 2.8, 0)
        d.cam([YARD + 11, 4.7, 11], [YARD - 0.45, 2.7, -0.8], 47)
      } else if (shot === 1) {
        showDad(SMALL, 'cool')
        d.talk(dad)
        dad.pose({ armR: [160, 18], head: [-10, 0, 0] })
        d.shot('low', dad, { side: 33 })
      } else {
        stageMom('oh')
        mom.pose({ head: [22, 0, 12] })
        d.shot('face', mom, { side: 25 })
      }
    } else if (index === 4) {
      const shot = d.cut('said', 'sleeves')
      if (shot === 0) shrink('poof', SMALL, SMALLER)
      else {
        d.show(kid, YARD - 1.3, 0, -4.4, 12, shot === 1 ? 'smirk' : 'laugh')
        if (shot === 1) {
          d.talk(kid)
          kid.pose({ armR: [96, 20], head: [8, 0, 8] })
          d.shot('medium', kid, { side: 21 })
        } else {
          showDad(SMALLER, 'sweat')
          dad.pose({ armL: [95, 27], armR: [90, 27] })
          d.cam([YARD + 12, 4.1, 8.8], [YARD - 0.6, 2.1, -1.2], 46)
        }
      }
    } else if (index === 5) {
      const shot = d.cut('least', 'shorter')
      if (shot === 2) {
        d.show(kid, YARD - 1.3, 0, -4.4, 12, 'shock')
        d.burst('sparkle', 'shorter', [YARD, 1.6, 1], { size: 1.1, color: '#ffda67' })
        d.shot('face', kid, { side: 25 })
      } else {
        showDad(SMALLER, 'grin')
        if (shot === 1) d.talk(dad)
        dad.pose(shot === 0 ? { head: [-24, 0, 0] } : { armR: [82, 21], head: [-12, 0, 0] })
        d.shot(shot === 0 ? 'medium' : 'low', dad, { side: shot === 0 ? 30 : -15 })
      }
    } else {
      const shot = d.cut('pocket', 'says')
      if (shot === 0) shrink('poof', SMALLER, POCKET_SIZE)
      else {
        d.show(mom, YARD, 0, 0, 0, 'smile')
        mom.pose({ head: [18, 0, -7] })
        showDad(POCKET_SIZE, shot === 1 ? 'smirk' : 'grin')
        const rim = pocket.localToWorld(new T.Vector3(0, 0.32, 0))
        d.show(dad, rim.x, rim.y - 0.62, rim.z + 0.10, 0, shot === 1 ? 'smirk' : 'grin')
        dad.touching = true
        dad.standOn = rim.y - 0.62
        if (shot === 2) {
          dad.pose({ armL: [135, 29], armR: [135, 29] })
          d.talk(dad)
        }
        d.cam([rim.x + (shot === 1 ? 1.4 : -1.1), rim.y + (shot === 1 ? 0.53 : 0.88),
          rim.z + (shot === 1 ? 5.5 : 5.05)],
        [rim.x, rim.y + (shot === 1 ? 0.75 : 0.84), rim.z], shot === 1 ? 45 : 41)
      }
    }
    state.mood('day', [x, 0, 0])
    d.done()
  },

  render({ renderer, scene, camera, state }) {
    renderer.toneMapping = T.NoToneMapping
    renderShot(renderer, scene, camera, { dof: state.dof })
  },

  overlay(env) {
    grade(env.ctx, env.W, env.H, { look: env.state.tone ?? 'none' })
    captions(env)
  },
}
