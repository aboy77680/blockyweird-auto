// In-This-Town 3D engine: reads story.json + build/chunks.json (voice-over word timing) and renders deterministic frames.
// window.ENGINE = { info(), events(), frame(i), frameAt(t), sheet(times), debugCam(t) }
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, lerp, inv, E, V, toV, deg, rng, hash, noise1, canvasTex } from './util.js';
import { makeCharacter, randomSpec, applyFace, setTint, PRESETS } from './characters.js';
import { EXPRESSIONS } from './faces.js';
import { REST, BASES, ACTIONS, blend, applyPose, clapTimes, slamTimes, stepTimes } from './poses.js';
import { SETS } from './sets.js';
import { makeProp, PROPS } from './props.js';
import * as OV from './overlays.js';

const Q = new URLSearchParams(location.search);
const PROJECT = (Q.get('project') || '/project/').replace(/\/?$/, '/');
const warnings = []; const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };
async function getJSON(url, optional) { const r = await fetch(url); if (!r.ok) { if (optional) return null; throw new Error('Cannot load ' + url); } return r.json(); }
const story = await getJSON(PROJECT + 'story.json');
const CH = await getJSON(PROJECT + 'build/chunks.json', true);
if (!CH) throw new Error('build/chunks.json missing: run `studio.py align <project>` on the voice-over first.');
const style = story.style || {};
const FPS = Number(Q.get('fps') || story.fps || 30);
const SCALE = Number(Q.get('scale') || 1);
const W = Math.round((story.width || 720) * SCALE), H = Math.round((story.height || 1280) * SCALE);
const ASPECT = W / H;

