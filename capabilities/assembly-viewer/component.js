/* assembly-viewer: several binary STL parts, one colour each, lifted apart by a slider; labels with leader lines. No libraries. */
{
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const ident = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
const trans = (x, y, z) => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
const rotX = a => { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
const rotZ = a => { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16);
  m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; };
const VS = `attribute vec3 p;attribute vec3 n;uniform mat4 mv;uniform mat4 pr;varying vec3 vn;
void main(){vn=(mv*vec4(n,0.)).xyz;gl_Position=pr*mv*vec4(p,1.);}`;
const FS = `precision mediump float;varying vec3 vn;uniform vec3 col;
void main(){vec3 N=normalize(vn);if(!gl_FrontFacing)N=-N;float d=max(dot(N,normalize(vec3(-.35,.6,1.))),0.);
gl_FragColor=vec4(min(col*(.42+.72*d),1.),1.);}`;

function parse(b64) {
  const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  const dv = new DataView(u.buffer), n = dv.getUint32(80, true);
  if (84 + n * 50 !== u.length) throw new Error('not a binary STL');
  const pos = new Float32Array(n * 9), nrm = new Float32Array(n * 9), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) {
    const q = i * 9; for (let j = 0; j < 9; j++) { const v = pos[q + j] = dv.getFloat32(96 + i * 50 + j * 4, true), c = j % 3; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
    const a = [0, 1, 2].map(k => pos[q + 3 + k] - pos[q + k]), b = [0, 1, 2].map(k => pos[q + 6 + k] - pos[q + k]);
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c) || 1;
    for (let j = 0; j < 9; j++) nrm[q + j] = c[j % 3] / l;
  }
  return { pos, nrm, lo, hi };
}

