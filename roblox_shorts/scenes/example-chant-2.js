// EXAMPLE (chant): "Detention for Missing the Huss", made by an agent with this skill and kept because it came out right:
// several places, a prop that carries the gag in every shot, reactions, playbook pace. Copy its shape, never its story.
// Its shot plan: scenes/example-chant-2.plan.json
import {
  setThree, T, Classic, someone, world, indoor, life, grade, renderShot,
  loadFonts, loadMouth, direct, captions, loadChant, beatPose, sign, box,
} from '../lib/blocky/index.js'

const DINER = 600
const SCHOOL = 680
const MEADOW = 5

export default {
  async create({ THREE, scene }) {
    setThree(THREE)
    await loadFonts()
    const meadow = world({ kind: 'meadow', theme: 'pastel', seed: 264 })
    meadow.clearTrees(-7, 18, -4, 25)
    const walkers = life(meadow, { people: 4, cars: 0, seed: 651, stage: [[MEADOW, 3, 13]] })
    scene.add(meadow.root, walkers.root)
    scene.fog = meadow.fog

    const diner = indoor({ kind: 'diner', at: [DINER, 0, 0], seed: 149, wall: '#84cec0' })
    const classroom = indoor({ kind: 'classroom', at: [SCHOOL, 0, 0], seed: 392, wall: '#d7c7f3' })
    const board = sign('RHYTHM\nCLASS', 6, 2.5, '#2f5d46', '#f8f1d1')
    board.position.set(0, 7.7, -9.76)
    classroom.add(board)
    scene.add(diner, classroom)

    const picnic = new T.Group()
    picnic.position.set(MEADOW, 0, -3)
    for (let x = -3; x <= 3; x++) {
      for (let z = -2; z <= 2; z++) {
        box(picnic, 1, 0.04, 1, (x + z) % 2 ? '#ef6283' : '#fff4dd', x, 0.03, z)
      }
    }
    box(picnic, 1.3, 0.7, 0.9, '#be8249', 0, 0.4, 0)
    box(picnic, 0.13, 0.6, 0.13, '#845932', -0.43, 0.95, 0)
    box(picnic, 0.13, 0.6, 0.13, '#845932', 0.43, 0.95, 0)
    box(picnic, 1, 0.12, 0.13, '#845932', 0, 1.23, 0)
    scene.add(picnic)

    const make = (name, skin, kind, color, hair, seed, extra = {}) => Classic({
      name, skin, top: { kind, color }, pants: { kind: 'plain', color: '#28344c' },
      hair: { style: hair, color: '#30243b' }, seed, ...extra,
    })
    const nia = make('Nia', '#a9684d', 'zip', '#eb4b98', 'bun', 241)
    const kid = make('Jules', '#efbe82', 'hoodie', '#2bbdff', 'messy', 242, { scale: 0.79 })
    const cook = make('Cook', '#f1bc8d', 'tee', '#f68132', 'swept', 243)
    const teacher = make('Teacher', '#805743', 'suit', '#673dba', 'swept', 244)
    const students = Array.from({ length: 4 }, (_, i) => someone(253 + i, {
      name: 'student' + i, scale: 0.78,
    }))
    box(cook.parts.head, 1.62, 0.26, 1.52, '#fff9e6', 0, 0.64, 0)
    box(cook.parts.head, 1.39, 0.6, 1.36, '#fff9e6', 0, 1.02, 0)
    const slip = sign('DETENTION', 1.45, 0.83, '#fff1ce', '#8a3063')
    scene.add(slip)
    const cast = [nia, kid, cook, teacher, ...students]
    scene.add(...cast.map(c => c.root))

    return { cast, nia, kid, cook, teacher, students, walkers, slip, mood: meadow.mood,
      mouth: await loadMouth(), chant: await loadChant(/^huss/i) }
  },

  update(env) {
    const { state: S, index, globalT } = env
    const { nia, kid, cook, teacher, students, walkers, slip } = S
    const d = direct(env, [...S.cast, ...walkers.people])
    const phase = S.chant.phase(globalT)
    let origin = 0
    slip.visible = false

    if (index === 0) {
      const shot = d.cut('huss', ['huss', 2])
      d.show(nia, MEADOW, 0, 3, 0, shot ? 'grin' : 'smirk')
      if (shot) {
        beatPose(nia, phase)
        d.talk(nia)
      } else {
        nia.pose({ armR: [42, 35], armL: [48, 26], torso: [0, -18, -8] })
      }
      d.shot(['wide', 'low', 'medium'][shot], nia, { side: [5, -17, 15][shot] })
    } else if (index === 1) {
      const shot = d.cut('picnic', 'huss')
      d.show(nia, MEADOW, 0, 3, 0, 'grin')
      beatPose(nia, phase)
      d.show(kid, MEADOW - 6.8, 0, 3, 22, shot ? 'shock' : 'smirk')
      if (!shot) {
        d.talk(kid)
        kid.pose({ armL: [30, 40], armR: [30, 40] })
        d.shot('medium', kid, { side: -12 })
      } else {
        students.slice(0, 2).forEach((c, i) => {
          d.show(c, MEADOW + (i === 0 ? -4.8 : 4.8), 0, -1, 0, 'grin')
          beatPose(c, phase)
        })
        if (shot === 2) d.talk(nia)
        d.shot(shot === 1 ? 'wide' : 'low', nia, { side: shot === 1 ? 0 : 15 })
      }
    } else if (index === 2) {
      origin = DINER
      const shot = d.cut('huss', ['huss', 2])
      d.show(nia, DINER + 6.3, 0, 1, -14, 'grin')
      if (!shot) {
        d.walk(cook, DINER, 0, 0, 0, 'determined', 0.9)
      } else {
        d.show(cook, DINER, 0, 1.5, 0, 'grin')
        beatPose(cook, phase)
        beatPose(nia, phase)
        d.talk(cook)
      }
      d.shot(['wide', 'low', 'medium'][shot], cook, { side: [7, -10, 10][shot] })
    } else {
      origin = SCHOOL
      const teacherX = SCHOOL
      const kidX = SCHOOL + 5.1
      const frontZ = 10
      if (index === 3) {
        const shot = d.cut('pointed', 'stop')
        d.show(teacher, teacherX, 0, frontZ, 25, shot ? 'mad' : 'frown')
        d.show(kid, kidX, 0, frontZ + 1.5, -35, 'sweat')
        if (shot) teacher.pose({ armR: [95, 14], torso: [shot === 2 ? 12 : 2, 0, 0] })
        if (shot === 2) d.talk(teacher)
        d.shot(['wide', 'medium', 'low'][shot], teacher, { side: [0, 16, -15][shot] })
      } else if (index === 4) {
        const shot = d.cut('foot', 'huss')
        d.show(teacher, teacherX, 0, frontZ, 0, shot === 2 ? 'grin' : 'worried')
        d.show(kid, kidX, 0, frontZ + 1.5, -20, 'smirk')
        if (!shot) {
          d.talk(kid)
          kid.pose({ armR: [80, 23] })
          d.shot('medium', kid, { side: 6 })
        } else if (shot === 1) {
          teacher.pose({ legR: [8 + 17 * Math.abs(Math.sin(d.u * 15)), 0], head: [17, 0, 0] })
          d.shot('wide', teacher, { side: 10 })
        } else {
          beatPose(teacher, phase)
          d.talk(teacher)
          d.shot('low', teacher, { side: -14 })
        }
      } else if (index === 5) {
        const shot = d.cut('huss', ['huss', 2])
        d.show(teacher, teacherX, 0, frontZ + 8, 0, 'grin')
        beatPose(teacher, phase)
        students.forEach((c, i) => {
          const x = SCHOOL + (i % 2 ? 4.8 : -4.8)
          d.show(c, x, 0, frontZ + (i < 2 ? 3 : -1), 0, 'happy')
          beatPose(c, phase)
        })
        if (shot) d.talk(teacher)
        d.shot(['wide', 'low', 'wide'][shot], teacher, { side: [0, -12, 19][shot] })
      } else {
        const shot = d.cut('for')
        d.show(teacher, teacherX, 0, frontZ, 0, 'smirk')
        d.shot('medium', teacher, { side: 0 })
        if (!shot) {
          teacher.pose({ armR: [95, 0] })
          slip.visible = true
          slip.position.set(teacherX - 1.3, 2.85 + Math.min(d.u, 0.3) * 2, frontZ + 2.45)
        } else {
          d.camFree([teacherX, 5, frontZ + 14], [teacherX, 3.5, frontZ], 40)
          d.allowEmpty()
          d.insert('note', 'DETENTION\n\nReason:\nOFF BEAT')
        }
      }
    }
    if (!origin) walkers.step(globalT)
    S.mood('day', [origin, 0, 0])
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
