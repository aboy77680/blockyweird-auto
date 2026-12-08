// The town plan: a seeded road network like a real suburb. Technique from City Atlas (github.com/CatsJuice/random-city,
// used with the author's permission): junctions on a jittered grid, a spanning tree (Kruskal) so every road connects
// without crossings, extra roads for loops, then lots along every road. Adapted to our studs and our look.
// One grid column is always the main street at x 10.5, and no cross street runs between z keepTop and keepBottom,
// so the shooting area (the start of the main street) stays the plain straight street scenes are written for.

export const ROAD = 20, PAVE = 7, HALF = ROAD / 2 + PAVE   // a street is 34 wide: 20 of road (a parking lane each side and a driving lane), 7 of pavement each side

function rngOf(seed) { let s = 1 + ((seed * 7919 + 104729) % 2147483646); const f = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 6; i++) f(); return f }

/**
 * planTown(seed) → { cols, rows, nodes, edges, main }
 * nodes: { x, z, ri, ci, n, e, s, w } (n/e/s/w: is there a road that way); edges: { a, b, axis: 'x' | 'z', x0, x1, z0, z1, main }
 * Rows run from the top (largest z) down; cols from left (smallest x) right.
 */
export function planTown(seed, { main = 10.5, x0, x1, top = 62, bottom, keepBottom = -32, ring = false, side = 0, organic = true } = {}) {
  const r = rngOf(seed), step = () => 92 + r() * 30   // blocks 3.3-4.4 street widths across, like City Atlas
  x0 ??= -200 - r() * 110; x1 ??= 220 + r() * 110; bottom ??= -260 - r() * 120   // the town's size changes with the seed (always at least 2 blocks each side)
  const cols = [main]; for (let x = main - Math.max(side, step()); x > x0; x -= step()) cols.unshift(x); for (let x = main + Math.max(side, step()); x < x1; x += step()) cols.push(x)   // side: the first streets beside the main one stand at least that far off (room for a street's own blocks)
  const rows = [top]; { let z = keepBottom - 8 - r() * 16; rows.push(z); while ((z -= step()) > bottom) rows.push(z) }
  const mc = cols.indexOf(main), nc = cols.length, nodes = [], cand = []
  rows.forEach((z, ri) => cols.forEach((x, ci) => nodes.push({ id: ri * nc + ci, x, z, ri, ci })))
  const at = (ri, ci) => nodes[ri * nc + ci]
  // organic: junctions pushed off the grid (streets meet at angles, blocks of every shape), never on the main street;
  // the junctions beside the main street's start only move away from it (a street placed there keeps its blocks)
  if (organic) for (const n of nodes) { if (n.ci === mc) continue; const J = 34, near = ring && n.ri <= 1 && Math.abs(n.ci - mc) === 1
    const dx = (r() - 0.5) * J * 2, dz = (r() - 0.5) * J * 2; n.x += near ? Math.sign(n.x - main) * Math.abs(dx) * 0.6 : dx; if (!(n.ri === 0) && !near) n.z += dz }
  for (let ri = 0; ri < rows.length; ri++) for (let ci = 0; ci < nc; ci++) {
    if (ci + 1 < nc) cand.push({ a: at(ri, ci).id, b: at(ri, ci + 1).id, axis: 'x', w: (cols[ci + 1] - cols[ci]) * (0.8 + r() * 0.7) })
    if (ri + 1 < rows.length) cand.push({ a: at(ri, ci).id, b: at(ri + 1, ci).id, axis: 'z', w: (rows[ri] - rows[ri + 1]) * (0.8 + r() * 0.7), main: ci === mc })
  }
  // Kruskal: the main street first (always there), then the cheapest roads that join two separate parts
  // an irregular outline: some outer junctions are not built (never on the main street)
  const outer = (n) => n.ri === rows.length - 1 || n.ci === 0 || n.ci === nc - 1, gone = new Set(nc >= 4 ? nodes.filter((n) => n.ci !== mc && n.ri > 0 && !(ring && n.ri <= 1 && Math.abs(n.ci - mc) <= 1) && outer(n) && (n.ri === rows.length - 1) !== (n.ci === 0 || n.ci === nc - 1) && r() < 0.3).map((n) => n.id) : [])   // trim some outer junctions (not corners next to each other, not on the main street)
  for (let i = cand.length - 1; i >= 0; i--) if (gone.has(cand[i].a) || gone.has(cand[i].b)) cand.splice(i, 1)
  const parent = nodes.map((n) => n.id), find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const chosen = new Set()
  // ring: the block round the start of the main street is always built (the streets behind both sides of it and the
  // cross streets at both ends), so a street placed there (city.js) sits in the middle of the town, not at its edge
  const ringE = (e) => { const A = nodes[e.a], B = nodes[e.b]; return ring && ((e.axis === 'z' && A.ri + B.ri === 1 && Math.abs(A.ci - mc) === 1) || (e.axis === 'x' && A.ri === B.ri && A.ri <= 1 && Math.abs(A.ci + B.ci - 2 * mc) <= 1 && Math.max(Math.abs(A.ci - mc), Math.abs(B.ci - mc)) === 1)) }
  for (const e of cand.filter((e) => e.main || ringE(e))) { parent[find(e.a)] = find(e.b); chosen.add(e) }
  for (const e of cand.slice().sort((a, b) => a.w - b.w)) if (!chosen.has(e) && find(e.a) !== find(e.b)) { parent[find(e.a)] = find(e.b); chosen.add(e) }
  // extra roads make loops (a real neighbourhood, not a tree); some outer stubs are left as dead ends
  const loops = 0.15 + r() * 0.45
  for (const e of cand.slice().sort(() => r() - 0.5)) if (!chosen.has(e) && r() < loops) chosen.add(e)
  const home = find(at(0, mc).id)   // keep only the part joined to the main street
  const edges = [...chosen].filter((e) => find(e.a) === home).map((e) => { const A = nodes[e.a], B = nodes[e.b], len = Math.hypot(B.x - A.x, B.z - A.z); return { a: e.a, b: e.b, axis: e.axis, main: !!e.main, ring: ringE(e), bow: organic && !e.main && !ringE(e) && r() < 0.4 ? (r() - 0.5) * 0.45 * len : 0, x0: Math.min(A.x, B.x), x1: Math.max(A.x, B.x), z0: Math.min(A.z, B.z), z1: Math.max(A.z, B.z) } })
  for (const n of nodes) Object.assign(n, { n: false, e: false, s: false, w: false })
  for (const e of edges) { const A = nodes[e.a], B = nodes[e.b]
    if (e.axis === 'x') { (A.x < B.x ? A : B).e = true; (A.x < B.x ? B : A).w = true } else { (A.z > B.z ? A : B).s = true; (A.z > B.z ? B : A).n = true } }
  return { cols, rows, nodes, edges, main, seed }
}

/** Every rectangle the streets cover ([x0, x1, z0, z1]): edges full width and junction squares. For keeping lots off roads. */
export function streetRects(P) {
  const out = []
  for (const e of P.edges) out.push(e.axis === 'x' ? [e.x0, e.x1, e.z0 - HALF, e.z0 + HALF] : [e.x0 - HALF, e.x0 + HALF, e.z0, e.z1])
  for (const n of P.nodes) if (n.n || n.e || n.s || n.w) out.push([n.x - HALF, n.x + HALF, n.z - HALF, n.z + HALF])
  return out
}
export const overlaps = (a, b, m = 0) => a[0] < b[1] + m && a[1] > b[0] - m && a[2] < b[3] + m && a[3] > b[2] - m
