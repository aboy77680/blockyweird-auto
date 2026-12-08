// EXAMPLE (comedy): "My Little Brother Stamps Everything MINE!", made by an agent with this skill and kept because it came out right:
// several places, a prop that carries the gag in every shot, reactions, playbook pace. Copy its shape, never its story.
// Its shot plan: scenes/example-comedy-2.plan.json
import {
  setThree, T, D, cl, Classic, world, indoor, life, grade, renderShot,
  loadFonts, loadMouth, loadModels, model, direct, captions, box, sign,
} from '../lib/blocky/index.js'

const ROOM = 300
const [PIZZA, BOARD, BASKET] = ['pizza-slice-ddfb9d', 'skateboard-667a82', 'laundry-basket-16ed8e']
const VIOLET = '#bf61ff'
const easeOut = (t) => 1 - (1 - cl(t)) ** 3

export default {
  async create({ THREE, scene }) {
    setThree(THREE)
    await Promise.all([loadFonts(), loadModels([PIZZA, BOARD, BASKET])])
    const street = world({ kind: 'suburb', theme: 'pastel', seed: 963 })
    const living = indoor({ kind: 'living', at: [ROOM, 0, 0], seed: 829, wall: '#b5e3dc' })
    const traffic = life(street, { people: 5, cars: 3, seed: 396, stage: [[0, 0, 3], [0, 0, -5]] })
    scene.add(street.root, living, traffic.root)
    scene.fog = street.fog

    const avatar = (outfit, accessory, color) => {
      const character = Classic(outfit)
      character.wear(accessory, color)
      scene.add(character.root)
      return character
    }
    const brother = avatar({
      name: 'brother', top: { kind: 'hoodie', color: '#ff9e25' },
      pants: { kind: 'shorts', color: '#5545a2' }, hair: { style: 'messy', color: '#452725' },
      scale: 0.65, seed: 22,
    }, 'cap', '#f35c31')
    const sibling = avatar({
      name: 'sibling', top: { kind: 'zip', color: '#2ac5bd' },
      pants: { kind: 'jeans', color: '#172958' }, hair: { style: 'swept', color: '#362520' },
      scale: 0.88, seed: 23,
    }, 'bracelet', '#ffe36c')
    const mom = avatar({
      name: 'mom', top: { kind: 'zip', color: '#df3278' },
      pants: { kind: 'plain', color: '#552b68' }, hair: { style: 'bun', color: '#332222' },
      scale: 1, seed: 24,
    }, 'bow', '#f1bf3e')

    const pizza = model(PIZZA, { height: 0.62 })
    const board = model(BOARD, { height: 0.62 })
    const basket = model(BASKET, { height: 2.15 })
    basket.userData.part('lid', 105)
    for (const [x, y, z, color] of [[-0.38, 1.87, 0, '#ff677f'], [0.29, 1.97, 0.19, '#7a9aff'], [0, 2.12, -0.35, '#f9dc6d']]) {
      box(basket, 0.8, 0.33, 0.7, color, x, y, z).rotation.z = x * 0.4
    }
    const stamp = new T.Group()
    box(stamp, 1.03, 0.3, 0.69, '#5d26a0', 0, -0.25, 0)
    box(stamp, 0.38, 0.53, 0.38, '#a14ee3', 0, 0.10, 0)
    box(stamp, 0.64, 0.25, 0.51, '#df93ff', 0, 0.42, 0)
    const stampLabel = sign('MINE', 0.94, 0.25, '#5d26a0', '#ffffff')
    stampLabel.position.set(0, -0.24, 0.355)
    stamp.add(stampLabel)
    const choreLabel = sign('YOUR CHORES', 4.0, 1.0, '#5d26a0', '#ffffff')
    for (const prop of [pizza, board, basket, stamp, choreLabel]) {
      prop.userData.carried = true
      scene.add(prop)
    }
    return { street, traffic, brother, sibling, mom, pizza, board, basket, stamp, choreLabel, mouth: await loadMouth() }
  },

  update(env) {
    const { index, state, raw, globalT } = env
    const { street, traffic, brother, sibling, mom, pizza, board, basket, stamp, choreLabel } = state
    const outside = index >= 2 && index <= 4
    const d = direct(env, [brother, sibling, mom, ...traffic.people])
    const { shots } = env.story.beats[index]
    const part = d.cut(...shots.slice(1).map(({ on }) => on))
    const frame = shots[part].frame
    for (const prop of [pizza, board, basket, stamp, choreLabel]) prop.visible = false
    if (outside) traffic.step(globalT)
    traffic.root.visible = outside

    const place = (prop, x, y, z, turn = 0) => {
      prop.visible = true
      prop.position.set(x, y, z)
      prop.rotation.y = D(turn)
    }
    let stampHolder
    const holdStamp = (character, lift) => {
      character.pose({ armL: [lift, 12] })
      stampHolder = character
    }
    const magicSlide = (prop, cue, from, to, y, z, turn, duration = 0.95) => {
      const fraction = easeOut((raw - d.at(cue)) / duration)
      place(prop, from + (to - from) * fraction, y, z, turn)
      d.burst('sparkle', cue, [from, y + 0.65, z], { color: VIOLET, n: 18, size: 1.35, spread: 1.8 })
      return fraction
    }
    const insert = (x, y, z, distance = 7) => {
      d.noDrift()
      d.cam([x + 1.7, y + 3.7, z + distance], [x, y - 0.65, z], 47, null)
      d.allowEmpty()
    }

    if (index === 0) {
      place(pizza, ROOM + 0.8, 0.11, 2.8, 30)
      if (part < 2) {
        d.show(brother, ROOM - 1.25, 0.1, 1.1, 0, part === 0 ? 'smirk' : 'determined')
        holdStamp(brother, part === 0 ? 120 : 106 - 55 * easeOut(d.u / 0.63))
        if (part === 0) d.cam([ROOM + 0.25, 3.5, 11.8], [ROOM - 0.35, 1.6, 1.65], 51, null)
        else d.shot(frame, brother, { side: 10, lens: 52 })
      } else {
        magicSlide(pizza, 'slides', ROOM + 0.8, ROOM - 0.65, 0.11, 2.8, 30)
        insert(ROOM + 0.1, 0.53, 2.8)
      }
    } else if (index === 1) {
      place(pizza, ROOM - 0.65, 0.11, 2.8, 30)
      if (part === 0) {
        d.show(sibling, ROOM + 0.65, 0.1, 0.7, -10, 'mad')
        sibling.pose({ armR: [83, 14] })
        d.talk(sibling)
        d.shot(frame, sibling, { side: 10 })
      } else {
        magicSlide(pizza, 'stamped', ROOM - 0.65, ROOM - 2.8, 0.11, 2.8, 26)
        if (part === 1) insert(ROOM - 1.7, 0.53, 2.8)
        else {
          d.show(brother, ROOM - 3.2, 0.1, 1.2, 2, 'happy')
          brother.pose({ armL: [122, 22], armR: [120, 18] })
          d.cam([ROOM - 3.3, 2.7, 8.5], [ROOM - 3, 1.45, 1.9], 47)
        }
      }
    } else if (index === 2) {
      place(board, 0.9, 0, -2.8, 90)
      if (part === 0) {
        d.walkTo(brother, [-0.9, -5.6], [-0.65, -3.85], 'shine', 2)
        d.shot(frame, brother, { side: 27 })
      } else if (part === 1) {
        d.show(brother, -0.65, 0, -3.85, 12, 'smirk')
        holdStamp(brother, 113 - 45 * easeOut(d.u / 0.36))
        d.shot(frame, brother, { side: 9, lens: 53 })
      } else {
        const progress = magicSlide(board, 'rolled', 0.9, -0.7, 0, -2.8, 90, 1.35)
        for (const wheel of ['wheel-fl', 'wheel-fr', 'wheel-rl', 'wheel-rr']) {
          board.userData.part(wheel, -360 * progress)
        }
        insert(0.1, 0.65, -2.8, 7.5)
      }
    } else if (index === 3) {
      if (part === 1) {
        d.show(sibling, 0.4, 0, -1.3, -18, 'smirk')
        sibling.pose({ armR: [80, 26] })
        d.talk(sibling)
        d.shot(frame, sibling)
      } else {
        d.show(brother, -0.65, 0, -3.85, 10, part ? 'worried' : 'cool')
        holdStamp(brother, part ? 22 : 128)
        if (!part) d.talk(brother)
        d.shot(frame, brother, { side: part ? -14 : 15 })
      }
    } else if (index === 4) {
      place(basket, 0.7, 0, -1.15, 15)
      if (part === 0) {
        d.walkTo(mom, [-0.85, -5], [-0.85, -2.65], 'smile', 2)
        d.shot(frame, mom, { side: 30 })
      } else if (part === 1) {
        d.show(mom, -0.85, 0, -2.65, 0, 'smirk')
        mom.pose({ armL: [39, 15] })
        d.talk(mom)
        d.shot(frame, mom, { side: 15 })
      } else {
        d.show(brother, -0.95, 0, -3.85, -5, 'shock')
        brother.pose({ armL: [-12, 16], armR: [-12, 16] })
        d.shot(frame, brother, { side: -10 })
      }
    } else if (index === 5) {
      place(basket, ROOM + 1.55, 0.1, 2.8, 15)
      if (part < 2) {
        d.show(mom, ROOM - 0.35, 0.1, 1, 0, part === 0 ? 'smirk' : 'determined')
        holdStamp(mom, part ? 105 - 62 * easeOut(d.u / 0.62) : 108)
        if (part === 0) d.cam([ROOM + 1, 4.3, 14], [ROOM + 0.5, 2.25, 1.8], 50, null)
        else d.shot(frame, mom, { side: 10, lens: 53 })
      } else {
        magicSlide(basket, 'slid', ROOM + 1.55, ROOM - 1.55, 0.1, 2.8, 15, 1.15)
        insert(ROOM, 1.55, 2.8, 9.8)
      }
    } else if (part === 0) {
      place(basket, ROOM - 3.65, 0.1, 1.5, 15)
      d.show(brother, ROOM - 1.75, 0.1, 0.4, 0, 'worried')
      brother.pose({ armL: [119, 16] })
      d.talk(brother)
      d.shot(frame, brother, { side: -16 })
    } else if (part === 1) {
      d.show(mom, ROOM + 0.65, 0.1, 1, -12, 'smirk')
      mom.pose({ armR: [66, 24] })
      d.talk(mom)
      d.shot(frame, mom, { side: 7 })
    } else {
      place(basket, ROOM - 1.55, 0.1, 2.8, 9)
      place(choreLabel, ROOM - 1.55, 3.55, 2.65)
      d.sfx('ting', 'chores')
      insert(ROOM - 1.55, 1.65, 2.8, 9.25)
    }

    street.mood('day', outside ? [0, 0, -3] : [ROOM, 0, 1])
    state.tone = outside ? 'none' : 'warm'
    d.done()
    if (stampHolder) {
      const hand = stampHolder.parts.armL.localToWorld(new T.Vector3(0, -0.76, 0.43))
      place(stamp, hand.x, hand.y, hand.z, stampHolder.root.rotation.y * 180 / Math.PI)
    }
  },

  render({ renderer, scene, camera, state }) {
    renderer.toneMapping = T.NoToneMapping
    renderShot(renderer, scene, camera, { dof: state.dof })
  },

  overlay(env) {
    grade(env.ctx, env.W, env.H, { look: env.state.tone, amount: 0.32 })
    captions(env)
  },
}
