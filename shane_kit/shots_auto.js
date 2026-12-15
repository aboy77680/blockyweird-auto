// ---------- universal data-driven shot runner (reads injected STORY_DATA) ----------
const ss = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const cl = x => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;
const L3 = (a, b, k) => new V3(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
const DEF = { yaw: 0, pitch: 0.1, zoom: 1, fov: 35, roll: 0 };
function mv(box, k, a, b = {}, hand = 0) {
  const q = ss(k), o = {};
  for (const key in DEF) { const va = a[key] ?? DEF[key], vb = b[key] ?? va; o[key] = va + (vb - va) * q; }
  if (hand) { o.yaw += Math.sin(T * 1.3) * 0.025 * hand; o.pitch += Math.sin(T * 1.7 + 1) * 0.018 * hand; }
  return fit(box, o);
}
const lerpBox = (a, b, k) => new THREE.Box3(a.min.clone().lerp(b.min, k), a.max.clone().lerp(b.max, k));
function shk(c, amp) { if (amp > 0) c.pos.add(new V3((hash(T * 97.3) - 0.5) * amp, (hash(T * 89.1 + 3) - 0.5) * amp, (hash(T * 83.7 + 7) - 0.5) * amp)); return c; }
const envAt = t => ENV[Math.min(ENV.length - 1, Math.max(0, Math.round(t * 30)))];
const talk = t => { const e = envAt(t); return e > 0.42 ? 'talk' : e > 0.14 ? 'o' : 'flat'; };
const pop = k => 1 + 0.45 * (1 - ss(k * 7));
function confettiFall(seed, t, n = 80) {
  const g = octx, cols = ['#ff4fa3', '#ffd21f', '#34c3ff', '#6ee06e', '#ff8a30'];
  for (let i = 0; i < n; i++) {
    const sp = 90 + hash(i + seed + 7) * 160, y = (hash(i + seed + 50) * H * 0.7 + t * sp) % (H * 0.7);
    const x = hash(i + seed) * W + Math.sin(t * 2 + i) * 14;
    g.save(); g.translate(x, y); g.rotate(hash(i + seed + 99) * 6 + t * (2 + hash(i) * 4));
    g.fillStyle = cols[i % 5]; g.fillRect(-7, -4, 14, 8); g.restore();
  }
}
function dust(t, n = 36) {
  const g = octx;
  for (let i = 0; i < n; i++) {
    const x = (hash(i + 600) * W + t * (30 + hash(i + 601) * 60)) % W;
    const y = H * 0.1 + hash(i + 602) * H * 0.55 + Math.sin(t * 1.5 + i) * 20;
    g.fillStyle = `rgba(255,220,180,${0.25 + hash(i + 603) * 0.4})`;
    g.beginPath(); g.arc(x, y, 2 + hash(i + 604) * 4, 0, 2 * PI); g.fill();
  }
}
const walk = (t, amp = 0.6, f = 9) => ({ lL: Math.sin(t * f) * amp, lR: -Math.sin(t * f) * amp, aLx: -Math.sin(t * f) * amp * 0.8, aRx: Math.sin(t * f) * amp * 0.8 });

const CAST_MAP = {
  guy, pal, mayor, bot, drg, grf, cat, owl, fox, bun, ham, dwayne,
  ex0: EX[0], ex1: EX[1], ex2: EX[2], ex3: EX[3], ex4: EX[4], ex5: EX[5], ex6: EX[6], ex7: EX[7],
};

function applyActor(a, cfg, t, k) {
  const x0 = cfg.x ?? 0, z0 = cfg.z ?? 0, x1 = cfg.toX ?? x0, z1 = cfg.toZ ?? z0;
  const px = lerp(x0, x1, ss(k)), pz = lerp(z0, z1, ss(k));
  const ry = cfg.ry ?? (Math.abs(x1 - x0) + Math.abs(z1 - z0) > 0.2 ? Math.atan2(x1 - x0, z1 - z0) : 0);
  let py = cfg.y ?? 0;
  const act = cfg.act || 'idle';
  if (act === 'jump') py += Math.abs(Math.sin(t * 8)) * 0.85;
  if (act === 'cheer') py += Math.abs(Math.sin(t * 6)) * 0.14;
  put(a, px, py, pz, ry, cfg.scale ?? 1);

  if (a.kind === 'human') {
    const face = { eyes: cfg.eyes || 'normal', mouth: cfg.talk ? talk(t) : (cfg.mouth || 'smile'), brow: cfg.brow || undefined, blush: !!cfg.blush, sweat: !!cfg.sweat, tear: !!cfg.tear };
    a.face(face);
    if (act === 'walk') a.pose(walk(t, 0.65, 9));
    else if (act === 'run') a.pose({ ...walk(t, 0.9, 14), tx: 0.16 });
    else if (act === 'wave') a.pose({ aLx: -2.6 + Math.sin(t * 10) * 0.35, aLz: 0.2, aRz: 0.15 });
    else if (act === 'cheer') a.pose({ aLx: -2.7 + Math.sin(t * 9) * 0.25, aRx: -2.7 + Math.cos(t * 9) * 0.25, aLz: 0.25, aRz: 0.25 });
    else if (act === 'panic') a.pose({ aLx: -2.4 + Math.sin(t * 16) * 0.4, aRx: -2.4 - Math.sin(t * 16) * 0.4, aLz: 0.35, aRz: 0.35, hx: -0.15 });
    else if (act === 'point') a.pose({ aRx: -1.45, aRz: -0.1, aLz: 0.15 });
    else if (act === 'think') a.pose({ aRx: -1.35, eRx: -1.6, hx: 0.18 });
    else if (act === 'sit') a.pose({ lL: -1.5, lR: -1.5, aLz: 0.15, aRz: 0.15 });
    else if (act === 'throw') { const q = ss(k * 1.4); a.pose({ aRx: lerp(2.2, -1.6, q), aLx: lerp(-0.9, 0.5, q), ty: lerp(0.3, -0.35, q) }); }
    else a.pose({ aLz: 0.12 + Math.sin(t * 2.4) * 0.03, aRz: 0.12 - Math.sin(t * 2.4) * 0.03, aLx: Math.sin(t * 1.9) * 0.05, aRx: -Math.sin(t * 1.9) * 0.05, hx: Math.sin(t * 2.1) * 0.04, y: Math.abs(Math.sin(t * 2.2)) * 0.025 });
  } else if (a.kind === 'robot') {
    if (act === 'walk' || act === 'run') a.pose({ lL: Math.sin(t * 8) * 0.5, lR: -Math.sin(t * 8) * 0.5, aLx: -Math.sin(t * 8) * 0.4, aRx: Math.sin(t * 8) * 0.4 });
    else a.pose({ aRx: act === 'point' ? -1.2 : 0.1, aLx: act === 'cheer' ? -2.2 : 0.1 });
  } else if (a.kind === 'dragon' || a.kind === 'griffin') {
    a.pose({ wing: 0.5 + Math.sin(t * 14) * 0.5, fire: act === 'cheer' || act === 'panic' });
  } else if (a.face) {
    a.face({ eyes: cfg.eyes || 'normal', mouth: cfg.talk ? talk(t) : (cfg.mouth || 'smile') });
    a.pose && a.pose({ wing: 0.4 + Math.sin(t * 12) * 0.35 });
  }
}

const S = (STORY_DATA.shots || []).map(sh => ({
  t0: sh.t0,
  t1: sh.t1,
  fn(u, t, k) {
    mood(sh.mood || 'day');
    banner.visible = !!sh.banner;
    if (sh.race) race.visible = true;
    if (sh.fountain === false) fountain.visible = false;
    if (sh.ped) { ped.visible = true; statue.visible = true; }
    if (sh.gift) {
      put(gift, sh.gift.x ?? 0, sh.gift.y ?? 0, sh.gift.z ?? 1.2);
      if (sh.gift.open) { gift.userData.lid.visible = false; gift.userData.glow.visible = true; }
    }

    const active = [];
    for (const [key, cfg] of Object.entries(sh.actors || {})) {
      const rig = CAST_MAP[key];
      if (!rig) continue;
      applyActor(rig, cfg, t, k);
      active.push(rig);
    }
    if (Array.isArray(sh.extras)) {
      sh.extras.forEach(([x, z, ry], i) => {
        const e = EX[i % EX.length];
        put(e, x, 0, z, ry ?? 0);
        e.face({ eyes: 'normal', mouth: i % 2 ? 'grin' : 'smile' });
        e.pose({ aLz: 0.15, aRz: 0.15, y: Math.abs(Math.sin(t * 5 + i)) * 0.06 });
        active.push(e);
      });
    }
    if (!active.length) {
      put(guy, 0, 0, 2, 0);
      active.push(guy);
    }

    let box;
    if (sh.cam?.head && CAST_MAP[sh.cam.head]?.head) {
      box = headBox(CAST_MAP[sh.cam.head]);
    } else if (sh.cam?.wideTown) {
      box = ptsBox([[-5, 0, -9], [5, 5.5, 4]]);
    } else {
      const targets = (sh.cam?.on || []).map(k2 => CAST_MAP[k2]).filter(Boolean);
      box = boxOf(targets.length ? targets : active);
    }
    let c = mv(box, k, sh.cam?.from || { yaw: -0.25, pitch: 0.12, zoom: 1.15, fov: 36 }, sh.cam?.to || {}, sh.cam?.hand ?? 1);
    if (sh.cam?.shake) c = shk(c, sh.cam.shake);

    return {
      cam: c,
      fx: () => {
        if (sh.fx?.confetti) confettiFall(3, t);
        if (sh.fx?.dust) dust(t);
        if (sh.fx?.speed) speed(W * 0.5, H * 0.38, 42);
        if (sh.fx?.flash) flash(Math.max(0, 0.7 - k * 2.2));
        if (sh.fx?.impact) impact(sh.fx.impact, W * 0.5, Math.round(H * 0.18), Math.round(74 * pop(k)), '#ffd21f', -0.06);
      },
    };
  },
}));

const END = AUDIO_DUR, DUR = Math.round((AUDIO_DUR + 0.5) * 100) / 100;
window.SHOT_COUNT = S.length;
window.SHOTS = S.map(s => [s.t0, s.t1]);
window.DUR = DUR;
function draw(t) {
  T = t; octx.setTransform(out.width / W, 0, 0, out.height / H, 0, 0);
  if (t >= END) { octx.fillStyle = '#000'; octx.fillRect(0, 0, W, H); return; }
  const s = S.find(x => t >= x.t0 && t < x.t1) || S[S.length - 1];
  reset(); const u = t - s.t0, k = cl(u / Math.max(0.05, s.t1 - s.t0)); const r = s.fn(u, t, k);
  ACT.forEach((a, i) => { if (a.kind === 'human' && a.root.visible) a.head.rotation.z += Math.sin(t * 1.6 + i) * 0.035; });
  applyCam(r.cam); renderer.render(scene, camera);
  octx.drawImage(renderer.domElement, 0, 0, W, H); vignette(); r.fx && r.fx(); caption(t);
}
window.renderFrame = t => { draw(t); return out.toDataURL('image/jpeg', 0.92); };
window.renderShot = (i, tt) => { const s = S[i - 1]; return window.renderFrame(tt ?? (s.t0 + s.t1) / 2); };
document.fonts.load('900 60px InterB').then(() => { window.ready = true; });