// ============================================================== timeline: chunks (caption groups of the real voice-over) -> shots
const normalize = s => String(s).toLowerCase().replace(/\*/g, '').replace(/[^a-z0-9À-￿']+/g, ' ').trim();
const WORDS = CH.words; const CHUNKS = CH.chunks.map((c, i) => ({ ...c, i }));
const LINES = CHUNKS; // a "line" = one caption chunk
const VO_END = CH.total || (WORDS.length ? WORDS[WORDS.length - 1].end : 1);
const PRE = style.cutLead ?? .06; // cut this many seconds before the first word of a shot
const SHOTS = story.shots.map((sh, si) => ({ ...sh, si }));
{
  let expect = 0;
  SHOTS.forEach((s, si) => {
    let c = s.c ?? s.chunks; if (typeof c === 'number') c = [c, c];
    if (!Array.isArray(c)) { warn(`shot ${si + 1} has no "c": [first, last] chunk range`); c = [expect, expect]; }
    if (c[0] !== expect) warn(`shot ${si + 1} starts at chunk ${c[0]} but the previous shot ended at ${expect - 1} (gap or overlap)`);
    s.c0 = clamp(c[0], 0, CHUNKS.length - 1); s.c1 = clamp(c[1], s.c0, CHUNKS.length - 1); expect = s.c1 + 1;
    s.lines_ = CHUNKS.slice(s.c0, s.c1 + 1); s.lines_.forEach(l => { l.shot = si; });
  });
  if (expect !== CHUNKS.length) warn(`shots cover chunks 0–${expect - 1} but there are ${CHUNKS.length} chunks (last ${CHUNKS.length - expect} have no shot)`);
}
SHOTS.forEach((s, si) => { s.start = si === 0 ? 0 : Math.max(SHOTS[si - 1].start + .25, CHUNKS[s.c0].start - PRE); });
SHOTS.forEach((s, si) => { s.end = si < SHOTS.length - 1 ? SHOTS[si + 1].start : VO_END + (story.tail ?? 1.0); s.end = Math.max(s.end, s.start + .1); });
const DURATION = SHOTS[SHOTS.length - 1].end;
const FRAMES = Math.round(DURATION * FPS);
// caption windows: from the chunk's first word to the next chunk (or a short hang after the last word if a pause follows)
CHUNKS.forEach((c, k) => { const nx = CHUNKS[k + 1]; c.capStart = c.start; c.capEnd = nx ? (nx.start - c.end > .7 ? c.end + .35 : nx.start) : c.end + .5; });

// time reference resolver (relative to a shot)
function T(ref, shot, def) {
  if (ref == null) return def ?? shot.start;
  if (typeof ref === 'number') return shot.start + ref;
  if (typeof ref === 'object' && ref.line != null) { const l = shot.lines_[ref.line]; return l ? l.start : shot.start; }
  const m = String(ref).match(/^(.*?)\s*([+-]\s*\d*\.?\d+)?$/); const key = m[1].trim(); const off = m[2] ? parseFloat(m[2].replace(/\s/g, '')) : 0;
  if (key === 'start' || key === '') return shot.start + off;
  if (key === 'end') return shot.end + off;
  if (key === 'mid') return (shot.start + shot.end) / 2 + off;
  if (/^#\d+$/.test(key)) { const l = shot.lines_[+key.slice(1)]; if (l) return l.start + off; warn(`"${key}" out of range in shot ${shot.si + 1}`); return shot.start + off; }
  if (/^c\d+$/.test(key)) { const l = CHUNKS[+key.slice(1)]; if (l) return l.start + off; }
  if (/^\d*\.?\d+$/.test(key)) return shot.start + parseFloat(key) + off;
  const n = normalize(key);
  // word-level match inside the shot first (exact word timing), then chunk text
  const ws = WORDS.slice(shot.lines_[0]?.w0 ?? 0, (shot.lines_[shot.lines_.length - 1]?.w1 ?? -1) + 1);
  const wm = ws.find(w => normalize(w.w) === n); if (wm) return wm.start + off;
  let l = shot.lines_.find(x => normalize(x.text) === n) || shot.lines_.find(x => normalize(x.text).includes(n));
  if (!l) { warn(`time ref "${key}" not found in shot ${shot.si + 1}; using shot start`); return shot.start + off; }
  return l.start + off;
}
const D = (spec, shot, t0, def) => spec.until != null ? Math.max(.05, T(spec.until, shot) - t0) : spec.dur != null ? spec.dur : def;

// ============================================================== renderer / world
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, ASPECT, .1, 2500); scene.add(camera);
const camLight = new THREE.PointLight('#9fb4ff', 0, 30, 1); camera.add(camLight);
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: SCALE < .75 ? 0 : 4, depthTexture: new THREE.DepthTexture(W, H) });
const composer = new EffectComposer(renderer, rt);
composer.renderTarget2.depthTexture = new THREE.DepthTexture(W, H); // own depth texture (a shared one makes a feedback loop in the DOF pass)
composer.addPass(new RenderPass(scene, camera));
class DofPass extends Pass {
  constructor() {
    super();
    this.u = { tDiffuse: { value: null }, tDepth: { value: null }, near: { value: .1 }, far: { value: 2500 }, focus: { value: 10 }, amount: { value: 0 }, maxBlur: { value: 12 * SCALE }, res: { value: new THREE.Vector2(W, H) } };
    this.fsq = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.u,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse,tDepth; uniform float near,far,focus,amount,maxBlur; uniform vec2 res; varying vec2 vUv;
        float lz(float d){ float z=d*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }
        float coc(float z){ return clamp(amount*abs(z-focus)/max(z,.001),0.,1.); }
        void main(){ vec4 col=texture2D(tDiffuse,vUv); float z=lz(texture2D(tDepth,vUv).x); float c=coc(z); float R=c*maxBlur;
          if(R<.6){ gl_FragColor=col; return; }
          vec3 acc=col.rgb; float ws=1.;
          for(int i=0;i<28;i++){ float r=sqrt((float(i)+.5)/28.); float a=float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*r*R/res; vec2 uv=clamp(vUv+o,vec2(.001),vec2(.999));
            float zs=lz(texture2D(tDepth,uv).x); float cs=coc(zs)*maxBlur; float w=smoothstep(r*R-1.5,r*R+.5,cs+ (zs>z?0.:R)); acc+=texture2D(tDiffuse,uv).rgb*w; ws+=w; }
          gl_FragColor=vec4(acc/ws,col.a); }` }));
  }
  render(r, writeBuffer, readBuffer) { this.u.tDiffuse.value = readBuffer.texture; this.u.tDepth.value = readBuffer.depthTexture; r.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.fsq.render(r); }
}
const dof = new DofPass(); composer.addPass(dof);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .3, .5, .92); composer.addPass(bloom); composer.addPass(new OutputPass());

// ---------- sky: gradient dome with sun disc/halo, cloud sprites, stars, moon
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunDir: { value: V(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sunAmt: { value: 1 } };
const SKY_FRAG = 'uniform vec3 top,hor,bot,sunCol; uniform vec3 sunDir; uniform float sunAmt; varying vec3 vP; void main(){ float h=vP.y; vec3 c = h>0. ? mix(hor,top,pow(clamp(h*1.5,0.,1.),.6)) : mix(hor,bot,clamp(-h*5.,0.,1.)); float d=max(dot(normalize(vP),normalize(sunDir)),0.); c += sunCol*sunAmt*(pow(d,900.)*6.+pow(d,60.)*.3+pow(d,8.)*.04); gl_FragColor=vec4(c,1.); }';
const SKY_VERT = 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG }));
sky.renderOrder = -2; scene.add(sky);
const stars = (() => { const g = new THREE.BufferGeometry(); const r = rng(77); const p = []; for (let i = 0; i < 2200; i++) { const th = r() * Math.PI * 2, ph = Math.acos(r() * .97); p.push(1600 * Math.sin(ph) * Math.cos(th), 1600 * Math.cos(ph), 1600 * Math.sin(ph) * Math.sin(th)); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe8ff', size: 2.2 * SCALE, sizeAttenuation: false, fog: false })); })();
scene.add(stars);
const moon = new THREE.Mesh(new THREE.SphereGeometry(34, 32, 16), new THREE.MeshBasicMaterial({ color: '#fbf6d8', fog: false })); moon.position.set(-420, 620, -1200); scene.add(moon);
const cloudTex = [0, 1, 2, 3, 4, 5].map(k => canvasTex(512, 256, (g, w, h) => {
  const r = rng(300 + k); const n = 26 + (r() * 14 | 0);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const x = w * (.15 + .7 * r()), y = h * (.42 + .3 * r() - (Math.abs(x / w - .5) < .2 ? .12 : 0)), rad = h * (.12 + .2 * r());
    const gr = g.createRadialGradient(x, y - rad * .35, rad * .1, x, y, rad);
    if (pass === 0) { gr.addColorStop(0, 'rgba(196,210,232,.9)'); gr.addColorStop(1, 'rgba(196,210,232,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y + rad * .25, rad, 0, 7); g.fill(); }
    else { gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.6, 'rgba(250,252,255,.85)'); gr.addColorStop(1, 'rgba(240,245,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y - rad * .1, rad * .9, 0, 7); g.fill(); }
  }
}));
const clouds = new THREE.Group(); scene.add(clouds);
{ const r = rng(5); for (let i = 0; i < 26; i++) { const m = new THREE.SpriteMaterial({ map: cloudTex[i % 6], fog: false, transparent: true, depthWrite: false, color: '#ffffff' }); const s = new THREE.Sprite(m); const a = r() * Math.PI * 2, d = 900 + r() * 700; const sc = 200 + r() * 220; s.scale.set(sc * 2, sc, 1); s.position.set(Math.cos(a) * d, 160 + r() * 380 + d * .1, Math.sin(a) * d); s.userData.a = a; s.userData.d = d; clouds.add(s); } }
const sunGlow = null; void sunGlow;
scene.fog = new THREE.Fog('#a8d0ff', 90, 520);
const hemi = new THREE.HemisphereLight('#cfe6ff', '#6f6a5c', 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 3.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0003; sun.shadow.normalBias = .035; sun.shadow.radius = 4; scene.add(sun, sun.target);
const nightFill = new THREE.PointLight('#6b8cff', 0, 40, 1.2); scene.add(nightFill);
const pmrem = new THREE.PMREMGenerator(renderer);
const envCache = {};
function envFor(key, m) {
  if (envCache[key]) return envCache[key];
  const es = new THREE.Scene(); const u = { top: { value: new THREE.Color(m.top) }, hor: { value: new THREE.Color(m.hor) }, bot: { value: new THREE.Color(m.envGround || m.bot) }, sunDir: { value: V(...m.sun[2]).normalize() }, sunCol: { value: new THREE.Color(m.sun[0]) }, sunAmt: { value: .15 } };
  es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: u, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG })));
  envCache[key] = pmrem.fromScene(es, .03).texture; return envCache[key];
}

// ============================================================== sets
const SETCACHE = {};
function getSet(name, opts = {}) {
  const key = name + JSON.stringify(opts);
  if (SETCACHE[key]) return SETCACHE[key];
  const f = SETS[name]; if (!f) { warn(`unknown set "${name}" — using studio`); return getSet('studio', opts); }
  const s = f(opts); s.name = name; s.group.visible = false; if (!s.bounds && s.group.userData.bounds) s.bounds = s.group.userData.bounds; scene.add(s.group); SETCACHE[key] = s; return s;
}
const spotOf = (set, name) => set.spots?.[name];

// ============================================================== cast
const CAST = {};
function castMember(name) {
  if (CAST[name]) return CAST[name];
  let spec = story.cast?.[name];
  if (!spec) { if (PRESETS[name]) spec = { preset: name }; else spec = randomSpec(hash(name), style.npcStyle); }
  spec = { faceStyle: style.faceStyle, head: style.head, ...spec };
  const c = makeCharacter(spec, name); c.root.visible = false; scene.add(c.root); CAST[name] = c; return c;
}
const NPCS = [];
function npc(i) { while (NPCS.length <= i) { const c = makeCharacter({ faceStyle: style.faceStyle, head: style.head, ...randomSpec(1000 + NPCS.length * 7919 + (story.seed || 0), style.npcStyle) }, 'npc' + NPCS.length); c.root.visible = false; scene.add(c.root); NPCS.push(c); } return NPCS[i]; }

// ============================================================== build per-shot plans
const yawToward = (from, to) => Math.atan2(to.x - from.x, to.z - from.z) * 180 / Math.PI;
const FACING = { front: 0, camera: 0, back: 180, away: 180, left: -90, right: 90 };
function resolvePos(spec, set, fallback) {
  if (Array.isArray(spec)) return toV(spec);
  if (typeof spec === 'string') { const sp = spotOf(set, spec); if (sp) return toV(sp.pos); warn(`spot "${spec}" not found in set ${set.name}`); }
  return fallback ? fallback.clone() : V();
}
// word windows (for lip sync) inside [t0, t1]
function wordWindows(t0, t1) { return WORDS.filter(w => w.end > t0 && w.start < t1).map(w => [Math.max(w.start, t0), Math.min(w.end, t1)]); }
function makePlans() {
  for (const sh of SHOTS) {
    sh.set = getSet(sh.set || 'studio', sh.setOpts || {});
    sh.actors = {};
    const castEntries = Object.entries(sh.cast || {});
    for (const [name, a] of castEntries) {
      const c = castMember(name); const sp = typeof a.spot === 'string' ? spotOf(sh.set, a.spot) : null;
      if (typeof a.spot === 'string' && !sp) warn(`spot "${a.spot}" not found in set ${sh.set.name} (shot ${sh.si + 1})`);
      const pos = a.at ? toV(a.at) : sp ? toV(sp.pos) : V(0, 0, 6);
      if (a.offset) pos.add(toV(a.offset));
      const base = a.base || (sp?.seat != null ? 'sit' : sp?.bed != null ? 'lie' : 'idle');
      sh.actors[name] = { c, a, pos, yaw: 0, base, baseOpts: { seat: a.seat ?? sp?.seat, bed: a.bed ?? sp?.bed, recline: a.recline ?? sp?.recline }, spotYaw: sp?.yaw, ph: (hash(name + sh.si) % 1000) / 160 };
    }
    for (const [name, A] of Object.entries(sh.actors)) {
      const a = A.a; const f = a.face ?? (A.spotYaw != null ? A.spotYaw : 'front');
      A.yaw = faceYaw(f, A.pos, sh, A.yaw);
      A.moves = []; A.turns = []; A.acts = []; A.exprs = [{ t: -1, e: a.expr || A.c.spec.expr || 'smile' }]; A.bases = [{ t: -1, b: A.base, o: A.baseOpts }]; A.vis = []; A.looks = [];
      let cur = A.pos.clone(), curYaw = A.yaw;
      const list = (a.do || []).map(d => ({ ...d, name: d.do || d.a || d.action }));
      list.forEach(d => d._t = T(d.at, sh)); list.sort((x, y) => x._t - y._t);
      for (const d of list) {
        const t0 = d._t; const n = d.name;
        if (d.expr) A.exprs.push({ t: t0, e: d.expr });
        if (d.eyes) A.looks.push({ t: t0, e: d.eyes });
        if (!n) continue;
        if (['walk', 'run', 'sneak', 'move', 'slide', 'fly'].includes(n)) {
          const to = d.to ? resolveTarget(d.to, sh, cur) : cur.clone().add(V(0, 0, 3)); const dist = to.distanceTo(cur);
          const sp = n === 'run' ? 10 : n === 'sneak' ? 2.2 : n === 'slide' ? 8 : n === 'fly' ? 6 : 4.6; const dur = D(d, sh, t0, Math.max(.25, dist / sp));
          const dir = yawToward(cur, to);
          A.moves.push({ t0, t1: t0 + dur, from: cur.clone(), to, kind: n === 'move' ? 'walk' : n, yaw: dist > .05 ? dir : curYaw, endYaw: d.face != null ? faceYaw(d.face, to, sh, dir) : (dist > .05 ? dir : curYaw) });
          cur = to; curYaw = A.moves[A.moves.length - 1].endYaw; continue;
        }
        if (n === 'turn') { const y = faceYaw(d.to ?? d.face ?? 'front', cur, sh, curYaw); A.turns.push({ t0, t1: t0 + (d.dur ?? .3), from: curYaw, to: y }); curYaw = y; continue; }
        if (['sit', 'stand', 'lie', 'idle', 'float'].includes(n)) { A.bases.push({ t: t0, b: n === 'stand' ? 'idle' : n, o: { seat: d.seat ?? A.baseOpts.seat, bed: d.bed ?? A.baseOpts.bed, recline: d.recline } }); continue; }
        if (['appear', 'vanish', 'hide', 'show'].includes(n)) { A.vis.push({ t: t0, on: n === 'appear' || n === 'show', pop: n === 'appear' || n === 'vanish' }); continue; }
        if (n === 'expr') { A.exprs.push({ t: t0, e: d.face || d.expr || 'smile' }); continue; }
        if (!ACTIONS[n]) { warn(`unknown action "${n}" for ${name} in shot ${sh.si + 1}`); continue; }
        const defDur = { clap: 1.0, wave: 1.2, bow: .6, jump: .55, slam: .5, shrug: .8, yawn: 1.4, fall: .6, faint: .7, spin: .6, nod: .6, headshake: .7, stretch: 1.2, talk: 1.5, gasp: .5, flinch: .4, grab: .5, throw: .5, punch: .35, kick: .45 }[n] ?? 1.0;
        A.acts.push({ n, t0, dur: D(d, sh, t0, defDur), p: d, fade: d.fade ?? (['fall', 'faint', 'spin', 'jump', 'punch', 'kick', 'flinch'].includes(n) ? .03 : .14), hold: !!d.hold });
      }
      A.exprs.sort((x, y) => x.t - y.t); A.looks.sort((x, y) => x.t - y.t);
      // lip sync: talk:true (all words in the shot) or talk:[fromRef, toRef]
      A.talkWin = [];
      if (a.talk) { const t0 = Array.isArray(a.talk) ? T(a.talk[0], sh) : sh.start, t1 = Array.isArray(a.talk) ? T(a.talk[1], sh) : sh.end; A.talkWin = wordWindows(t0, t1); }
      if (a.hold) attachHeld(A, a.hold);
    }
    sh.walkers = 0; sh.crowd = null;
    const ex = sh.extras || {};
    if (ex.walkers != null) sh.walkers = ex.walkers === true ? 6 : ex.walkers;
    else if (sh.set.autoWalkers && !ex.crowd) sh.walkers = sh.set.autoWalkers; // lively by default; "walkers": 0 turns it off
    if (ex.crowd) sh.crowd = planCrowd(ex.crowd, sh);
    sh.props = (sh.props || []).map(p => { const pr = makeProp(p.type, p); if (!pr) { warn(`unknown prop "${p.type}"`); return null; } pr.obj.visible = false; scene.add(pr.obj); const pos = resolvePos(p.at ?? p.spot, sh.set, V(0, 0, 4)); return { pr, spec: p, pos, yaw: p.yaw || 0, mv: p.move ? { to: resolveTarget(p.move.to, sh, pos), t0: T(p.move.at ?? 0, sh), dur: p.move.dur ?? 1 } : null, show: p.from != null ? T(p.from, sh) : null }; }).filter(Boolean);
    sh.fx = (sh.fx || []).map(f => ({ ...f, _t: T(f.at, sh) }));
    sh.cam = sh.camera || autoCam(sh);
  }
}
const AUTOSHOT = ['medium', 'full', 'close', 'cowboy', 'medium', 'wide'];
function autoCam(sh) { const first = Object.keys(sh.actors)[0]; return first ? { on: first, shot: AUTOSHOT[sh.si % AUTOSHOT.length], move: sh.si % 3 === 2 ? 'orbit-right' : 'push', from: ['front', 'front-right', 'front-left'][sh.si % 3] } : { on: [0, 2.5, 0], shot: 'wide', move: 'push' }; }
function faceYaw(f, pos, sh, cur = 0) {
  if (typeof f === 'number') return f;
  if (Array.isArray(f)) return yawToward(pos, V(f[0], 0, f[f.length - 1]));
  if (FACING[f] != null) return FACING[f];
  if (typeof f === 'string' && sh.actors?.[f]) return yawToward(pos, sh.actors[f].pos);
  if (typeof f === 'string' && spotOf(sh.set, f)) return yawToward(pos, toV(spotOf(sh.set, f).pos));
  return cur;
}
function resolveTarget(to, sh, cur) {
  if (Array.isArray(to)) return toV(to);
  if (typeof to === 'string') { if (sh.actors[to]) { const p = sh.actors[to].pos.clone(); const dir = cur.clone().sub(p).setY(0).normalize(); return p.add(dir.multiplyScalar(2.6)); } const sp = spotOf(sh.set, to); if (sp) return toV(sp.pos); }
  if (to && typeof to === 'object' && to.dx != null) return cur.clone().add(V(to.dx || 0, to.dy || 0, to.dz || 0));
  warn(`unknown move target ${JSON.stringify(to)}`); return cur.clone();
}
const HELD = [];
function attachHeld(A, h) {
  const spec = typeof h === 'string' ? { type: h } : h; const pr = makeProp(spec.type, spec); if (!pr) { warn(`unknown held prop ${spec.type}`); return; }
  const arm = spec.arm === 'L' ? A.c.armL : A.c.armR; const hold = pr.hold || { pos: [0, 0, .4], rot: [0, 0, 0] };
  pr.obj.position.set(...hold.pos); pr.obj.rotation.set(...hold.rot); arm.userData.hand.add(pr.obj); pr.obj.visible = false;
  HELD.push(pr); A.held = pr; A.heldArm = spec.arm === 'L' ? 'aL' : 'aR'; A.holdPose = spec.pose !== false;
}
function planCrowd(cs, sh) {
  const n = cs.n || 24, rows = cs.rows || Math.ceil(n / 7), per = Math.ceil(n / rows), sp = cs.spacing || 2.7;
  const center = toV(cs.center || sh.set.crowd?.center || [0, 0, 14]); const yaw = cs.yaw ?? sh.set.crowd?.yaw ?? 180; const r = rng(7 + (cs.seed || 0));
  const members = []; let i = 0;
  const fw = V(Math.sin(deg(yaw)), 0, Math.cos(deg(yaw))), side = V(Math.cos(deg(yaw)), 0, -Math.sin(deg(yaw)));
  for (let row = 0; row < rows; row++) for (let k = 0; k < per && i < n; k++, i++) {
    let x = (k - (per - 1) / 2) * sp + (row % 2) * sp * .45 + (r() - .5) * .5;
    if (cs.aisle && Math.abs(x) < 1.7) x = Math.sign(x || 1) * 1.7 + x * .3;
    const p = center.clone().add(side.clone().multiplyScalar(x)).add(fw.clone().multiplyScalar(-row * 2.4 + (r() - .5) * .5));
    members.push({ c: npc(i + (cs.offset || 0)), pos: p, yaw: yaw + (r() - .5) * 14, ph: r() * 6 });
  }
  const acts = (Array.isArray(cs.do) ? cs.do : []).map(d => ({ n: d.do || d.a, t0: T(d.at, sh), dur: D(d, sh, T(d.at, sh), 1e3), p: d, fade: .12, expr: d.expr })).filter(a => !a.n || ACTIONS[a.n] || warn(`unknown crowd action ${a.n}`));
  return { members, acts, expr: cs.expr || 'smile', tint: cs.tint, face: cs.face };
}

// ============================================================== per-frame actor evaluation
function talking(win, t) { for (const [a, b] of win) if (t >= a && t <= b) return Math.sin((t - a) * 26) > -.2; return false; }
function evalActor(A, t, sh) {
  const c = A.c; let pos = A.pos.clone(), yaw = A.yaw, moving = null;
  for (const m of A.moves) { if (t < m.t0) break; const k = clamp((t - m.t0) / (m.t1 - m.t0)); pos = m.from.clone().lerp(m.to, m.kind === 'slide' ? E.out(k) : m.kind === 'fly' ? E.inout(k) : k); if (t < m.t1) { moving = m; yaw = m.yaw; } else yaw = m.endYaw; }
  for (const tr of A.turns) { if (t < tr.t0) break; let d = ((tr.to - tr.from + 540) % 360) - 180; yaw = tr.from + d * E.inout(clamp((t - tr.t0) / (tr.t1 - tr.t0))); }
  let bs = A.bases[0]; for (const b of A.bases) if (t >= b.t) bs = b;
  const P = REST();
  blend(P, (BASES[bs.b] || BASES.idle)(t, A.ph, bs.o || {}), 1);
  if (moving && moving.kind !== 'fly' && moving.kind !== 'slide') blend(P, (BASES[moving.kind === 'run' ? 'run' : 'walk'])(t, A.ph), clamp(Math.min((t - moving.t0) / .12, (moving.t1 - t) / .12)) || 1);
  if (moving?.kind === 'sneak') blend(P, ACTIONS.sneak(t - moving.t0, 0, {}), 1);
  if (moving?.kind === 'fly') blend(P, BASES.float(t, A.ph), 1);
  let faceOverride = null, talk = talking(A.talkWin, t);
  if (talk || A.talkWin.some(([a, b]) => t >= a - .2 && t <= b + .3)) blend(P, ACTIONS.talk(t - sh.start, 0, { subtle: true }), .55);
  for (const a of A.acts) {
    const lt = t - a.t0; if (lt < 0 || (lt > a.dur + a.fade && !a.hold)) continue;
    const w = a.hold && lt > a.dur ? 1 : Math.min(clamp(lt / Math.max(.01, a.fade)), clamp((a.dur - lt) / Math.max(.01, a.fade)));
    const part = ACTIONS[a.n](lt, clamp(lt / a.dur), a.p, { t, dur: a.dur, ph: A.ph });
    blend(P, part, a.hold && lt > a.dur ? 1 : w);
    if (part._face && w > .5) faceOverride = part._face; if (part._talk && w > .2) talk = talk || Math.sin(t * 17 + A.ph) + .5 * Math.sin(t * 29) > .1;
  }
  if (A.held && A.holdPose && !A.acts.some(a => t >= a.t0 && t <= a.t0 + a.dur)) { const arm = A.heldArm; P[arm][0] = lerp(P[arm][0], -1.0, .85); }
  if (sh.fx.some(f => f.say != null && (f.on === A.c.name) && t >= f._t && t <= f._t + (f.dur ?? 1.4))) talk = talk || Math.sin(t * 17 + A.ph) > 0;
  let vis = !(A.a.hidden || (A.vis.length && A.vis[0].on)), sc = 1; for (const v of A.vis) if (t >= v.t) { vis = v.on; if (v.pop) { const k = clamp((t - v.t) / .22); if (v.on) sc = Math.max(.001, E.back(k)); else if (k < 1) { vis = true; sc = Math.max(.001, 1 - E.in(k)); } } }
  P.scale = sc * (A.a.scale || 1);
  applyPose(c, P);
  c.root.position.copy(pos); c.root.rotation.set(0, deg(yaw), 0); c.root.visible = vis;
  if (c.shadow) c.shadow.visible = P.body[0] === 0 && pos.y < .6;
  let ex = A.exprs[0].e; for (const e of A.exprs) if (t >= e.t) ex = e.e;
  if (faceOverride) ex = faceOverride;
  const blinkP = 2.8 + (A.ph % 1.7); const bt = (t + A.ph) % blinkP; const blink = A.a.blink !== false && bt < .11;
  let look = A.a.eyes || null; for (const l of A.looks) if (t >= l.t) look = l.e;
  if (!look) { const k = Math.floor((t + A.ph * 3) / 1.9); const rr = rng(k * 31 + (A.ph * 100 | 0))(); look = rr < .55 ? null : rr < .75 ? 'left' : rr < .95 ? 'right' : 'up'; }
  applyFace(c, ex, { blink, mouthOpen: talk, look, t });
  const tint = EXPRESSIONS[ex]?.tint; setTint(c, tint || A.a.tint, tint ? .45 : A.a.tint ? .4 : 0);
  if (A.held) A.held.obj.visible = vis;
  A.now = { pos, yaw };
}
function evalCrowd(cr, t, sh) {
  for (const m of cr.members) {
    const c = m.c; c.root.visible = true; const P = REST(); blend(P, BASES.idle(t, m.ph), 1); let ex = cr.expr, talk = false;
    for (const a of cr.acts) { const lt = t - a.t0 - m.ph * .015; if (lt < 0 || lt > a.dur + a.fade) continue; if (a.expr) ex = a.expr; if (!a.n) continue; const w = Math.min(clamp(lt / a.fade), clamp((a.dur - lt) / a.fade)); const part = ACTIONS[a.n](lt + m.ph, clamp(lt / a.dur), a.p, {}); blend(P, part, w); if (part._face) ex = part._face; if (part._talk) talk = true; }
    applyPose(c, P); c.root.position.copy(m.pos); c.root.rotation.set(0, deg(cr.face != null ? faceYaw(cr.face, m.pos, sh, m.yaw) : m.yaw), 0);
    applyFace(c, ex, { blink: ((t + m.ph) % 3.1) < .1, mouthOpen: talk && Math.sin(t * 15 + m.ph) > 0, t });
    const tint = EXPRESSIONS[ex]?.tint || cr.tint; setTint(c, tint, tint ? .5 : 0);
  }
}
function evalWalkers(n, t, set, offset = 0) {
  const zs = set.walkZones || [set.walkZone || { x: [-14, 14], z: [-10, 2] }];
  for (let i = 0; i < n; i++) {
    const z = zs[i % zs.length]; const c = npc(i + offset); const r = rng(500 + i); const zz = z.z[0] + r() * (z.z[1] - z.z[0]); const dir = r() < .5 ? 1 : -1; const sp = 2.2 + r() * 1.4; const span = z.x[1] - z.x[0];
    const x = z.x[0] + (((r() * span + dir * sp * t) % span) + span) % span;
    const P = REST(); blend(P, BASES.walk(t, r()), 1); applyPose(c, P);
    c.root.position.set(x, z.y || 0, zz); c.root.rotation.set(0, dir * Math.PI / 2, 0); c.root.visible = true; applyFace(c, r() < .5 ? 'smile' : 'grin', { t }); setTint(c, null, 0);
  }
}

// ============================================================== camera
const SHOTSIZE = { extreme: { S: 2.4, k: 'head', o: -.1 }, close: { S: 3.8, k: 'head', o: -.5 }, medium: { S: 6.4, k: 'head', o: -1.45 }, cowboy: { S: 8.4, k: 'head', o: -2.4 }, full: { S: 10.5, k: 'feet', o: 3.3 }, wide: { S: 17, k: 'feet', o: 5.2 }, establishing: { S: 34, k: 'feet', o: 9 } };
const FROM = { front: 0, 'front-left': -35, 'front-right': 35, left: -80, right: 80, behind: 180, back: 180, 'behind-left': -150, 'behind-right': 150 };
function anchorOf(name, sh, t) {
  const A = sh.actors[name]; if (!A) return null;
  if (!A.headOff) { evalActor(A, sh.start + .001, sh); A.c.root.updateMatrixWorld(true); const hp = new THREE.Vector3(); A.c.neck.localToWorld(hp.set(0, .6, 0)); A.headOff = hp.sub(A.c.root.position); evalActor(A, t, sh); A.nowT = t; }
  const pos = A.now && A.nowT === t ? A.now.pos : null;
  const p = pos || A.pos; return { feet: p.clone(), head: p.clone().add(A.headOff.clone().multiplyScalar(A.a.scale || 1)), yaw: A.yaw };
}
function targetsOf(on, sh, t) {
  const list = Array.isArray(on) && typeof on[0] !== 'number' ? on : [on];
  const out = [];
  for (const o of list) {
    if (o == null) continue;
    if (Array.isArray(o)) { const p = toV(o); out.push({ feet: p.clone().setY(p.y - 2.6), head: p, yaw: 0 }); continue; }
    if (o === 'crowd' && sh.crowd) { const ms = sh.crowd.members; const c = ms.reduce((a, m) => a.add(m.pos), V()).multiplyScalar(1 / ms.length); out.push({ feet: c, head: c.clone().add(V(0, 4.6, 0)), yaw: sh.crowd.members[0].yaw, spread: 10 }); continue; }
    const a = anchorOf(o, sh, t); if (a) { out.push(a); continue; }
    const sp = spotOf(sh.set, o); if (sp) { const p = toV(sp.pos); out.push({ feet: p, head: p.clone().add(V(0, 4.6, 0)), yaw: sp.yaw || 0 }); continue; }
    warn(`camera target "${o}" not found in shot ${sh.si + 1}`);
  }
  if (!out.length) out.push({ feet: V(0, 0, 5), head: V(0, 4.6, 5), yaw: 0 });
  return out;
}
function frameShot(spec, sh, t, fovIn) {
  const tg = targetsOf(spec.on ?? Object.keys(sh.actors)[0] ?? 'crowd', sh, t);
  const feet = tg.reduce((a, x) => a.add(x.feet), V()).multiplyScalar(1 / tg.length);
  const head = tg.reduce((a, x) => a.add(x.head), V()).multiplyScalar(1 / tg.length);
  let spread = 0; for (const a of tg) for (const b of tg) spread = Math.max(spread, Math.hypot(a.feet.x - b.feet.x, a.feet.z - b.feet.z)); spread = Math.max(spread, tg[0].spread || 0);
  const size = SHOTSIZE[spec.shot || 'full'] || (warn(`unknown shot size "${spec.shot}"`), SHOTSIZE.full);
  let S = size.S; if (tg.length > 1 || spread) S = Math.max(S, (spread + 4.6) / ASPECT);
  const fov = fovIn ?? spec.fov ?? 50;
  const d = (S / 2) / Math.tan(deg(fov / 2));
  const look = size.k === 'head' ? head.clone().add(V(0, size.o, 0)) : feet.clone().add(V(0, Math.min(size.o, S * .36), 0));
  if (size.k === 'head' && tg.length > 1) look.y = head.y + size.o;
  const baseYaw = spec.yaw ?? (tg.length === 1 ? tg[0].yaw : 0);
  const yaw = baseYaw + (typeof spec.from === 'number' ? spec.from : FROM[spec.from || 'front'] ?? 0) + (spec.side ?? 8);
  const ang = spec.angle || 'eye';
  let dy = { eye: .06 * d, low: -.42 * d, high: .5 * d, top: 1.1 * d, worm: -look.y + .5, drone: 1.6 * d }[ang] ?? .06 * d;
  let camY = look.y + dy; if (ang === 'low') camY = Math.max(feet.y + .7, camY);
  const horiz = Math.sqrt(Math.max(d * d * .2, d * d - (camY - look.y) ** 2));
  const pos = V(look.x + Math.sin(deg(yaw)) * horiz, camY, look.z + Math.cos(deg(yaw)) * horiz);
  if (spec.look) look.add(toV(spec.look)); if (spec.offset) pos.add(toV(spec.offset));
  return { pos, look, fov, S };
}
function applyMove(F, spec, u) {
  const move = spec.move || 'push'; const a = spec.amount ?? ({ push: .22, pull: .22, static: .04, 'zoom-in': .2, 'zoom-out': .2, 'crane-up': .5, 'crane-down': .5, 'track-left': .5, 'track-right': .5, 'orbit-left': .5, 'orbit-right': .5, handheld: 1, rise: .6, follow: 0 }[move] ?? .2);
  const e = (E[spec.ease || 'sine'] || E.sine)(u); const off = F.pos.clone().sub(F.look);
  const perp = V(off.z, 0, -off.x).normalize();
  switch (move) {
    case 'push': case 'static': case 'drift': case 'follow': F.pos = F.look.clone().add(off.multiplyScalar(lerp(1 + a / 2, 1 - a / 2, e))); break;
    case 'pull': F.pos = F.look.clone().add(off.multiplyScalar(lerp(1 - a / 2, 1 + a / 2, e))); break;
    case 'zoom-in': F.fov *= lerp(1, 1 - a, e); break;
    case 'zoom-out': F.fov *= lerp(1 - a, 1, e); break;
    case 'crane-up': case 'crane-down': case 'rise': { const k = a * F.S * .5 * (move === 'crane-down' ? -1 : 1); F.pos.y += lerp(-k, k, e); F.look.y += lerp(-k, k, e) * (move === 'rise' ? .8 : .25); F.pos.y = Math.max(.4, F.pos.y); break; }
    case 'track-left': case 'track-right': { const k = a * F.S * .9 * (move === 'track-right' ? 1 : -1); const o = perp.multiplyScalar(lerp(-k, k, e)); F.pos.add(o); F.look.add(o); break; }
    case 'orbit-left': case 'orbit-right': { const ang = deg(a * 45) * (move === 'orbit-right' ? 1 : -1) * lerp(-1, 1, e); const c = Math.cos(ang), s = Math.sin(ang); F.pos = F.look.clone().add(V(off.x * c + off.z * s, off.y, -off.x * s + off.z * c)); break; }
    case 'handheld': break;
    default: warn(`unknown camera move "${move}"`);
  }
  return F;
}
function cameraFor(sh, t) {
  const spec = sh.cam; const u = inv(sh.start, sh.end, t);
  if (spec.raw) { const a = spec.raw.from, b = spec.raw.to || a; const k = (E[spec.ease || 'sine'])(u); const F = { pos: toV(a.pos).lerp(toV(b.pos), k), look: toV(a.look).lerp(toV(b.look), k), fov: lerp(a.fov || 50, b.fov || a.fov || 50, k), S: spec.raw.S || 8 }; return finishCam(F, sh, t, spec); }
  // "follow": re-frame every frame on the moving subject; otherwise frame once at shot start (stable composition) and move
  const tf = spec.move === 'follow' || spec.follow ? t : sh.start + .001;
  let F = applyMove(frameShot(spec, sh, tf), spec, u);
  if (spec.whip) { const w = spec.whip, t0 = T(w.at, sh), dur = w.dur ?? .26; const B = applyMove(frameShot({ ...spec, ...w, on: w.to ?? w.on, move: w.move || 'push' }, sh, tf), { ...spec, move: w.move || 'push' }, u); const k = E.inout(inv(t0, t0 + dur, t)); if (k > 0) { F.pos.lerp(B.pos, k); F.look.lerp(B.look, k); F.fov = lerp(F.fov, B.fov, k); F.S = lerp(F.S, B.S, k); F.fov *= 1 + .12 * Math.sin(k * Math.PI); } }
  if (spec.crash) { const c = spec.crash, t0 = T(c.at, sh), dur = c.dur ?? .36; const C = frameShot({ ...spec, on: c.on ?? spec.on, shot: c.shot || 'close', angle: 'eye', from: c.from ?? spec.from }, sh, tf); const k = E.in(inv(t0, t0 + dur, t)); if (k > 0) { const y = lerp(F.pos.y, C.pos.y, Math.pow(k, 3)); F.pos.lerp(C.pos, k); F.pos.y = Math.max(y, C.pos.y); F.look.lerp(C.look, k); F.fov = lerp(F.fov, C.fov * .95, k); F.S = lerp(F.S, C.S, k); if (t > t0 + dur) { const st = t - t0 - dur; F.settle = .06 * Math.exp(-st * 10) * Math.sin(st * 60); } } }
  return finishCam(F, sh, t, spec);
}
function finishCam(F, sh, t, spec) {
  const bd = sh.set.bounds;
  if (bd && !spec.raw) { const dv = F.pos.clone().sub(F.look); let k = 1; for (const [ax, i] of [['x', 0], ['y', 1], ['z', 2]]) { const lo = bd[ax][0], hi = bd[ax][1], p = F.look[ax] + dv[ax]; if (p > hi && dv[ax] > 1e-6) k = Math.min(k, (hi - F.look[ax]) / dv[ax]); if (p < lo && dv[ax] < -1e-6) k = Math.min(k, (lo - F.look[ax]) / dv[ax]); void i; } k = clamp(k, .2, 1); if (k < 1) { F.pos = F.look.clone().add(dv.multiplyScalar(k)); F.fov = Math.min(68, 2 * Math.atan(Math.tan(deg(F.fov / 2)) / k) * 180 / Math.PI); } }
  let fov = F.fov, shake = 0;
  for (const f of sh.fx) {
    if (f.punch != null && t >= f._t) fov *= 1 - (f.punch === true ? .18 : f.punch) * E.out(clamp((t - f._t) / .13));
    if (f.shake != null && t >= f._t) { const dur = f.dur ?? .3, k = (t - f._t) / dur; if (k < 1) shake += (f.shake === true ? .1 : f.shake) * Math.pow(1 - k, 2); }
  }
  // subtle always-on handheld drift keeps every frame alive (style.drift 0 turns it off)
  const dr = (spec.handheld ? 2.5 : 1) * (style.drift ?? 1) * F.S * .004; F.pos.add(V(noise1(t * 1.1, 1) * dr, noise1(t * .9, 2) * dr * .7, 0));
  camera.position.copy(F.pos); camera.fov = fov; camera.updateProjectionMatrix();
  if (shake) { camera.position.x += Math.sin(t * 97.3) * shake + Math.sin(t * 41.1) * shake * .6; camera.position.y += Math.sin(t * 83.7 + 1) * shake; }
  if (F.settle) camera.position.y += F.settle;
  camera.lookAt(F.look); if (shake) camera.rotateZ(Math.sin(t * 61.7) * shake * .04);
  if (spec.roll || spec.dutch) camera.rotateZ(deg(spec.roll ?? (spec.dutch === true ? 9 : spec.dutch)));
  const span = clamp(F.S * 1.7, 12, 46); sun.target.position.copy(F.look).setY(0); sun.position.copy(sun.target.position).add(curSunDir.clone().multiplyScalar(60));
  const sc = sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix();
  // depth of field: focus on the framed subject; strength grows as the shot tightens
  const focus = camera.position.distanceTo(F.look); const k = spec.dof === false ? 0 : (spec.dof ?? 1) * (style.dof ?? 1);
  dof.u.focus.value = focus; dof.u.amount.value = k * clamp(Math.pow(4.2 / F.S, 1.25), .06, 1.2); dof.enabled = k > 0;
  return F;
}

// ============================================================== moods (sky, light, fog, env)
let curSunDir = V(14, 26, 18).normalize(); let curMood = null, curSetForMood = null;
const MOODS = {
  day: { top: '#1f63e6', hor: '#93c6ff', bot: '#7fb2e8', envGround: '#6f8f5a', fog: ['#a2cbf7', 160, 950], hemi: ['#d8ecff', '#6f7a52', .95], sun: ['#fff1d6', 3.3, [14, 22, 16]], stars: 0, clouds: ['#ffffff', .95], bloom: [.18, .95], exp: .97, env: .8 },
  golden: { top: '#3d6fd6', hor: '#ffd9a0', bot: '#e8b080', envGround: '#7a6a40', fog: ['#f3d2a8', 90, 600], hemi: ['#ffe2c0', '#6a5a40', .9], sun: ['#ffcf8a', 3.6, [-20, 10, 18]], stars: 0, clouds: ['#ffe6c8', 1], bloom: [.35, .88], exp: 1.02, env: .8 },
  sunset: { top: '#2e2a78', hor: '#ff9a5c', bot: '#d97a50', envGround: '#5a4050', fog: ['#f0a070', 70, 480], hemi: ['#ffd2b0', '#5a4050', .8], sun: ['#ffa060', 3.0, [-24, 7, 14]], stars: 0, clouds: ['#ffb898', 1], bloom: [.45, .85], exp: 1.0, env: .7 },
  overcast: { top: '#8a9bb0', hor: '#c9d3de', bot: '#a8b3c0', envGround: '#6a7060', fog: ['#c2ccd8', 60, 420], hemi: ['#dde4ee', '#6a6a60', 1.3], sun: ['#e8eef6', 1.2, [6, 26, 10]], stars: 0, clouds: ['#c8d0da', 1], bloom: [.2, .95], exp: 1.05, env: 1.1 },
  storm: { top: '#2a3040', hor: '#5a6474', bot: '#3a4250', envGround: '#30342c', fog: ['#4a5462', 40, 300], hemi: ['#8a96aa', '#2a2a26', 1.0], sun: ['#aab8d0', .8, [6, 26, 10]], stars: 0, clouds: ['#5a6272', 1], bloom: [.3, .9], exp: 1.0, env: .8 },
  night: { top: '#03061a', hor: '#13235a', bot: '#081130', envGround: '#0a0e20', fog: ['#0a1430', 50, 420], hemi: ['#3a52a8', '#0a0d18', .9], sun: ['#8fa8ff', .7, [-10, 26, 12]], stars: 1, clouds: ['#2a3870', .5], bloom: [.42, .8], exp: 1.08, env: .55 },
  dark: { top: '#05060a', hor: '#0b0f18', bot: '#05060a', envGround: '#05060a', fog: ['#06080e', 30, 160], hemi: ['#3a4a6a', '#08080a', .5], sun: ['#8fa8ff', .25, [-10, 26, 12]], stars: 0, clouds: ['#000', 0], bloom: [.38, .82], exp: 1.05, env: .25 },
};
function setMood(mood, set) {
  if (mood === curMood && set === curSetForMood) return; curMood = mood; curSetForMood = set;
  const m = MOODS[mood] || (warn(`unknown mood "${mood}" (use ${Object.keys(MOODS).join(', ')})`), MOODS.day);
  skyU.top.value.set(m.top); skyU.hor.value.set(m.hor); skyU.bot.value.set(m.bot); skyU.sunCol.value.set(m.sun[0]); skyU.sunAmt.value = mood === 'night' || mood === 'dark' || mood === 'overcast' || mood === 'storm' ? 0 : 1;
  curSunDir = V(...m.sun[2]).normalize(); skyU.sunDir.value.copy(curSunDir);
  scene.fog.color.set(set.fog?.[0] || m.fog[0]); scene.fog.near = set.fog?.[1] ?? m.fog[1]; scene.fog.far = set.noSky ? 3000 : (set.fog?.[2] ?? m.fog[2]);
  hemi.color.set(m.hemi[0]); hemi.groundColor.set(set.interior && !set.noSky ? '#b9ab92' : m.hemi[1]); hemi.intensity = m.hemi[2] * (set.interior ? (set.ambient ?? .9) : 1);
  sun.color.set(m.sun[0]); sun.intensity = m.sun[1] * (set.interior ? (set.sunIn ?? .5) : 1);
  scene.environment = envFor(mood, m); scene.environmentIntensity = m.env * (set.interior ? (set.envIn ?? .8) : 1);
  stars.visible = !!m.stars && !set.noSky; moon.visible = mood === 'night' && !set.noSky; clouds.visible = m.clouds[1] > 0 && !set.noSky && !set.noClouds;
  for (const s of clouds.children) { s.material.color.set(m.clouds[0]); s.material.opacity = m.clouds[1]; }
  sky.visible = !set.noSky; scene.background = set.noSky ? new THREE.Color(set.bg || '#000') : null;
  bloom.strength = m.bloom[0] * (set.bloom ?? 1); bloom.threshold = m.bloom[1]; renderer.toneMappingExposure = m.exp * (set.exposure ?? 1);
  camLight.intensity = mood === 'night' ? (set.interior ? 3 : 5) : mood === 'dark' ? 2.5 : 0;
  const nl = set.nightLight; if ((mood === 'night' || mood === 'dark') && nl) { nightFill.position.set(...nl.pos); nightFill.color.set(nl.color); nightFill.intensity = nl.intensity; } else nightFill.intensity = 0;
  set.setMood?.(mood);
}
function moodAt(sh, t) {
  let m = sh.mood || sh.set.defaultMood || 'day';
  for (const f of sh.fx) {
    if (f.mood && t >= f._t) m = f.mood;
    if (f.flicker && t >= f._t) { const until = f.until != null ? T(f.until, sh) : sh.end; if (t < until) { const seq = f.flicker, every = f.every || .22; m = seq[Math.floor((t - f._t) / every) % seq.length]; } else m = f.end || f.flicker[f.flicker.length - 1]; }
  }
  return m;
}

// ============================================================== scene state per frame
let lastShot = null;
const bulbs = new Map();
function stageFrame(t) {
  const sh = SHOTS.find(s => t >= s.start && t < s.end) || SHOTS[SHOTS.length - 1];
  if (lastShot !== sh) {
    for (const s of SHOTS) { s.set.group.visible = false; s.props.forEach(p => p.pr.obj.visible = false); }
    for (const c of Object.values(CAST)) c.root.visible = false; for (const c of NPCS) c.root.visible = false;
    for (const b of bulbs.values()) b.obj.visible = false; for (const p of HELD) p.obj.visible = false;
    sh.set.group.visible = true; lastShot = sh;
  }
  for (const A of Object.values(sh.actors)) { evalActor(A, t, sh); A.nowT = t; }
  for (const c of NPCS) c.root.visible = false;
  if (sh.walkers) evalWalkers(sh.walkers, t, sh.set, sh.crowd ? sh.crowd.members.length : 0);
  if (sh.crowd) evalCrowd(sh.crowd, t, sh);
  for (const p of sh.props) { let pos = p.pos.clone(); if (p.mv) { const k = E.inout(inv(p.mv.t0, p.mv.t0 + p.mv.dur, t)); pos.lerp(p.mv.to, k); } p.pr.obj.position.copy(pos); p.pr.obj.rotation.y = deg(p.yaw); p.pr.obj.visible = p.show == null || t >= p.show; if (p.spec.spin) p.pr.obj.rotation.y += t * p.spec.spin; if (p.spec.bob) p.pr.obj.position.y += Math.sin(t * 2.2) * p.spec.bob; p.pr.update?.(t); }
  sh.set.update?.(t);
  for (const A of Object.values(sh.actors)) A.held?.update?.(t);
  for (const s of clouds.children) { const a = s.userData.a + t * .0016; s.position.x = Math.cos(a) * s.userData.d; s.position.z = Math.sin(a) * s.userData.d; }
  for (const f of sh.fx) if (f.bulb) { const key = sh.si + ':' + f.bulb + ':' + f._t; if (!bulbs.has(key)) { const b = makeProp('bulb'); scene.add(b.obj); bulbs.set(key, b); } const b = bulbs.get(key); const A = sh.actors[f.bulb]; if (!A) { warn(`bulb target ${f.bulb} missing`); continue; } const on = t >= f._t; b.obj.visible = on; if (on) { const hp = A.c.neck.localToWorld(V(0, 2.1, 0)); const k = inv(f._t, f._t + .45, t); b.obj.position.copy(hp); b.obj.position.y += .25 * Math.sin((t - f._t) * 9) * (1 - inv(f._t, f._t + .6, t)); b.obj.scale.setScalar(Math.max(.001, E.elastic(k) * .72)); } }
  setMood(moodAt(sh, t), sh.set);
  const F = cameraFor(sh, t);
  if (sh.walkers) { const fd = camera.position.distanceTo(F.look); const off = sh.crowd ? sh.crowd.members.length : 0; for (let i = 0; i < sh.walkers; i++) { const c = NPCS[i + off]; if (c && c.root.visible && camera.position.distanceTo(c.root.position) < fd + 1.5) c.root.visible = false; } }
  scene.updateMatrixWorld(true);
  return { sh, F };
}

// ============================================================== compositor
const out = document.createElement('canvas'); out.width = W; out.height = H; const ctx = out.getContext('2d');
const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; const tctx = tmp.getContext('2d');
const grade = `saturate(${style.saturate ?? 1.25}) contrast(${style.contrast ?? 1.08}) brightness(${style.brightness ?? 1.0})`;
const toScreen = (v) => { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H, z: p.z }; };
const handsOf = (A) => A.c.armL.localToWorld(V(0, -1.9, 0)).add(A.c.armR.localToWorld(V(0, -1.9, 0))).multiplyScalar(.5);
const headOf = (A) => A.c.neck.localToWorld(V(0, 1.25, 0));
function blurWindows(sh) { const w = []; const c = sh.cam; if (c.whip) { const t0 = T(c.whip.at, sh); w.push([t0 - .02, t0 + (c.whip.dur ?? .26) + .02]); } if (c.crash) { const t0 = T(c.crash.at, sh); w.push([t0, t0 + (c.crash.dur ?? .36)]); } if (sh.blur) w.push([T(sh.blur[0], sh), T(sh.blur[1], sh)]); return w; }
const CAPSTYLE = OV.captionStyle(style.caption || {});

function frame(i) {
  const t = i / FPS; const sh0 = SHOTS.find(s => t >= s.start && t < s.end) || SHOTS[SHOTS.length - 1];
  const blurOn = blurWindows(sh0).some(([a, b]) => t >= a && t <= b) && SCALE >= 1;
  ctx.filter = grade; ctx.globalAlpha = 1;
  if (blurOn) { const N = style.blurSamples || 8, shut = (1 / FPS) * .9; for (let j = 0; j < N; j++) { const tj = clamp(t + (j / (N - 1) - .5) * shut, sh0.start, sh0.end - 1e-4); stageFrame(tj); composer.render(); ctx.globalAlpha = 1 / (j + 1); ctx.drawImage(renderer.domElement, 0, 0); } ctx.globalAlpha = 1; }
  else { stageFrame(t); composer.render(); ctx.drawImage(renderer.domElement, 0, 0); }
  const { sh } = blurOn ? stageFrame(t) : { sh: sh0 };
  ctx.filter = 'none';
  const age = t - sh.start; const tin = typeof sh.in === 'string' ? { type: sh.in } : (sh.in || {});
  if (tin.type === 'zoom' && age < .18) { tctx.drawImage(out, 0, 0); const k = 1 - age / .18; for (let j = 1; j <= 5; j++) { const s = 1 + .05 * j * k; ctx.globalAlpha = .22 * k; ctx.drawImage(tmp, W / 2 - W * s / 2, H / 2 - H * s / 2, W * s, H * s); } ctx.globalAlpha = 1; }
  if (tin.type === 'whip' && age < .14) { tctx.drawImage(out, 0, 0); const k = 1 - age / .14; for (let j = 1; j <= 6; j++) { ctx.globalAlpha = .2 * k; ctx.drawImage(tmp, -j * 24 * k, 0); } ctx.globalAlpha = 1; }
  if (tin.type === 'glitch' && age < .16) { tctx.drawImage(out, 0, 0); const r = rng(Math.floor(t * 60)); for (let j = 0; j < 9; j++) { const y = r() * H, h = 10 + r() * 60, dx = (r() - .5) * 60; ctx.drawImage(tmp, 0, y, W, h, dx, y, W, h); } ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .35; ctx.drawImage(tmp, 8, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  for (const f of sh.fx) if (f.stamp != null || f.sticker != null && f.slam) { const a = t - f._t; if (a >= .1 && a < .28) { tctx.drawImage(out, 0, 0); const k = 12 * Math.pow(1 - (a - .1) / .18, 2); ctx.drawImage(tmp, Math.sin(t * 190) * k - W * .02, Math.cos(t * 170) * k - H * .02, W * 1.04, H * 1.04); } }
  if (sh.tint || style.tint) { ctx.fillStyle = sh.tint || style.tint; ctx.globalCompositeOperation = 'soft-light'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
  OV.vignette(ctx, W, H, style.vignette ?? .3);
  const S2 = SCALE; ctx.save(); ctx.scale(S2, S2); const W2 = W / S2, H2 = H / S2; const scr = (v) => { const p = toScreen(v); return { x: p.x / S2, y: p.y / S2 }; };
  for (const A of Object.values(sh.actors)) for (const a of A.acts) { if (a.n === 'clap' && a.p.burst) for (const tt of clapTimes(a.t0, a.dur, a.p.rate || 4.5).slice(0, a.p.burst === 'all' ? 99 : 2)) OV.drawBurst(ctx, t, tt, scr(handsOf(A))); }
  for (const f of sh.fx) {
    const A = f.on ? sh.actors[f.on] : null;
    if (f.burst) { const B = sh.actors[f.burst]; if (B) OV.drawBurst(ctx, t, f._t, scr(handsOf(B))); }
    if (f.sparkle) { const B = sh.actors[f.sparkle]; const p = B ? headOf(B).add(V(0, .2, 0)) : toV(f.sparkle); OV.drawSparkles(ctx, t, f._t, scr(p)); }
    if (f.glint) { const B = sh.actors[f.glint]; const p = B ? B.c.neck.localToWorld(V(.5, .9, .7)) : toV(f.glint); OV.drawGlint(ctx, t, f._t, scr(p)); }
    if (f.icon && A) OV.drawFloatIcon(ctx, t, f._t, f.dur ?? 1.2, scr(headOf(A)), f.icon, f.size || 90);
    if (f.icon && !A && f.pos) OV.drawFloatIcon(ctx, t, f._t, f.dur ?? 1.2, { x: f.pos[0] * W2, y: f.pos[1] * H2 }, f.icon, f.size || 110);
    if (f.say != null && A) OV.drawBubble(ctx, W2, H2, t, f._t, f.dur ?? 1.4, scr(headOf(A)), f.say, f);
  }
  for (const f of sh.fx) if (f.stamp != null) OV.drawStamp(ctx, W2, H2, t, f._t, typeof f.stamp === 'string' ? { text: f.stamp } : f.stamp);
  for (const f of sh.fx) if (f.sign != null) { const o = typeof f.sign === 'string' ? { text: f.sign } : f.sign; const until = f.until != null ? T(f.until, sh) : 1e9; if (t < until) OV.drawSign(ctx, W2, H2, t, f.instant ? f._t - 1 : f._t, o); }
  for (const f of sh.fx) if (f.sticker != null) { const until = f.until != null ? T(f.until, sh) : f.dur != null ? f._t + f.dur : sh.end; let p = null; if (f.on && sh.actors[f.on]) { const hp = scr(headOf(sh.actors[f.on])); p = { x: hp.x + (f.dx ?? 0) * W2, y: hp.y + (f.dy ?? -.09) * H2 }; } OV.drawSticker(ctx, W2, H2, t, f._t, until, f, p); }
  for (const f of sh.fx) if (f.pop != null) { const until = f.until != null ? T(f.until, sh) : f.dur != null ? f._t + f.dur : sh.end; OV.drawPopWord(ctx, W2, H2, t, f._t, until, f); }
  if (sh.captions !== false && style.captions !== false) { const l = CHUNKS.find(l => t >= l.capStart && t < l.capEnd); if (l) OV.drawCaption(ctx, W2, H2, l, t, WORDS, CAPSTYLE); }
  for (const f of sh.fx) if (f.title) OV.drawTitle(ctx, W2, H2, t, f._t, f.dur ?? 1.0, typeof f.title === 'string' ? { text: f.title, style: f.style, bg: f.bg, color: f.color, size: f.size } : f.title);
  if (tin.type === 'flash') OV.flash(ctx, W2, H2, 1 - clamp(age / .15));
  if (tin.type === 'fade') OV.flash(ctx, W2, H2, 1 - clamp(age / (tin.dur || .3)), '#000');
  const tout = typeof sh.out === 'string' ? { type: sh.out } : (sh.out || {}); if (tout.type === 'fade') OV.flash(ctx, W2, H2, clamp((t - (sh.end - (tout.dur || .3))) / (tout.dur || .3)), '#000');
  for (const f of sh.fx) { if (f.flash && t >= f._t) OV.flash(ctx, W2, H2, 1 - clamp((t - f._t) / .15), f.color || '#ffffff'); if (f.fade && t >= f._t) OV.flash(ctx, W2, H2, f.fade === 'out' ? clamp((t - f._t) / (f.dur || .4)) : 1 - clamp((t - f._t) / (f.dur || .4)), '#000'); }
  ctx.restore();
  return out.toDataURL('image/jpeg', Number(Q.get('q') || .93));
}

// ============================================================== sound events, music cues, ambience (for the mixer)
function events() {
  const ev = []; const add = (t, sfx, gain = 1, why = '') => { if (sfx && t >= 0 && t <= DURATION) ev.push({ t: +t.toFixed(3), sfx, gain: +(+gain).toFixed(3), why }); };
  const pick = (f, def, g = 1) => { if (f.sfx === false) return; add(f._t + (f.sfxOffset || 0), f.sfx || def, (f.gain ?? 1) * g, Object.keys(f).find(k => !k.startsWith('_') && k !== 'at') || ''); };
  SHOTS.forEach((sh, si) => {
    if (si > 0 && style.cutSfx) add(sh.start, style.cutSfx === true ? 'swish_soft' : style.cutSfx, style.cutGain ?? .25, 'cut');
    const tin = typeof sh.in === 'string' ? sh.in : sh.in?.type; if (tin) add(sh.start, { flash: 'flash', zoom: 'whoosh', whip: 'whoosh', glitch: 'glitch', fade: null }[tin], .8, 'transition');
    for (const f of sh.fx) {
      if (f.mood) pick(f, f.mood === 'night' || f.mood === 'dark' ? 'night_hit' : 'day_chime', f.mood === 'night' ? 1 : .7);
      if (f.flicker) { const until = f.until != null ? T(f.until, sh) : sh.end, every = f.every || .22; for (let tt = f._t, k = 0; tt < until - .01; tt += every, k++) add(tt, f.sfx || 'flicker', .5, 'flicker'); }
      if (f.punch != null) pick(f, 'swish', .6); if (f.shake != null && (f.shake === true || f.shake >= .08)) pick(f, 'impact', clamp((f.shake === true ? .1 : f.shake) * 7, .4, 1));
      if (f.sign != null && !f.instant) pick(f, 'pop'); if (f.stamp != null) pick(f, 'stamp'); if (f.bulb) pick(f, 'ding'); if (f.sparkle || f.glint) pick(f, 'sparkle', .8);
      if (f.sticker != null) pick(f, f.slam ? 'impact' : (OV.STICKER_SFX[f.sticker] || 'pop'), .85);
      if (f.pop != null) pick(f, 'pop', .8);
      if (f.icon) pick(f, { zzz: 'snore', exclaim: 'alert', question: 'boop', heart: 'pop_small', anger: 'grr' }[f.icon] || 'pop_small', .8);
      if (f.say != null) pick(f, 'blip', .5); if (f.title) pick(f, (f.style || f.title.style) === 'banner' ? 'pop' : 'whoosh', .8);
      if (f.flash) pick(f, 'flash');
      if (f.sfx && !['mood', 'flicker', 'punch', 'shake', 'sign', 'stamp', 'bulb', 'sparkle', 'glint', 'icon', 'say', 'title', 'flash', 'sticker', 'pop'].some(k => f[k] != null)) add(f._t, f.sfx, f.gain ?? 1, 'sfx');
    }
    if (sh.cam.whip) add(T(sh.cam.whip.at, sh), 'whoosh', 1, 'whip');
    if (sh.cam.crash) { const t0 = T(sh.cam.crash.at, sh); add(t0 - .05, 'whoosh_long', 1, 'crash'); add(t0 + (sh.cam.crash.dur ?? .36), 'impact', .8, 'crash'); }
    for (const A of Object.values(sh.actors)) {
      for (const a of A.acts) {
        if (a.p.sfx === false) continue; const g = a.p.gain ?? 1;
        if (a.n === 'clap') clapTimes(a.t0, a.dur, a.p.rate || 4.5).forEach(tt => add(tt, a.p.sfx || 'clap', .9 * g, 'clap'));
        if (a.n === 'slam') slamTimes(a.t0, a.dur, a.p.times || 1).forEach(tt => add(tt, a.p.sfx || 'impact', .9 * g, 'slam'));
        if (a.n === 'jump') add(a.t0, a.p.sfx || 'boing', .7 * g, 'jump');
        if (a.n === 'fall' || a.n === 'faint') add(a.t0 + a.dur * .62, a.p.sfx || 'thud', g, a.n);
        if (a.n === 'spin') add(a.t0, a.p.sfx || 'whoosh', .7 * g, 'spin');
        if (a.n === 'punch' || a.n === 'kick') add(a.t0 + a.dur * .5, a.p.sfx || 'punch', g, a.n);
        if (a.n === 'gasp') add(a.t0, a.p.sfx || 'gasp_hit', .6 * g, 'gasp');
        if (a.p.sfx && !['clap', 'slam', 'jump', 'fall', 'faint', 'spin', 'punch', 'kick', 'gasp'].includes(a.n)) add(a.t0, a.p.sfx, g, a.n);
      }
      for (const v of A.vis) if (v.pop) add(v.t, v.on ? 'pop' : 'poof', .8, 'appear');
      for (const m of A.moves) { if (m.kind === 'slide' || m.kind === 'fly') add(m.t0, 'whoosh', .6, m.kind); if (m.kind === 'walk' || m.kind === 'run') stepTimes(m.t0, m.t1, m.kind === 'run' ? 2.8 : 1.7).forEach((tt, k) => add(tt, 'step', (m.kind === 'run' ? .5 : .32) * (k % 2 ? .85 : 1), 'step')); }
    }
    if (sh.crowd) for (const a of sh.crowd.acts) { if (a.n === 'clap' && a.p.sfx !== false) add(a.t0, a.p.sfx || 'applause', a.p.gain ?? 1, 'crowd clap'); if (a.n === 'cheer' && a.p.sfx !== false) add(a.t0, a.p.sfx || 'cheer', .8, 'crowd cheer'); if ((a.n === 'scared' || a.n === 'panic') && a.p.sfx !== false) add(a.t0, a.p.sfx || 'crowd_gasp', .7, 'crowd gasp'); if (a.p.sfx && !['clap', 'cheer', 'scared', 'panic'].includes(a.n)) add(a.t0, a.p.sfx, a.p.gain ?? 1, 'crowd'); }
  });
  ev.sort((a, b) => a.t - b.t);
  // music cues: story.music = [{ "at": "c0", "mood": "mystery" }, ...] (at = chunk ref "cN" or seconds)
  const mus = (story.music || [{ at: 0, mood: 'mystery' }]).map(m => ({ t: typeof m.at === 'number' ? m.at : /^c\d+$/.test(String(m.at)) ? (CHUNKS[+String(m.at).slice(1)]?.start ?? 0) : 0, mood: m.mood || 'mystery', gain: m.gain ?? 1 })).sort((a, b) => a.t - b.t);
  if (mus.length) mus[0].t = 0;
  const amb = SHOTS.map(sh => ({ t0: +sh.start.toFixed(3), t1: +sh.end.toFixed(3), amb: sh.ambience ?? (sh.set.ambience ? sh.set.ambience(sh.mood || sh.set.defaultMood || 'day') : null) }));
  return { duration: DURATION, sfx: ev, music: mus, ambience: amb };
}

// ============================================================== boot
makePlans();
for (const sh of SHOTS) { stageFrame((sh.start + sh.end) / 2); renderer.compile(scene, camera); }
lastShot = null;
await document.fonts.load("900 50px 'Caption'"); await document.fonts.load("400 50px 'Sticker'"); await document.fonts.load("900 50px 'BS Black'");
window.ENGINE = {
  nanCheck: () => { const bad = []; scene.traverse(o => { if (o.geometry && o.geometry.attributes.position) { const a = o.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) if (Number.isNaN(a[i])) { let p = o, path = []; while (p) { path.push(p.name || p.type); p = p.parent; } bad.push(o.geometry.type + ' ' + JSON.stringify(o.geometry.parameters || {}) + ' <- ' + path.slice(0, 4).join('/')); break; } } }); return bad.slice(0, 10); },
  debugCam: (t) => { const { sh, F } = stageFrame(t); return { shot: sh.si, pos: F.pos.toArray().map(v => +v.toFixed(2)), look: F.look.toArray().map(v => +v.toFixed(2)), fov: +F.fov.toFixed(1), S: F.S }; },
  info: () => ({ fps: FPS, frames: FRAMES, duration: DURATION, width: story.width || 720, height: story.height || 1280, renderWidth: W, renderHeight: H, timing: CH.source || 'file', shots: SHOTS.map(s => ({ i: s.si, start: +s.start.toFixed(3), end: +s.end.toFixed(3), len: +(s.end - s.start).toFixed(2), set: s.set.name, c: [s.c0, s.c1], text: s.lines_.map(l => l.text).join(' ') })), warnings, library: { sets: Object.keys(SETS), props: Object.keys(PROPS), actions: Object.keys(ACTIONS), expressions: Object.keys(EXPRESSIONS), presets: Object.keys(PRESETS), stickers: OV.STICKERS, icons: OV.ICONS, moods: Object.keys(MOODS) } }),
  events, frame,
  frameAt: (t) => frame(Math.round(t * FPS)),
  sheet: (times, cols = 6, tw = 240) => {
    const th = Math.round(tw * H / W), rows = Math.ceil(times.length / cols); const c = document.createElement('canvas'); c.width = cols * tw; c.height = rows * th; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    times.forEach((tt, k) => { frame(Math.round(tt * FPS)); const x = (k % cols) * tw, y = Math.floor(k / cols) * th; g.drawImage(out, x, y, tw, th); const sh = SHOTS.find(s => tt >= s.start && tt < s.end); g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x, y, 104, 22); g.fillStyle = '#ffdc1f'; g.font = 'bold 15px sans-serif'; g.fillText(`${tt.toFixed(1)}s  #${sh ? sh.si + 1 : '?'}`, x + 5, y + 16); if (sh && Math.abs(tt - sh.start) < .08) { g.fillStyle = '#ff3b30'; g.fillRect(x, y, 4, th); } });
    return c.toDataURL('image/jpeg', .85);
  },
};
window.READY = true;
