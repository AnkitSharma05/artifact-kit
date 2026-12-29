/* stl-viewer: tiny STL parser (binary + ASCII) + WebGL flat shading + orbit controls. No libraries.
   Block markup comes from render.py; data: {b64 | url, name, label}. Registers Kit block "stl". */
{
function parseSTL(buf) {
  const dv = new DataView(buf);
  let pos;
  if (buf.byteLength >= 84) {
    const n = dv.getUint32(80, true);
    if (84 + n * 50 === buf.byteLength) {
      pos = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) pos[i * 9 + j] = dv.getFloat32(84 + i * 50 + 12 + j * 4, true);
    }
  }
  if (!pos) {
    const t = new TextDecoder().decode(buf), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, out = [];
    let m; while ((m = re.exec(t))) out.push(+m[1], +m[2], +m[3]);
    if (!out.length || out.length % 9) throw new Error('Not an STL file');
    pos = new Float32Array(out);
  }
  const nrm = new Float32Array(pos.length), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2];
    const bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let k = 0; k < 3; k++) { nrm[i + k * 3] = nx; nrm[i + k * 3 + 1] = ny; nrm[i + k * 3 + 2] = nz;
      for (let c = 0; c < 3; c++) { const v = pos[i + k * 3 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
  }
  return { pos, nrm, lo, hi, tris: pos.length / 9 };
}

/* column-major 4x4 helpers */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const ident = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
const trans = (x, y, z) => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
const rotX = a => { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
const rotZ = a => { const m = ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16);
  m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; };

const VS = `attribute vec3 p;attribute vec3 n;uniform mat4 mv;uniform mat4 pr;varying vec3 vn;
void main(){vn=(mv*vec4(n,0.)).xyz;gl_Position=pr*mv*vec4(p,1.);}`;
const FS = `precision mediump float;varying vec3 vn;uniform vec3 lit;uniform vec3 dark;
void main(){vec3 N=normalize(vn);if(!gl_FrontFacing)N=-N;float d=max(dot(N,normalize(vec3(.35,.55,1.))),0.);
gl_FragColor=vec4(mix(dark,lit,.25+.75*d),1.);}`;

function rgb(el, expr) {
  const p = document.createElement('i'); p.style.color = expr; p.style.display = 'none'; el.append(p);
  const m = getComputedStyle(p).color.match(/[\d.]+/g).map(Number); p.remove();
  return m.slice(0, 3).map(v => v / 255);
}

function viewer(el) {
  const d = Kit.data(el), canvas = el.querySelector('canvas'), info = el.querySelector('.stl-info');
  const say = t => { info.textContent = t; };
  const gl = canvas.getContext('webgl', { antialias: true });
  if (!gl) { say('This browser cannot show 3D (WebGL is off).'); return; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  const U = n => gl.getUniformLocation(prog, n);
  let mesh, yaw, elev, zoom, colors, queued = false;
  const reset = () => { yaw = -0.6; elev = 0.55; zoom = 1; draw(); };
  const theme = () => {
    const bg = rgb(el, 'var(--bg)'), isDark = bg[0] + bg[1] + bg[2] < 1.2;
    const ink = rgb(el, 'var(--ink)'), plane = rgb(el, 'var(--plane)'), base = rgb(el, isDark ? 'var(--ink)' : 'var(--bg)');
    colors = { plane, lit: base, dark: plane.map((v, i) => v + (ink[i] - v) * (isDark ? 0.25 : 0.6)) };
    draw();
  };
  function draw() {
    if (!mesh || queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(...colors.plane, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      const fov = 0.6, asp = w / h || 1, fit = mesh.r / Math.sin(fov / 2) / Math.min(1, asp) * 0.82, dist = fit / zoom;
      const mv = mul(trans(0, 0, -dist), mul(rotX(elev - Math.PI / 2), mul(rotZ(yaw), trans(-mesh.c[0], -mesh.c[1], -mesh.c[2]))));
      gl.useProgram(prog);
      gl.uniformMatrix4fv(U('mv'), false, mv); gl.uniformMatrix4fv(U('pr'), false, persp(fov, asp, dist / 100, dist + mesh.r * 4));
      gl.uniform3fv(U('lit'), colors.lit); gl.uniform3fv(U('dark'), colors.dark);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    });
  }
  const load = async () => {
    if (d.b64) { const s = atob(d.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
    const r = await fetch(d.url); if (!r.ok) throw new Error(`${d.url}: ${r.status}`); return r.arrayBuffer();
  };
  load().then(buf => {
    const m = parseSTL(buf);
    const buffer = (arr, name) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); };
    buffer(m.pos, 'p'); buffer(m.nrm, 'n');
    const size = m.hi.map((v, i) => v - m.lo[i]);
    mesh = { c: m.hi.map((v, i) => (v + m.lo[i]) / 2), r: Math.hypot(...size) / 2 || 1, count: m.pos.length / 3 };
    say(`${d.name ? d.name + ' · ' : ''}${size.map(v => v.toFixed(1)).join(' × ')} mm · ${m.tris.toLocaleString()} triangles`);
    theme(); reset();
  }).catch(err => say(`Could not load the model (${err.message}). Open the page from its published link, or embed the STL.`));

  /* orbit: drag to turn, wheel or pinch to zoom, double-click / Reset to fit */
  const pts = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const [x, y] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) { yaw += (e.clientX - x) * 0.01; elev = Math.max(-1.5, Math.min(1.5, elev + (e.clientY - y) * 0.01)); }
    else { const [a, b] = [...pts.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom = Math.max(.3, Math.min(8, zoom * dd / pinch)); pinch = dd; }
    draw();
  });
  const up = e => { pts.delete(e.pointerId); pinch = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.3, Math.min(8, zoom * Math.exp(-e.deltaY * 0.0015))); draw(); }, { passive: false });
  canvas.addEventListener('dblclick', reset);
  canvas.addEventListener('keydown', e => {
    const k = { ArrowLeft: () => yaw -= .15, ArrowRight: () => yaw += .15, ArrowUp: () => elev = Math.min(1.5, elev + .15), ArrowDown: () => elev = Math.max(-1.5, elev - .15),
      '+': () => zoom = Math.min(8, zoom * 1.2), '=': () => zoom = Math.min(8, zoom * 1.2), '-': () => zoom = Math.max(.3, zoom / 1.2), '0': reset }[e.key];
    if (k) { e.preventDefault(); k(); draw(); }
  });
  el.querySelector('[data-stl=reset]').addEventListener('click', reset);
  el.querySelector('[data-stl=in]').addEventListener('click', () => { zoom = Math.min(8, zoom * 1.3); draw(); });
  el.querySelector('[data-stl=out]').addEventListener('click', () => { zoom = Math.max(.3, zoom / 1.3); draw(); });
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(() => mesh && theme()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => mesh && theme());
}
Kit.register('stl', viewer);
}
