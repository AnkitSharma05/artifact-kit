/* scene-player: a 3D scene from plain data that plays in steps. The reader can turn, zoom and pan at any time. No libraries. */
{
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const ident = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
const trans = (x, y, z) => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
const rot = (ax, a) => { const m = ident(), c = Math.cos(a), s = Math.sin(a), i = (ax + 1) % 3, j = (ax + 2) % 3; m[i * 5] = c; m[i * 4 + j] = s; m[j * 4 + i] = -s; m[j * 5] = c; return m; };
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; };
const RAD = Math.PI / 180, FOV = .5, ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
const VS = `attribute vec3 p;attribute vec3 n;uniform mat4 mv;uniform mat4 pr;varying vec3 vn;
void main(){vn=(mv*vec4(n,0.)).xyz;gl_Position=pr*mv*vec4(p,1.);}`;
const FS = `precision mediump float;varying vec3 vn;uniform vec4 col;
void main(){vec3 N=normalize(vn);if(!gl_FrontFacing)N=-N;float d=max(dot(N,normalize(vec3(-.35,.6,1.))),0.);
gl_FragColor=vec4(min(col.rgb*(.45+.62*d),1.),col.a);}`;

/* ---- shapes -> triangle soup */
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const quad = (o, a, b, c, d) => o.push(...a, ...b, ...c, ...a, ...c, ...d);
function ring(c, dir, r, n, keep) { const u = keep || unit(cross(dir, Math.abs(dir[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), v = cross(dir, u);
  return Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return c.map((q, k) => q + r * (Math.cos(a) * u[k] + Math.sin(a) * v[k])); }); }
function loft(o, rings, caps = true) { const n = rings[0].length;
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(o, rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]); }
  if (caps) { const a = rings[0], b = rings[rings.length - 1]; for (let i = 1; i + 1 < n; i++) o.push(...a[0], ...a[i + 1], ...a[i], ...b[0], ...b[i], ...b[i + 1]); } }
const SHAPE = {
  box(o, p) { const ax = p.axis ?? 2, i = (ax + 1) % 3, j = (ax + 2) % 3, r = Math.min(p.r || 0, (p.max[i] - p.min[i]) / 2, (p.max[j] - p.min[j]) / 2), s = r ? 6 : 0, at = h => { const out = [];
      for (const [q, x, y] of [[0, p.max[i] - r, p.max[j] - r], [1, p.min[i] + r, p.max[j] - r], [2, p.min[i] + r, p.min[j] + r], [3, p.max[i] - r, p.min[j] + r]])
        for (let k = 0; k <= s; k++) { const a = (q + (s ? k / s : 0)) * Math.PI / 2, v = []; v[ax] = h; v[i] = x + r * Math.cos(a); v[j] = y + r * Math.sin(a); out.push(v); } return out; };
    loft(o, [at(p.min[ax]), at(p.max[ax])]); },
  cyl(o, p) { const d = unit(sub(p.b, p.a)); loft(o, [ring(p.a, d, p.r, 28), ring(p.b, d, p.r2 ?? p.r, 28)]); },
  prism(o, p) { const ax = p.axis ?? 2, at = h => p.pts.map(([x, y]) => { const v = []; v[ax] = h; v[(ax + 1) % 3] = x; v[(ax + 2) % 3] = y; return v; }); loft(o, [at(p.from), at(p.to)]); },
  ball(o, p) { const R = []; for (let k = 0; k <= 10; k++) { const a = (k / 10 - .5) * Math.PI; R.push(ring([p.at[0], p.at[1], p.at[2] + p.r * Math.sin(a)], [0, 0, 1], p.r * Math.cos(a), 20)); } loft(o, R, false); },
  tube(o, p) { /* smooth curve through the points */ const P = p.path, C = []; for (let i = 0; i + 1 < P.length; i++) for (let s = 0; s < 8; s++) { const t = s / 8, [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
      C.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); } C.push(P[P.length - 1]);
    let u; /* carry the frame along so the tube does not twist */
    loft(o, C.map((c, i) => { const g = unit(sub(C[Math.min(C.length - 1, i + 1)], C[Math.max(0, i - 1)])); u ||= cross(g, Math.abs(g[2]) < .9 ? [0, 0, 1] : [1, 0, 0]); const k = u[0] * g[0] + u[1] * g[1] + u[2] * g[2]; u = unit(u.map((v, j) => v - k * g[j])); return ring(c, g, p.r, 20, u); })); },
  stl(o, p) { const s = atob(p.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    const dv = new DataView(u.buffer), n = dv.getUint32(80, true), A = p.axes || [[1, 0, 0], [0, 1, 0], [0, 0, 1]], at = p.at || [0, 0, 0]; if (84 + n * 50 !== u.length) throw new Error('not a binary STL');
    for (let i = 0; i < n; i++) for (let v = 0; v < 3; v++) { const q = [0, 1, 2].map(k => dv.getFloat32(96 + i * 50 + v * 12 + k * 4, true)); for (let k = 0; k < 3; k++) o.push(at[k] + q[0] * A[0][k] + q[1] * A[1][k] + q[2] * A[2][k]); } }
};
const normals = pos => { const n = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 9) { const a = pos.slice(i, i + 3), c = unit(cross(sub(pos.slice(i + 3, i + 6), a), sub(pos.slice(i + 6, i + 9), a))); for (let j = 0; j < 9; j++) n[i + j] = c[j % 3]; } return n; };