Kit.register('assembly', el => {
  const d = Kit.data(el), canvas = el.querySelector('canvas'), msg = el.querySelector('.asm-msg'), svg = el.querySelector('svg'), box = el.querySelector('.asm-labels');
  const slider = el.querySelector('input'), toggle = el.querySelector('[data-asm=toggle]');
  const gl = canvas.getContext('webgl', { antialias: true });
  if (!gl) { msg.textContent = 'This browser cannot show 3D. See the picture below.'; return; }
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const U = n => gl.getUniformLocation(prog, n), uMv = U('mv'), uPr = U('pr'), uCol = U('col'), aP = gl.getAttribLocation(prog, 'p'), aN = gl.getAttribLocation(prog, 'n');
  gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aN);
  let parts = [], open = d.start / 100, yaw, elev, zoom, queued = false, anim = 0;
  const buf = arr => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return b; };
  try {
    parts = d.parts.map(p => { const m = parse(p.b64); p.b64 = null;
      const part = { ...m, p: buf(m.pos), n: buf(m.nrm), count: m.pos.length / 3, lift: p.lift, col: [1, 3, 5].map(i => parseInt(p.color.slice(i, i + 2), 16) / 255) };
      if (p.label) { part.tag = document.createElement('span'); part.tag.textContent = p.label; box.append(part.tag);
        part.line = Kit.svgEl('line', {}); part.dot = Kit.svgEl('circle', { r: 4 }); svg.append(part.line, part.dot); }
      m.pos = m.nrm = null; return part; });
    msg.textContent = '';
  } catch (e) { msg.textContent = `Could not load the model (${e.message}).`; return; }

  const fov = 0.5;
  function draw() {
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      const W = Math.round(w * dpr), H = Math.round(h * dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const p of parts) for (let c = 0; c < 3; c++) { const z = c === 2 ? p.lift * open : 0; lo[c] = Math.min(lo[c], p.lo[c] + z); hi[c] = Math.max(hi[c], p.hi[c] + z); }
      const mid = lo.map((v, i) => (v + hi[i]) / 2), size = lo.map((v, i) => hi[i] - v), asp = w / h, flat = Math.hypot(size[0], size[1]);
      /* fit height and width separately; leave the right part free for labels when apart */
      const room = 1 - .36 * open, tall = size[2] * Math.cos(elev) + flat * Math.abs(Math.sin(elev));
      const dist = (Math.max(tall, flat / (asp * room)) / 2 * .98 / Math.tan(fov / 2) + flat / 2) / zoom, shift = -.17 * open * asp * dist * Math.tan(fov / 2) * 2;
      const view = mul(trans(shift, 0, -dist), mul(rotX(elev - Math.PI / 2), mul(rotZ(yaw), trans(-mid[0], -mid[1], -mid[2])))), pr = persp(fov, asp, dist / 50, dist * 3 + 200);
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(uPr, false, pr);
      const tags = [];
      for (const p of parts) {
        const mv = mul(view, trans(0, 0, p.lift * open));
        gl.uniformMatrix4fv(uMv, false, mv); gl.uniform3fv(uCol, p.col);
        gl.bindBuffer(gl.ARRAY_BUFFER, p.p); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, p.n); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, p.count);
        if (p.tag) { /* anchor: right-most corner of the part at mid height */
          const m = mul(pr, mv); let best = null;
          for (const x of [p.lo[0], p.hi[0]]) for (const y of [p.lo[1], p.hi[1]]) { const z = (p.lo[2] + p.hi[2]) / 2, k = m[3] * x + m[7] * y + m[11] * z + m[15];
            const s = [((m[0] * x + m[4] * y + m[8] * z + m[12]) / k + 1) / 2 * w, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / k) / 2 * h]; if (!best || s[0] > best[0]) best = s; }
          tags.push({ p, x: best[0], y: best[1] });
        }
      }
      const show = Math.max(0, Math.min(1, (open - .45) / .35)); box.style.opacity = svg.style.opacity = show;
      const left = w * (w < 600 ? .61 : .68); let last = -1e9;
      tags.sort((a, b) => a.y - b.y).forEach(t => { const th = t.p.tag.offsetHeight; t.ly = Math.max(t.y, last + th + 6, th / 2 + 6); last = t.ly; });
      for (let i = tags.length - 1, lim = h - 6; i >= 0; i--) { const th = tags[i].p.tag.offsetHeight; tags[i].ly = Math.min(tags[i].ly, lim - th / 2); lim = tags[i].ly - th / 2 - 6; }
      for (const t of tags) { t.p.tag.style.transform = `translate(${left}px,${t.ly - t.p.tag.offsetHeight / 2}px)`;
        const ax = Math.min(t.x, left - 12); for (const [k, v] of [['x1', ax], ['y1', t.y], ['x2', left], ['y2', t.ly]]) t.p.line.setAttribute(k, v);
        t.p.dot.setAttribute('cx', ax); t.p.dot.setAttribute('cy', t.y); }
      toggle.textContent = open > .5 ? 'Put it together' : 'Take it apart';
    });
  }
  const set = v => { open = v; slider.value = Math.round(v * 100); draw(); };
  const go = to => { cancelAnimationFrame(anim); if (Kit.reduced()) return set(to);
    const from = open, t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / 1100); set(from + (to - from) * (k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2)); if (k < 1) anim = requestAnimationFrame(step); }; anim = requestAnimationFrame(step); };
  const reset = () => { yaw = d.yaw * Math.PI / 180; elev = d.elev * Math.PI / 180; zoom = 1; draw(); };
  const scale = f => { zoom = Math.max(.4, Math.min(6, zoom * f)); draw(); };
  toggle.addEventListener('click', () => go(open > .5 ? 0 : 1));
  slider.addEventListener('input', () => { cancelAnimationFrame(anim); open = slider.value / 100; draw(); });
  el.querySelector('[data-asm=reset]').addEventListener('click', reset);
  el.querySelector('[data-asm=in]').addEventListener('click', () => scale(1.3));
  el.querySelector('[data-asm=out]').addEventListener('click', () => scale(1 / 1.3));
  const pts = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
  canvas.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; const [x, y] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) { yaw += (e.clientX - x) * .01; elev = Math.max(-1.5, Math.min(1.5, elev + (e.clientY - y) * .01)); draw(); }
    else { const [a, b] = [...pts.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) scale(dd / pinch); pinch = dd; } });
  const up = e => { pts.delete(e.pointerId); pinch = 0; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('dblclick', reset);
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: () => yaw -= .15, ArrowRight: () => yaw += .15, ArrowUp: () => elev = Math.min(1.5, elev + .15), ArrowDown: () => elev = Math.max(-1.5, elev - .15), '+': () => scale(1.2), '=': () => scale(1.2), '-': () => scale(1 / 1.2), '0': reset }[e.key];
    if (k) { e.preventDefault(); k(); draw(); } });
  new ResizeObserver(draw).observe(canvas); reset();
});
}