Kit.register('scene', el => {
  const d = Kit.data(el), $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)], canvas = $('canvas'), msg = $('.scn-msg'), box = $('.scn-labels'), slider = $('input[type=range]'), playB = $('[data-scn=play]'), speedB = $('[data-scn=speed]'), followB = $('[data-scn=follow]');
  const gl = canvas.getContext('webgl', { antialias: true }); if (!gl) { msg.textContent = 'This browser cannot show 3D. The steps below still tell the story.'; }
  const N = d.steps.length, secs = d.steps.map(s => s.seconds || 3), total = secs.reduce((a, b) => a + b, 0), starts = secs.map((_, i) => secs.slice(0, i).reduce((a, b) => a + b, 0));
  let variant = d.variants[0]?.id, sec = 0, playing = false, stopAt = total, speed = 1, last = 0, queued = false, free = null, glide = null, dwell = 0;
  const mine = x => !x.variant || x.variant === variant, on = (x, t) => !x.show || x.show.some(([a, b]) => t >= a && t < b);
  const stepOf = s => { let i = N - 1; while (i && s < starts[i]) i--; return i; }, toT = s => { const i = stepOf(s); return i + Math.min(1, (s - starts[i]) / secs[i]); };

  let U = {}, aP, aN; const parts = [];
  if (gl) {
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    for (const n of ['mv', 'pr', 'col']) U[n] = gl.getUniformLocation(prog, n); aP = gl.getAttribLocation(prog, 'p'); aN = gl.getAttribLocation(prog, 'n'); gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aN);
    const buf = arr => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return b; };
    try { for (const p of d.parts) { const o = []; SHAPE[p.shape](o, p); const c = p.color || '#9aa5ad';
        parts.push({ group: p.group, variant: p.variant, show: p.show, alpha: p.alpha ?? 1, count: o.length / 3, p: buf(new Float32Array(o)), n: buf(normals(o)), col: [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255) }); p.b64 = null; }
      parts.sort((a, b) => b.alpha - a.alpha); msg.textContent = '';
    } catch (e) { msg.textContent = `Could not load the scene (${e.message}).`; }
  }
  const labels = d.labels.map(l => { const s = document.createElement('span'), i = document.createElement('i'); s.textContent = l.text; box.append(i, s); return { ...l, s, i }; });

  /* ---- where everything is at step time t */
  function pose(name, t) {
    const tr = d.tracks.find(k => k.group === name && mine(k)); if (!tr) return [[0, 0, 0], [0, 0, 0]];
    const K = tr.keys, full = k => [k[1], k[2] || [0, 0, 0]]; if (t <= K[0][0]) return full(K[0]);
    for (let i = 0; i + 1 < K.length; i++) if (t < K[i + 1][0]) { const k = ease((t - K[i][0]) / (K[i + 1][0] - K[i][0])), a = full(K[i]), b = full(K[i + 1]); return [0, 1].map(q => a[q].map((v, j) => mix(v, b[q][j], k))); }
    return full(K[K.length - 1]);
  }
  function matrix(name, t) { if (!name) return ident(); const g = d.groups[name], [o, r] = pose(name, t), c = g.pivot || [0, 0, 0];
    const m = mul(trans(o[0] + c[0], o[1] + c[1], o[2] + c[2]), mul(rot(2, r[2] * RAD), mul(rot(1, r[1] * RAD), mul(rot(0, r[0] * RAD), trans(-c[0], -c[1], -c[2])))));
    return g.parent ? mul(matrix(g.parent, t), m) : m; }
  const blend = (a, b, k) => ({ at: a.at.map((v, i) => mix(v, b.at[i], k)), yaw: mix(a.yaw, b.yaw, k), elev: mix(a.elev, b.elev, k), dist: mix(a.dist, b.dist, k) });
  const viewAt = t => { const i = Math.min(N - 1, Math.floor(t)), f = t - i, v = d.steps[i].view, spun = (s, k) => ({ ...s, yaw: s.yaw + (s.spin || 0) * k }); if (!i) return spun(v, f); return blend(spun(d.steps[i - 1].view, 1), spun(v, f), ease(f / .4)); };

  function render() {
    const t = toT(sec), i = Math.min(N - 1, Math.floor(t)), s = d.steps[i], cam = free || viewAt(t);
    slider.value = Math.round(sec / total * 1000); slider.setAttribute('aria-valuetext', `Step ${i + 1} of ${N}: ${s.name}`);
    const name = `${i + 1} of ${N} · ${s.name}`, text = typeof s.caption === 'object' ? s.caption[variant] : s.caption;
    if ($('.scn-name').textContent !== name) $('.scn-name').textContent = name; if ($('.scn-text').textContent !== text) $('.scn-text').textContent = text;
    $$('[data-step]').forEach((b, k) => { b.classList.toggle('now', k === i); k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
    playB.textContent = playing ? 'Pause' : sec >= total ? 'Play again' : 'Play'; followB.setAttribute('aria-pressed', !free);
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!gl || !w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(w * dpr), H = Math.round(h * dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const asp = w / h, dist = cam.dist * Math.max(1, 1.25 / asp), view = mul(trans(0, 0, -dist), mul(rot(0, cam.elev * RAD - Math.PI / 2), mul(rot(2, cam.yaw * RAD), trans(...cam.at.map(v => -v))))), pr = persp(FOV, asp, Math.max(1, dist / 40), dist * 3 + 1500);
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniformMatrix4fv(U.pr, false, pr);
    const M = { '': view }; for (const g of Object.keys(d.groups)) M[g] = mul(view, matrix(g, t));
    for (const p of parts) { if (!mine(p) || !on(p, t)) continue; gl.depthMask(p.alpha === 1); gl.uniformMatrix4fv(U.mv, false, M[p.group || '']); gl.uniform4f(U.col, ...p.col, p.alpha);
      gl.bindBuffer(gl.ARRAY_BUFFER, p.p); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, p.n); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, p.count); }
    gl.depthMask(true);
    const placed = [];
    for (const l of labels) { const m = mul(pr, M[l.group || '']), [x, y, z] = l.at, k = m[3] * x + m[7] * y + m[11] * z + m[15], px = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / k + 1) / 2 * w, py = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / k) / 2 * h;
      const vis = mine(l) && on(l, t) && k > 0 && px > 0 && px < w && py > 0 && py < h; l.s.style.display = l.i.style.display = vis ? '' : 'none'; if (vis) placed.push({ l, px, py }); }
    placed.sort((a, b) => a.py - b.py); const taken = [];
    for (const { l, px, py } of placed) { const tw = l.s.offsetWidth, th = l.s.offsetHeight, lx = Math.max(6, Math.min(w - tw - 6, px + (l.dx ?? 22))); let ly = Math.max(6, py + (l.dy ?? -40));
      for (const q of taken) if (lx < q.x + q.w + 4 && q.x < lx + tw + 4 && ly < q.y + q.h + 4 && q.y < ly + th + 4) ly = q.y + q.h + 4; ly = Math.min(h - th - 6, ly); taken.push({ x: lx, y: ly, w: tw, h: th });
      l.s.style.transform = `translate(${lx}px,${ly}px)`; const ex = Math.max(lx, Math.min(lx + tw, px)), ey = ly + (py > ly + th / 2 ? th : 0), len = Math.hypot(ex - px, ey - py);
      l.i.style.height = len + 'px'; l.i.style.transform = `translate(${px}px,${py}px) rotate(${Math.atan2(ey - py, ex - px) - Math.PI / 2}rad)`; }
  }
  const tick = now => { queued = false; const dt = Math.min(.1, (now - last) / 1000); last = now; let again = false;
    if (playing) { again = true;
      if (Kit.reduced()) { dwell += dt * speed; const i = stepOf(sec); if (dwell >= secs[i]) { dwell = 0; if (i + 1 >= N || starts[i] + secs[i] >= stopAt) playing = false; else sec = starts[i + 1] + secs[i + 1] * .999; } }
      else { sec += dt * speed; if (sec >= stopAt) { sec = stopAt === total ? total : stopAt - .001; playing = false; } } }
    if (glide) { const k = Math.min(1, (now - glide.t0) / 500); free = blend(glide.from, glide.to, ease(k)); if (k < 1) again = true; else glide = null; }
    render(); if (again) ask(); };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };
  const play = to => { stopAt = to; playing = true; last = performance.now(); if (Kit.reduced()) { dwell = 0; const i = stepOf(sec); sec = starts[i] + secs[i] * .999; } ask(); };
  const grab = () => { glide = null; free ||= structuredClone(viewAt(toT(sec))); };
  const goTo = v => { const to = { at: v.at, yaw: v.yaw, elev: v.elev, dist: v.dist }, from = structuredClone(free || viewAt(toT(sec))); from.yaw = to.yaw + ((from.yaw - to.yaw + 540) % 360 + 360) % 360 - 180; if (Kit.reduced()) { free = to; glide = null; } else { free = from; glide = { from, to, t0: performance.now() }; } ask(); };
  const zoom = f => { grab(); free.dist = Math.max(30, Math.min(3000, free.dist / f)); ask(); };
  const turn = (x, y) => { grab(); free.yaw += x; free.elev = Math.max(-20, Math.min(89.9, free.elev + y)); ask(); };
  const pan = (x, y) => { grab(); const k = free.dist * Math.tan(FOV / 2) * 2 / canvas.clientHeight, a = free.yaw * RAD, e = free.elev * RAD, c = Math.cos(a), s = Math.sin(a), up = [s * Math.sin(e), c * Math.sin(e), Math.cos(e)]; free.at = free.at.map((v, i) => v - k * x * [c, -s, 0][i] + k * y * up[i]); ask(); };

  playB.addEventListener('click', () => { if (playing) { playing = false; ask(); } else { if (sec >= total || (Kit.reduced() && stepOf(sec) === N - 1)) sec = 0; play(total); } });
  slider.addEventListener('input', () => { playing = false; sec = slider.value / 1000 * total; ask(); });
  speedB.addEventListener('click', () => { speed = { 1: 2, 2: .5, .5: 1 }[speed]; speedB.textContent = speed === .5 ? '½×' : speed + '×'; speedB.setAttribute('aria-label', 'Speed: ' + { 1: 'normal', 2: 'double', .5: 'half' }[speed]); });
  followB.addEventListener('click', () => { if (free) { free = glide = null; } else grab(); ask(); });
  $$('[data-step]').forEach((b, i) => b.addEventListener('click', () => { sec = starts[i]; play(starts[i] + secs[i]); }));
  $$('[data-view]').forEach((b, i) => b.addEventListener('click', () => goTo(d.views[i])));
  const setVar = id => { variant = id; $$('[data-var]').forEach(b => b.setAttribute('aria-pressed', b.dataset.var === id)); const n = $('.scn-vnote'); if (n) n.textContent = d.variants.find(v => v.id === id).note || ''; ask(); };
  $$('[data-var]').forEach(b => b.addEventListener('click', () => setVar(b.dataset.var)));
  $('[data-scn=in]').addEventListener('click', () => zoom(1.3)); $('[data-scn=out]').addEventListener('click', () => zoom(1 / 1.3));

  const pts = new Map(); let pinch = 0;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
  canvas.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; const [x, y] = pts.get(e.pointerId), dx = e.clientX - x, dy = e.clientY - y; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) e.shiftKey || e.buttons & 2 ? pan(dx, dy) : turn(dx * .5, dy * .5);
    else { const [a, b] = [...pts.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(q / pinch); pinch = q; pan(dx / 2, dy / 2); } });
  const up = e => { pts.delete(e.pointerId); pinch = 0; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { if (document.activeElement !== canvas) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015)); }, { passive: false });
  canvas.addEventListener('keydown', e => { const m = e.shiftKey ? pan : null, k = { ArrowLeft: () => m ? m(30, 0) : turn(-8, 0), ArrowRight: () => m ? m(-30, 0) : turn(8, 0), ArrowUp: () => m ? m(0, 30) : turn(0, 8), ArrowDown: () => m ? m(0, -30) : turn(0, -8), '+': () => zoom(1.2), '=': () => zoom(1.2), '-': () => zoom(1 / 1.2), ' ': () => playB.click(), '0': () => { free = glide = null; ask(); } }[e.key]; if (k) { e.preventDefault(); k(); } });
  new ResizeObserver(ask).observe(canvas);
  new IntersectionObserver(([x]) => { if (!x.isIntersecting && playing) { playing = false; ask(); } }).observe(el);
  if (variant) setVar(variant); else ask();
});
}
